"""Discover public document links and turn notices into SKANDX candidate rows."""

import asyncio
import hashlib
import re
import time
import urllib.request
from io import BytesIO
from urllib.parse import unquote, urlsplit

import pymupdf

from .browser import ScrapeError
from .notice_parser.extractor import OpenSourceAuctionExtractor
from .notice_parser.pdf_router import route_document
from .schemas import _is_private_host

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 10
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/tiff"}
NOTICE_WORDS = re.compile(r"auction|sarfaesi|sale|notice|tender", re.I)


def _validate_url(url: str, host: str) -> None:
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not host or parsed.hostname != host or parsed.port not in (443, None)
            or parsed.username is not None or parsed.password is not None or _is_private_host(host)):
        raise ValueError("The notice link must use the same public HTTPS host as the source page.")


class _NoticeRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, host: str):
        self.host = host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _validate_url(newurl, self.host)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _fetch_document(url: str, host: str) -> tuple[bytes, str]:
    _validate_url(url, host)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoticeRedirect(host))
    deadline = time.monotonic() + 20
    with opener.open(url, timeout=8) as response:
        mime = response.headers.get_content_type()
        data = bytearray()
        while chunk := response.read1(64 * 1024):
            data.extend(chunk)
            if len(data) > MAX_BYTES or time.monotonic() > deadline:
                raise ValueError("The document exceeded the size or download time limit.")
    if data.startswith(b"%PDF-"):
        return bytes(data), "application/pdf"
    if mime not in IMAGE_TYPES:
        raise ValueError("The link did not return a PDF or supported image.")
    return bytes(data), mime


def _candidate(data: bytes, mime: str, url: str, title: str) -> tuple[dict, str | None]:
    if mime == "application/pdf":
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass or len(doc) > MAX_PAGES or any(
                page.rect.width * page.rect.height > 1_000_000 for page in doc
            ):
                raise ValueError("The PDF is encrypted or exceeds the notice page limits.")
    else:
        from PIL import Image

        with Image.open(BytesIO(data)) as image:
            if image.width * image.height > 16_000_000 or getattr(image, 'n_frames', 1) > 1:
                raise ValueError("The image exceeds the notice dimensions or has multiple frames.")
            image.verify()
    row = {
        "auction_id": f"notice-{hashlib.sha256(data).hexdigest()}",
        "property_title": (title or "Bank auction notice")[:240],
        "source_listing_url": url,
    }
    if mime == "application/pdf":
        row["source_pdf_url"] = url
    routed = route_document(data, mime_type=mime)
    try:
        batch = OpenSourceAuctionExtractor().extract(routed, require_source_values=True)
    except ValueError as exc:
        return row, str(exc)
    if not batch.properties:
        return row, "No property details could be read. Open the original notice and complete the draft."

    prop = batch.properties[0]
    row.update(
        bank_name=prop.bank_name,
        district=prop.district,
        village_or_locality=prop.village_or_locality,
        reserve_price_inr=prop.reserve_price_inr,
        emd_amount_inr=prop.emd_amount_inr,
        asset_reference=", ".join(prop.survey_numbers),
        auction_date=prop.auction_date,
    )
    return row, None


async def collect_notices(page_url, detail, links, warnings, progress):
    host = urlsplit(page_url).hostname
    targets = {}
    for link in links:
        url = link.get(detail.link_field)
        if not isinstance(url, str):
            continue
        title = str(link.get("notice_title") or "")
        parsed = urlsplit(url)
        path = parsed.path.lower()
        is_pdf = path.endswith(".pdf") or (
            path.startswith("/documents/") and re.search(r"\.pdf(?:$|&)", unquote(parsed.query), re.I)
        )
        if is_pdf or (
            path.endswith((".jpg", ".jpeg", ".png", ".webp", ".tiff"))
            and NOTICE_WORDS.search(f"{path} {title}")
        ):
            targets.setdefault(url.split("#", 1)[0], title)
    if not targets:
        warnings.append("No direct PDF or labeled image notice links were found on the source page.")
        return []
    if len(targets) > detail.max_items:
        warnings.append(f"Processing the first {detail.max_items} of {len(targets)} notice links.")
    rows = {}
    for index, (url, title) in enumerate(list(targets.items())[:detail.max_items], 1):
        await progress(f"Reading notice {index} of {min(len(targets), detail.max_items)}")
        try:
            data, mime = await asyncio.to_thread(_fetch_document, url, host)
            row, issue = await asyncio.to_thread(_candidate, data, mime, url, title)
        except (OSError, RuntimeError, ValueError) as exc:
            warnings.append(f"Notice {index} could not be read: {exc}")
            continue
        if issue:
            warnings.append(f"Notice {index} needs manual review: {issue}")
        rows.setdefault(row["auction_id"], row)
    if not rows:
        raise ScrapeError("No notice could be read. " + warnings[-1])
    return list(rows.values())
