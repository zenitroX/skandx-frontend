"""
Sync Zenscrape extracted auction rows into SKANDX's Supabase `auction_properties` draft queue.
Uses stdlib urllib.request so zero new runtime dependencies are required.
"""

import json
import logging
import os
import re
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .fingerprint import generate_asset_fingerprint, generate_auction_event_hash

log = logging.getLogger(__name__)

_VALID_CATEGORIES = {
    "LAND_PLOT", "HOUSE_VILLA", "FLAT_APARTMENT",
    "COMMERCIAL", "AGRICULTURAL", "INDUSTRIAL", "OTHER",
}
_VALID_POSSESSION = {"PHYSICAL", "SYMBOLIC", "UNKNOWN"}


def _parse_int(val: Any) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return int(round(val))
    cleaned = re.sub(r"[^\d.]", "", str(val))
    if not cleaned:
        return None
    try:
        return int(round(float(cleaned)))
    except ValueError:
        return None


def _normalize_surveys(raw: Any) -> List[str]:
    if isinstance(raw, list):
        out = []
        for item in raw:
            out.extend(p.strip() for p in re.split(r"[,;]+", str(item)) if p.strip())
        return out
    if isinstance(raw, str) and raw.strip():
        return [p.strip() for p in re.split(r"[,;]+", raw) if p.strip()]
    return []


def prepare_skandx_draft(row: Dict[str, Any], source_portal: str = "Zenscrape") -> Optional[Dict[str, Any]]:
    """Map a Zenscrape row into SKANDX's `auction_properties` draft contract, or None if incomplete."""
    if not isinstance(row, dict):
        return None

    bank_name = str(row.get("bank_name") or row.get("bank") or "").strip()
    reserve_price = _parse_int(row.get("reserve_price_inr") or row.get("reserve_price"))
    if not bank_name or not reserve_price or reserve_price <= 0:
        return None

    # emd_amount_inr and auction_date are NOT NULL in auction_properties. Never invent them:
    # a guessed EMD reads as a real figure to bidders, so rows without one are skipped.
    emd_amount = _parse_int(row.get("emd_amount_inr") or row.get("emd_amount") or row.get("emd"))
    if not emd_amount or emd_amount <= 0:
        return None

    district = str(row.get("district") or row.get("city") or "Unknown").strip() or "Unknown"
    locality = str(
        row.get("village_or_locality") or row.get("locality") or row.get("city") or district or "Unknown"
    ).strip() or "Unknown"
    survey_numbers = _normalize_surveys(row.get("survey_numbers"))
    patta_or_door = row.get("patta_or_door_no") or row.get("auction_id")
    auction_date = row.get("auction_date") or row.get("auction_start_date")
    if not auction_date:
        return None

    asset_fp = generate_asset_fingerprint(
        bank_name=bank_name,
        district=district,
        survey_numbers=survey_numbers,
        fallback_id=str(patta_or_door) if patta_or_door else locality,
    )
    event_hash = generate_auction_event_hash(asset_fp, str(auction_date) if auction_date else None)

    slug_base = "-".join(
        part for part in "".join(c if c.isalnum() else " " for c in f"{bank_name} {locality}".lower()).split()
    ) or "auction"

    raw_cat = str(row.get("asset_category") or "OTHER").upper()
    category = raw_cat if raw_cat in _VALID_CATEGORIES else "OTHER"
    raw_poss = str(row.get("possession_type") or "UNKNOWN").upper()
    possession = raw_poss if raw_poss in _VALID_POSSESSION else "UNKNOWN"

    source_pdf_url = row.get("source_pdf_url") or row.get("notice_url") or row.get("pdf_url")
    bidding_url = row.get("bidding_portal_url") or row.get("detail_url") or row.get("url")

    return {
        "asset_fingerprint": asset_fp,
        "auction_event_hash": event_hash,
        "slug": f"{slug_base}-{event_hash[:8]}",
        "bank_name": bank_name,
        "branch_name": row.get("branch_name"),
        "borrower_name": row.get("borrower_name"),
        "asset_category": category,
        "possession_type": possession,
        "survey_numbers": survey_numbers,
        "patta_or_door_no": str(patta_or_door) if patta_or_door else None,
        "village_or_locality": locality,
        "taluk": row.get("taluk"),
        "district": district,
        "state": str(row.get("state") or "Tamil Nadu").strip() or "Tamil Nadu",
        "pincode": row.get("pincode"),
        "area_description": str(row.get("area_description") or "See auction notice"),
        "area_sqft": row.get("area_sqft"),
        "boundaries": row.get("boundaries"),
        "reserve_price_inr": reserve_price,
        "emd_amount_inr": emd_amount,
        "bid_increment_inr": _parse_int(row.get("bid_increment_inr")),
        "emd_last_date": row.get("emd_last_date"),
        "inspection_date_info": row.get("inspection_date_info"),
        "auction_date": auction_date,
        "authorized_officer_name": row.get("authorized_officer_name"),
        "contact_phone": row.get("contact_phone"),
        "source_portal": str(row.get("source_portal") or source_portal),
        "source_pdf_url": source_pdf_url,
        "notice_pdf_url": row.get("notice_pdf_url") or source_pdf_url,
        "bidding_portal_url": bidding_url,
        "content_sha256": row.get("content_sha256"),
        "images": row.get("images") if isinstance(row.get("images"), list) else [],
        "publication_status": "PENDING_ADMIN_APPROVAL",
        "review_status": "NEEDS_MANUAL_REVIEW",
        "raw_extracted_json": dict(row),
    }


