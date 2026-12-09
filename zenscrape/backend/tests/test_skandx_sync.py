import hashlib
import importlib.util
import io
import json
import urllib.request
from pathlib import Path

from app.notice_parser.fingerprint import (
    generate_asset_fingerprint,
    generate_auction_event_hash,
)
from app.notice_parser.skandx_sync import prepare_skandx_draft, sync_rows_to_skandx


def _load_skandx_fingerprint_module():
    root = Path(__file__).resolve().parents[3]
    candidates = [
        root / "backend" / "ingestion" / "database" / "fingerprint.py",
        root / "real estate" / "backend" / "ingestion" / "database" / "fingerprint.py",
    ]
    skandx_fp = next((p for p in candidates if p.exists()), None)
    if skandx_fp is None:
        return None
    spec = importlib.util.spec_from_file_location("skandx_fingerprint", skandx_fp)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_fingerprint_matches_skandx_for_sbi_and_baanknet_samples():
    skandx = _load_skandx_fingerprint_module()
    samples = [
        # SBI sample
        {
            "bank_name": "State Bank of India",
            "district": "Chennai",
            "survey_numbers": ["23", "19", "20"],
            "fallback_id": "No.74 Thuvarasi Village",
            "auction_date": "2026-12-18T11:00:00+05:30",
        },
        # Baanknet sample (survey fallback / prefix normalization)
        {
            "bank_name": "Indian Overseas Bank",
            "district": "Chennai",
            "survey_numbers": ["S.F. No. 124/2A", "R.S. No. 78/2B"],
            "fallback_id": "IOBA0H1234",
            "auction_date": "2026-12-22T11:00:00+05:30",
        },
        # Undated fallback-only sample
        {
            "bank_name": "Canara Bank",
            "district": "Coimbatore",
            "survey_numbers": [],
            "fallback_id": "Door No. 42, RS Puram",
            "auction_date": None,
        },
    ]

    expected_payloads = [
        ("statebankofindia|chennai|19,20,23", "2026-12-18"),
        ("indianoverseasbank|chennai|1242a,782b", "2026-12-22"),
        ("canarabank|coimbatore|fallback:doorno42rspuram", "undated"),
    ]

    for s, (exp_fp_payload, exp_date) in zip(samples, expected_payloads):
        zen_fp = generate_asset_fingerprint(
            s["bank_name"], s["district"], s["survey_numbers"], fallback_id=s["fallback_id"]
        )
        zen_ev = generate_auction_event_hash(zen_fp, s["auction_date"])
        if skandx is not None:
            sk_fp = skandx.generate_asset_fingerprint(
                s["bank_name"], s["district"], s["survey_numbers"], fallback_id=s["fallback_id"]
            )
            assert zen_fp == sk_fp
            assert zen_ev == skandx.generate_auction_event_hash(sk_fp, s["auction_date"])
        else:
            exp_fp = hashlib.sha256(exp_fp_payload.encode("utf-8")).hexdigest()
            assert zen_fp == exp_fp
            assert zen_ev == hashlib.sha256(f"{exp_fp}|{exp_date}".encode("utf-8")).hexdigest()


def test_prepare_skandx_draft_contract_and_skips_missing_reserve():
    assert prepare_skandx_draft({"bank_name": "SBI", "reserve_price_inr": 0}) is None
    assert prepare_skandx_draft({"bank_name": "SBI", "reserve_price_inr": None}) is None
    assert prepare_skandx_draft({"bank_name": "", "reserve_price_inr": 5000000}) is None
    # No EMD or auction date: skipped rather than invented (both are NOT NULL columns)
    assert prepare_skandx_draft(
        {"bank_name": "SBI", "reserve_price_inr": 5000000, "auction_date": "2026-12-20"}
    ) is None
    assert prepare_skandx_draft(
        {"bank_name": "SBI", "reserve_price_inr": 5000000, "emd_amount_inr": 500000}
    ) is None

    draft = prepare_skandx_draft(
        {
            "bank_name": "State Bank of India",
            "district": "Chennai",
            "village_or_locality": "Velachery",
            "survey_numbers": ["123/4A"],
            "reserve_price_inr": "50,00,000",
            "emd_amount_inr": "5,00,000",
            "auction_date": "2026-12-20T11:00:00+05:30",
            "notice_url": "https://sbi.bank.in/notice.pdf",
        },
        source_portal="sbi",
    )
    assert draft is not None
    assert draft["publication_status"] == "PENDING_ADMIN_APPROVAL"
    assert draft["review_status"] == "NEEDS_MANUAL_REVIEW"
    assert "verification_dimensions" not in draft
    assert "risk_disclosures" not in draft
    assert draft["reserve_price_inr"] == 5000000
    assert draft["emd_amount_inr"] == 500000
    assert draft["asset_category"] == "OTHER"
    assert draft["source_portal"] == "sbi"


