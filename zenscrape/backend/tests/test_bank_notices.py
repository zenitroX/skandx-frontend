import asyncio
from types import SimpleNamespace

import pymupdf

from app.bank_notices import _candidate, collect_notices
from app.extractor import _noop
from app.notice_parser.extractor import _parse_inr_amount

NOTICE_URL = "https://bank.sbi/notice.pdf"


def make_pdf(text):
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((30, 40), text)
        return pdf.tobytes()


def test_notice_extracts_source_values():
    data = make_pdf("""SARFAESI Sale Notice. State Bank of India.
Coimbatore District Survey No 220/5
Reserve Price: INR 3450000
EMD: INR 345000
Auction Date: 12-12-2026
Auction Time: 11:00 AM
This document is issued by the authorized officer for the sale of an immovable
property pursuant to the SARFAESI Act. Refer to this notice for the conditions
of sale and for inspection of the secured asset prior to submission of bids.
The secured creditor reserves the right to cancel the sale as provided by law.""")
    row, issue = _candidate(data, "application/pdf", NOTICE_URL, "SBI auction")
    assert issue is None
    assert row["source_pdf_url"] == NOTICE_URL
    assert row["auction_date"] == "2026-12-12T11:00:00+05:30"
    assert row["reserve_price_inr"] == 3450000
    assert row["emd_amount_inr"] == 345000


def test_partial_notices_are_retained_and_deduplicated(monkeypatch):
    data = make_pdf("SARFAESI notice with incomplete fields")
    fetched = []
    def fetch(url, host):
        fetched.append(url)
        return data, "application/pdf"

    monkeypatch.setattr("app.bank_notices._fetch_document", fetch)
    detail = SimpleNamespace(link_field="notice_url", max_items=3)
    warnings = []
    rows = asyncio.run(collect_notices(
        "https://bank.sbi/notices", detail,
        [{"notice_url": NOTICE_URL}, {"notice_url": "https://bank.sbi/documents/39129/abc?t=Sale+Notice.pdf"}],
        warnings, _noop,
    ))
    assert len(fetched) == 2
    assert len(rows) == 1
    assert rows[0]["source_pdf_url"] == NOTICE_URL
    assert "auction_date" not in rows[0]
    assert "reserve_price_inr" not in rows[0]
    assert any("needs manual review" in warning for warning in warnings)


def test_ocr_punctuation_is_not_parsed_as_money():
    assert _parse_inr_amount("EMD: ,", ("emd",)) is None
    assert _parse_inr_amount("EMD: INR 3,45,000.00", ("emd",)) == 345000