def _supabase_request(url: str, key: str, method: str = "GET", payload: Any = None, extra_headers: Optional[Dict[str, str]] = None) -> Any:
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)
    data = json.dumps(payload, default=str).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=20) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body) if body else None


_SYNC_CHUNK_SIZE = 50

# Columns this sync owns outright: provenance of the source document. Always refreshed.
SCRAPER_OWNED_COLUMNS = ("content_sha256", "notice_pdf_url")

# Set once on insert and never changed by a re-sync: identity, workflow state, and
# anything an admin or staff member curates (raw_extracted_json holds admin media/descriptions).
NEVER_UPDATED_COLUMNS = frozenset({
    "id",
    "asset_fingerprint",
    "auction_event_hash",
    "slug",
    "review_status",
    "publication_status",
    "review_notes",
    "verification_dimensions",
    "risk_disclosures",
    "property_title",
    "raw_extracted_json",
    "created_at",
})

_UNREVIEWED_REVIEW_STATUS = "NEEDS_MANUAL_REVIEW"
_UNREVIEWED_PUBLICATION_STATUS = "PENDING_ADMIN_APPROVAL"
_PLACEHOLDER_STRINGS = {"unknown", "see auction notice"}


def _is_blank(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return not value.strip() or value.strip().lower() in _PLACEHOLDER_STRINGS
    if isinstance(value, (list, dict)):
        return len(value) == 0
    return False


def build_existing_row_patch(existing: Dict[str, Any], draft: Dict[str, Any]) -> Dict[str, Any]:
    """
    Patch for an auction event that is already stored.

    Provenance columns are refreshed and last_source_confirmed_at is stamped. While the
    row is still in the state the sync inserted it in, blank columns are backfilled; a
    non-blank value is never replaced. Once a person has moved the row out of that state,
    only provenance changes. Workflow, verification, identity and raw_extracted_json are
    never written.
    """
    patch: Dict[str, Any] = {"last_source_confirmed_at": datetime.now(timezone.utc).isoformat()}
    for col in SCRAPER_OWNED_COLUMNS:
        if draft.get(col):
            patch[col] = draft[col]

    unreviewed = (
        (existing.get("review_status") or _UNREVIEWED_REVIEW_STATUS) == _UNREVIEWED_REVIEW_STATUS
        and (existing.get("publication_status") or _UNREVIEWED_PUBLICATION_STATUS) == _UNREVIEWED_PUBLICATION_STATUS
    )
    if not unreviewed:
        return patch

    for col, value in draft.items():
        if col in NEVER_UPDATED_COLUMNS or col in patch or _is_blank(value):
            continue
        if _is_blank(existing.get(col)):
            patch[col] = value
    return patch


def sync_rows_to_skandx(rows: List[Dict[str, Any]], source_portal: str = "Zenscrape") -> Dict[str, int]:
    """
    Sync Zenscrape rows into SKANDX's Supabase `auction_properties`.

    New auction events are inserted (ignoring a row that appeared concurrently). Existing
    events are patched via build_existing_row_patch, so admin edits, media, verification
    and status survive re-syncs.
    """
    supabase_url = (os.getenv("SUPABASE_URL") or "").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not supabase_url or not service_key:
        return {"synced": 0, "skipped": len(rows)}

    drafts: List[Dict[str, Any]] = []
    for row in rows:
        draft = prepare_skandx_draft(row, source_portal=source_portal)
        if draft is not None:
            drafts.append(draft)

    if not drafts:
        return {"synced": 0, "skipped": len(rows)}

    table_url = f"{supabase_url}/rest/v1/auction_properties"
    insert_url = f"{table_url}?on_conflict=auction_event_hash"
    for idx in range(0, len(drafts), _SYNC_CHUNK_SIZE):
        chunk = drafts[idx : idx + _SYNC_CHUNK_SIZE]
        hashes_csv = ",".join(urllib.parse.quote(d["auction_event_hash"], safe="") for d in chunk)
        existing_url = f"{table_url}?select=*&auction_event_hash=in.({hashes_csv})"
        existing_rows = _supabase_request(existing_url, service_key, method="GET") or []
        existing_by_hash = {
            r["auction_event_hash"]: r
            for r in existing_rows
            if isinstance(r, dict) and r.get("auction_event_hash")
        }

        now_iso = datetime.now(timezone.utc).isoformat()
        new_drafts: List[Dict[str, Any]] = []
        for draft in chunk:
            existing = existing_by_hash.get(draft["auction_event_hash"])
            if existing is None:
                new_drafts.append({**draft, "last_source_confirmed_at": now_iso})
                continue
            patch = build_existing_row_patch(existing, draft)
            hash_q = urllib.parse.quote(draft["auction_event_hash"], safe="")
            _supabase_request(
                f"{table_url}?auction_event_hash=eq.{hash_q}",
                service_key,
                method="PATCH",
                payload=patch,
                extra_headers={"Prefer": "return=minimal"},
            )

        if new_drafts:
            _supabase_request(
                insert_url,
                service_key,
                method="POST",
                payload=new_drafts,
                extra_headers={"Prefer": "resolution=ignore-duplicates,return=minimal"},
            )
    return {"synced": len(drafts), "skipped": len(rows) - len(drafts)}