class _FakeResp:
    def __init__(self, body_bytes):
        self._buf = io.BytesIO(body_bytes)
    def __enter__(self):
        return self
    def __exit__(self, *args):
        return False
    def read(self):
        return self._buf.read()


_SAMPLE_ROW = {
    "bank_name": "State Bank of India",
    "district": "Chennai",
    "village_or_locality": "Velachery",
    "survey_numbers": ["123/4A"],
    "reserve_price_inr": 5000000,
    "emd_amount_inr": 500000,
    "borrower_name": "Fresh Borrower",
    "content_sha256": "new-sha",
    "auction_date": "2026-12-20T11:00:00+05:30",
}


def _run_sync_against(monkeypatch, existing_row):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
    calls = []

    def fake_urlopen(req, timeout=20):
        if req.get_method() == "GET":
            return _FakeResp(json.dumps([existing_row] if existing_row else []).encode("utf-8"))
        calls.append((req.get_method(), req.full_url, json.loads(req.data.decode("utf-8")), dict(req.header_items())))
        return _FakeResp(b"")

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    res = sync_rows_to_skandx([_SAMPLE_ROW], source_portal="sbi")
    return res, calls


def test_sync_skips_when_unconfigured(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert sync_rows_to_skandx([{"bank_name": "SBI", "reserve_price_inr": 1000000}]) == {
        "synced": 0,
        "skipped": 1,
    }


def test_resync_of_published_row_only_touches_provenance(monkeypatch):
    expected_hash = prepare_skandx_draft(_SAMPLE_ROW)["auction_event_hash"]
    existing = {
        "auction_event_hash": expected_hash,
        "review_status": "PUBLISHED",
        "publication_status": "PUBLISHED",
        "borrower_name": None,
        "reserve_price_inr": 4800000,
        "verification_dimensions": {"title": {"status": "verified"}},
        "risk_disclosures": ["Tenant in occupation"],
        "raw_extracted_json": {"images": ["https://cdn/admin.jpg"], "desc": "Admin copy"},
    }
    res, calls = _run_sync_against(monkeypatch, existing)
    assert res == {"synced": 1, "skipped": 0}
    assert len(calls) == 1
    method, url, patch, _ = calls[0]
    assert method == "PATCH"
    assert url.endswith(f"auction_event_hash=eq.{expected_hash}")
    assert set(patch) == {"last_source_confirmed_at", "content_sha256"}


def test_resync_of_unreviewed_row_backfills_blank_columns_only(monkeypatch):
    expected_hash = prepare_skandx_draft(_SAMPLE_ROW)["auction_event_hash"]
    existing = {
        "auction_event_hash": expected_hash,
        "review_status": "NEEDS_MANUAL_REVIEW",
        "publication_status": "PENDING_ADMIN_APPROVAL",
        "borrower_name": "",
        "district": "Unknown",
        "reserve_price_inr": 4800000,
    }
    _, calls = _run_sync_against(monkeypatch, existing)
    method, _, patch, _ = calls[0]
    assert method == "PATCH"
    assert patch["borrower_name"] == "Fresh Borrower"
    assert patch["district"] == "Chennai"
    for col in ("reserve_price_inr", "review_status", "publication_status",
                "verification_dimensions", "risk_disclosures", "raw_extracted_json", "slug"):
        assert col not in patch, col


def test_new_row_is_inserted_with_ignore_duplicates(monkeypatch):
    _, calls = _run_sync_against(monkeypatch, None)
    assert len(calls) == 1
    method, url, payload, headers = calls[0]
    assert method == "POST"
    assert "on_conflict=auction_event_hash" in url
    assert "resolution=ignore-duplicates" in headers.get("Prefer", "")
    assert payload[0]["review_status"] == "NEEDS_MANUAL_REVIEW"
    assert payload[0]["last_source_confirmed_at"]


def test_sync_rows_to_skandx_chunks_large_batches(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")

    rows = [
        {
            "bank_name": "State Bank of India",
            "district": "Chennai",
            "village_or_locality": "Velachery",
            "survey_numbers": [f"100/{i}"],
            "reserve_price_inr": 5000000 + i,
            "emd_amount_inr": 500000,
            "auction_date": "2026-12-20T11:00:00+05:30",
        }
        for i in range(60)
    ]

    get_calls = []
    post_batches = []

    class FakeResp:
        def __init__(self, body_bytes):
            self._buf = io.BytesIO(body_bytes)
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def read(self):
            return self._buf.read()

    def fake_urlopen(req, timeout=20):
        if req.get_method() == "GET":
            get_calls.append(req.full_url)
            return FakeResp(b"[]")
        post_batches.append(json.loads(req.data.decode("utf-8")))
        return FakeResp(b"")

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    res = sync_rows_to_skandx(rows, source_portal="sbi")
    assert res == {"synced": 60, "skipped": 0}
    assert len(get_calls) == 2
    assert len(post_batches) == 2
    assert [len(b) for b in post_batches] == [50, 10]
