import importlib.util
import io
import json
import urllib.request
from pathlib import Path

import pytest

from app import runner
from app.notice_parser.fingerprint import (
    generate_asset_fingerprint,
    generate_auction_event_hash,
)
from app.notice_parser.skandx_sync import prepare_skandx_draft, sync_rows_to_skandx


@pytest.mark.parametrize("detail", [None, {
    "strategy": "bank_notice", "link_field": "notice_url", "max_items": 5,
}])
def test_staff_queue_run_exports_without_direct_supabase_sync(client, monkeypatch, detail):
    synced = []
    rows = [{"auction_id": "notice-1"}]

    async def extract(*args, **kwargs):
        return {"status": "done", "rows": rows}

    monkeypatch.setattr(runner, "_extract_with_retries", extract)
    monkeypatch.setattr(runner, "sync_rows_to_skandx",
                        lambda export, source_portal: synced.append((export, source_portal)))
    response = client.post("/api/templates", json={
        "name": "Notice sync test", "url": "https://example.org/notices",
        "fields": [{"name": "notice_url", "selector": "a", "attr": "href"}],
        "detail": detail,
    })
    assert response.status_code == 201, response.text
    path = f"/api/templates/{response.json()['id']}/runs"
    staff = client.post(path, headers={"X-ZS-Staff-Queue": "true"})
    assert staff.status_code == 202, staff.text
    export = client.get(f"/api/runs/{staff.json()['id']}/export?format=json")
    assert export.json() == rows
    assert synced == []
    regular = client.post(path)
    assert regular.status_code == 202, regular.text
    assert synced == [(rows, "Notice sync test")]


def _load_skandx_fingerprint_module():
    root = Path(__file__).resolve().parents[3]
    skandx_fp = root / "scraper" / "database" / "fingerprint.py"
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

    for s in samples:
        zen_fp = generate_asset_fingerprint(
            s["bank_name"], s["district"], s["survey_numbers"], fallback_id=s["fallback_id"]
        )
        sk_fp = skandx.generate_asset_fingerprint(
            s["bank_name"], s["district"], s["survey_numbers"], fallback_id=s["fallback_id"]
        )
        assert zen_fp == sk_fp

        zen_ev = generate_auction_event_hash(zen_fp, s["auction_date"])
        sk_ev = skandx.generate_auction_event_hash(sk_fp, s["auction_date"])
        assert zen_ev == sk_ev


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
