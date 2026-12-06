"""Preserve and normalize structured auction exports for staff review."""

from datetime import datetime
import re
from urllib.parse import urlsplit


def _row_value(row, keys):
    for key in keys:
        value = row.get(key)
        if isinstance(value, (str, int, float)) and not isinstance(value, bool):
            text = str(value).strip()
            if text:
                return text
    return ""

def normalize_structured_candidate(row):
    if not isinstance(row, dict):
        raise ValueError("Expected a JSON object for the scraper row.")
    external_ref = _row_value(row, ("auction_id", "property_id", "external_id", "id"))
    if not external_ref or len(external_ref) > 240:
        raise ValueError("The scraper row needs a valid auction ID or property ID.")
    aliases = {
        "property_title": ("property_title", "title", "asset"),
        "bank_name": ("bank_name", "bank"),
        "village_or_locality": ("village_or_locality", "property_location", "location"),
        "district": ("district",), "state": ("state",),
        "property_type": ("property_type", "asset_category"),
        "asset_reference": ("asset_reference", "survey_number", "patta_or_door_no"),
        "submission_date": ("submission_date", "submission_deadline", "emd_last_date"),
    }
    fields = {name: value[:240] for name, keys in aliases.items() if (value := _row_value(row, keys))}
    for name, keys in (
        ("reserve_price_inr", ("reserve_price_inr", "reserve_price", "property_price")),
        ("emd_amount_inr", ("emd_amount_inr", "emd")),
    ):
        raw = _row_value(row, keys)
        if raw:
            amount = re.sub(r"^(?:₹|INR\b|Rs\.?\s*)", "", raw, flags=re.IGNORECASE).strip().replace(",", "")
            if re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,2})?", amount):
                fields[name] = amount
            else:
                fields[f"{name}_raw"] = raw[:240]
    date = _row_value(row, ("auction_date", "auction_datetime"))
    if date:
        try:
            parsed = datetime.fromisoformat(date)
            if parsed.tzinfo is not None:
                fields["auction_date"] = parsed.isoformat()
        except ValueError:
            pass
    for name, keys in (
        ("source_listing_url", ("source_listing_url", "listing_url", "source_url")),
        ("source_pdf_url", ("source_pdf_url", "notice_url", "pdf_url")),
    ):
        link = _row_value(row, keys)
        try:
            parsed = urlsplit(link)
            if (len(link) <= 2000 and parsed.scheme in ("http", "https") and parsed.hostname
                    and parsed.username is None and parsed.password is None):
                fields[name] = link
        except ValueError:
            continue
    if row.get("location_review") == "needs_attention":
        fields["location_review"] = "needs_attention"
        expected_state = _row_value(row, ("location_review_state",))
        if expected_state:
            fields["location_review_state"] = expected_state[:80]
        fields.pop("state", None)
    return external_ref, fields

def raw_candidate_fields(row):
    """Keep the scraper values available to staff alongside the prepared fields."""
    private_keys = {"password", "api_key", "access_token", "refresh_token", "authorization", "cookie"}
    internal_keys = {"source_index_fingerprint", "source_checked_at"}
    raw = {}
    remaining = 32_000
    for key, value in row.items():
        normalized_key = re.sub(r"[^a-z0-9]+", "_", key.lower())
        if normalized_key in private_keys or key in internal_keys or value is None:
            continue
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
        label = key[:100]
        raw[label] = text[:min(8000, remaining)]
        remaining -= len(raw[label]) + len(label)
        if remaining <= 0 or len(raw) >= 32:
            break
    return raw
