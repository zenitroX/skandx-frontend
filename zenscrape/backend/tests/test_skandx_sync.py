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

    draft = prepare_skandx_draft(
        {
            "bank_name": "State Bank of India",
            "district": "Chennai",
            "village_or_locality": "Velachery",
            "survey_numbers": ["123/4A"],
            "reserve_price_inr": "50,00,000",
            "auction_date": "2026-12-20T11:00:00+05:30",
            "notice_url": "https://sbi.bank.in/notice.pdf",
        },
        source_portal="sbi",
    )
    assert draft is not None
    assert draft["publication_status"] == "PENDING_ADMIN_APPROVAL"
    assert draft["review_status"] == "NEEDS_MANUAL_REVIEW"
    assert draft["verification_dimensions"] == {}
    assert draft["risk_disclosures"] == []
    assert draft["reserve_price_inr"] == 5000000
    assert draft["emd_amount_inr"] == 500000
    assert draft["source_portal"] == "sbi"


def test_sync_rows_to_skandx_preserves_published_status(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert sync_rows_to_skandx([{"bank_name": "SBI", "reserve_price_inr": 1000000}]) == {
        "synced": 0,
        "skipped": 1,
    }

    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")

    sample_row = {
        "bank_name": "State Bank of India",
        "district": "Chennai",
        "village_or_locality": "Velachery",
        "survey_numbers": ["123/4A"],
        "reserve_price_inr": 5000000,
        "auction_date": "2026-12-20T11:00:00+05:30",
    }
    expected_hash = prepare_skandx_draft(sample_row)["auction_event_hash"]
    posted_payloads = []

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
            return FakeResp(
                json.dumps([
                    {
                        "auction_event_hash": expected_hash,
                        "review_status": "PUBLISHED",
                        "publication_status": "PUBLISHED",
                    }
                ]).encode("utf-8")
            )
        posted_payloads.append(json.loads(req.data.decode("utf-8")))
        return FakeResp(b"")

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    res = sync_rows_to_skandx([sample_row], source_portal="sbi")
    assert res == {"synced": 1, "skipped": 0}
    assert len(posted_payloads) == 1
    upserted = posted_payloads[0][0]
    assert upserted["auction_event_hash"] == expected_hash
    assert upserted["review_status"] == "PUBLISHED"
    assert upserted["publication_status"] == "PUBLISHED"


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
