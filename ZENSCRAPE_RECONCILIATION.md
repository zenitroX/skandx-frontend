# SKANDX & Zenscrape 3.0 Reconciliation Review

* **Date:** 2026-12-04
* **Scope:** Read-only reconciliation of `PROJECT_ROADMAP.md` against commit `ca2fc1d` on `main`, live `--dry-run` results, and migration plan to Zenscrape 3.0.

---

## Summary

- **Verified Codebase State:** All crawler, `site_guard.py`, and `bank_targets.json` changes are committed on `main` at `ca2fc1d` in `origin` (`https://github.com/rajkrish63/real-state-action.git`). Only `PROJECT_ROADMAP.md` is untracked locally (`?? PROJECT_ROADMAP.md`).
- **Live Extraction Baseline:** Only **`baanknet`** (`1,010` intercepted → `10` Tamil Nadu drafts) and **`sbi`** (`48` links found → `15` downloaded → `1` usable draft) produced live records in `--dry-run`. `canara`, `iob`, `c1`, and `eauctionsindia` produced `0` records.
- **Reconciliation Boundary:** SKANDX's staff review queue (`backend/app.py`) reads directly from Supabase `auction_properties` (`publication_status = "PENDING_ADMIN_APPROVAL"`, `review_status = "NEEDS_MANUAL_REVIEW"`). Zenscrape 3.0 can replace SKANDX's Playwright scrapers source-by-source if it reuses SKANDX's SARFAESI OCR/schema/fingerprinting modules and writes the exact `auction_properties` draft contract.

---

## 1. Repository, Branch, Commit & File Locations *(Verified)*

- **Remotes:**
  - `origin`: `https://github.com/rajkrish63/real-state-action.git`
  - `auction`: `https://github.com/zenitroX/real-estate-auction-.git`
- **Branch & HEAD Commit:** `main` at `ca2fc1d` (`chore: security hardening, audit fixes, site_guard, and bank_targets config`; preceded by `d2edc3b`, `a1c4947`)
- **Uncommitted Local Files:** `git status -s` shows only `?? PROJECT_ROADMAP.md`.
- **Committed Locations (`ca2fc1d`):**
  - `site_guard.py`: `backend/ingestion/scrapers/site_guard.py`
  - `bank_targets.json`: `backend/ingestion/scrapers/bank_targets.json`
  - Baanknet structured-record mapper: `BaanknetScraper._map_structured_record()` in `backend/ingestion/scrapers/baanknet_scraper.py#L141-L216`

---

## 2. Source-by-Source Dry-Run Results *(Verified)*

**Test Environment & Date:** `2026-12-04` (local Windows 11, Python `3.12.8`, Playwright headless Chromium, local NAT64 IPv6 network, `--mode scrape --dry-run` — no Supabase writes).

| Source | Exact URL Tested | Found | Downloaded | Parsed | Usable Drafts | Outcome & Notes |
|---|---|---:|---:|---:|---:|---|
| **`baanknet`** | `https://baanknet.com/property-listing` | 1,010 (API hits) | 0 PDFs | 10 | **10** | `completed` (`200 OK`, `task-3201.log`). Note: an earlier 11:02 run timed out/returned 0 after 39s. |
| **`sbi`** | `https://sbi.bank.in/web/sbi-in-the-news/auction-notices/sarfaesi-and-others` | 48 PDFs | 15 (cap) | 1 | **1** | `completed` (`200 OK`, ~7.5m CPU RapidOCR). |
| **`canara`** | `https://www.canarabank.bank.in` | 0 | 0 | 0 | **0** | `completed` (`200 OK`, homepage has no `.pdf` notice links). |
| **`iob`** | `https://www.iob.bank.in/TenderDetails.aspx?Tendertype=E_Auction` | 0 | 0 | 0 | **0** | `blocked` (`HTTP 404` caught by `site_guard.py`). |
| **`c1`** | `https://www.bankeauctions.com` | 0 | 0 | 0 | **0** | `blocked` locally (`validate_public_http_url` rejected NAT64 IPv6 `64:ff9b::e8d:4061`). Not tested on IPv4/cloud. |
| **`eauctionsindia`** | `https://www.eauctionsindia.com` | 0 | 0 | 0 | **0** | `blocked` (`HTTP 403` Cloudflare `"Just a moment..."` caught by `site_guard.py`). |

- **Why 1,010 Baanknet records became 10 Tamil Nadu drafts:**
  1. `BaanknetScraper._handle_response()` (`backend/ingestion/scrapers/baanknet_scraper.py#L84-L86`) filters `target_state="Tamil Nadu"` (`"tamil nadu" in item_state` or state-less) before adding to `intercepted_records`.
  2. `_map_structured_record()` (`backend/ingestion/scrapers/baanknet_scraper.py#L141-L216`) drops hits missing a positive `auctionPrice` / `propertyPrice` / `reservePrice`.
  3. `_is_upcoming_or_undated()` (`backend/ingestion/main.py#L102-L110`, `L370`) skips past-dated auctions (`auction_date[:10] < today_IST`).
  4. Note: In `task-3201.log`, 2 Krishnagiri Indian Bank drafts shared `auction_event_hash` `8a70ab616967` and 4 Coimbatore Central Bank drafts shared `0fb60b07a74a` (same bank + district + survey + date).
- **Why only 1 of 15 SBI PDFs produced a valid record:**
  - `BankNoticeCrawler` caps downloads at `max_pdfs_per_target = 15` (`backend/ingestion/scrapers/bank_notice_crawler.py#L57`).
  - `OpenSourceAuctionExtractor.extract()` (`backend/ingestion/ocr_pipeline/opensource_extractor.py#L182-L185`) skips any PDF without a positive `"reserve price"` / `"upset price"`. 14 of the 15 PDFs were general T&C or non-pricing notices; only `ARJUN+PULP+SALE+NOTICE.pdf` had a reserve price (`71,400,000`) and upcoming date (`2026-12-18`), passing `evaluate_sanity()`.

---

## 3. Redacted Sample Outputs *(Verified)*

### Baanknet Sample (from `task-3201.log` + `baanknet_scraper.py#L141-L216`)
| Field | Value (Redacted) | Origin |
|---|---|---|
| **Auction ID (`auction_event_hash`)** | `e5071b6490cb...` | Computed (`fingerprint.py`) |
| **Source URL** | `https://baanknet.com/property-listing` | Crawler target |
| **Notice / Detail URL (`source_pdf_url`)** | `https://baanknet.com/property-detail/<REDACTED_ID>` | From `propertyDetailId` / `propertyUniqueId` (or `property-listing` fallback) |
| **Bank** | `"Indian Overseas Bank"` | Source (`bankName`) |
| **District** | `"Chennai"` | Source (`districtName`) |
| **Survey / Door No.** | `["IOBA0H..."]` | **Inferred** from `propertyUniqueId` (`L174-175`) when address lacks `S.F. No.` |
| **Reserve Price (INR)** | `62500000` | Source (`auctionPrice` / `reservePrice`) |
| **EMD (INR)** | `6250000` | Source (`emdAmount`) or **defaulted** to `10%` of reserve (`L181`) |
| **Auction Start Date & Time** | `2026-...+05:30` (2 other TN drafts had `null` / `TBD`) | Source (`auctionStartDate`) + `+05:30` IST appended (`_to_ist_iso`) |
| **Review / Publication Status** | `"NEEDS_MANUAL_REVIEW"` / `"PENDING_ADMIN_APPROVAL"` | **Defaulted** (`supabase_client.py`) |

### SBI Sample (from `tmp_notices/sbi_4a3dcf7c50ae354c.pdf` via `prepare_auction_record`)
| Field | Value (Redacted) | Origin |
|---|---|---|
| **Auction ID (`auction_event_hash`)** | `c7758c064f0d5a64592008b8c01649c1d85526ca60ac9119dc060e42bfcf7b42` | Computed (`fingerprint.py`) |
| **Source URL** | `https://sbi.bank.in/web/sbi-in-the-news/auction-notices/sarfaesi-and-others` | Crawler target |
| **Notice URL (`source_pdf_url`)** | `https://sbi.bank.in/documents/39129/b37fa0ea-9a14-6024-ade0-a64c638f636b?t=ARJUN+PULP+SALE+NOTICE.pdf` | Source anchor (`notice_pdf_url` becomes Supabase Storage URL on live run) |
| **Bank** | `"State Bank of India"` | Source PDF |
| **District** | `"Chennai"` (`village_or_locality`: `"No.74 Thuvarasi Village"`) | Source PDF |
| **Survey / Door No.** | `survey_numbers`: `["23", "19", "20"]`, `patta_or_door_no`: `null` | Survey from PDF; door no. **missing** |
| **Reserve Price (INR)** | `71400000` | Source PDF |
| **EMD (INR)** | `7140000` | Source PDF |
| **Auction Start Date & Time** | `"2026-12-18T11:00:00+05:30"` | Date from PDF; `11:00:00+05:30` time **defaulted** (`opensource_extractor.py#L141`) |
| **EMD Last Date / Borrower / Phone** | `emd_last_date`: `null`; borrower/phone: `[REDACTED]` | `emd_last_date` **missing**; PII from PDF |
| **Review / Publication Status** | `"NEEDS_MANUAL_REVIEW"` / `"PENDING_ADMIN_APPROVAL"` | **Defaulted** (`supabase_client.py`) |

---

## 4. Code to Bring Into Zenscrape 3.0 *(Verified Files vs. Proposals)*

### Reusable Directly (Copy as a self-contained SARFAESI module)
- **Files from `backend/ingestion/` (commit `ca2fc1d`):**
  - `backend/ingestion/ocr_pipeline/pdf_router.py` (PyMuPDF + pdfplumber + image compression)
  - `backend/ingestion/ocr_pipeline/opensource_extractor.py` (RapidOCR + SARFAESI field extraction)
  - `backend/ingestion/models/auction_schema.py` (Pydantic schemas + `convert_area_description_to_sqft`)
  - `backend/ingestion/database/fingerprint.py` (`generate_asset_fingerprint`, `generate_auction_event_hash`)
  - `backend/ingestion/database/supabase_client.py` (`evaluate_sanity`, `prepare_auction_record`, `AuctionDatabaseClient`)
  - `backend/ingestion/config/settings.py`
- **Python Dependencies (`backend/requirements.txt`):** `python-dotenv>=1.0.1`, `pydantic>=2.10.0`, `pydantic-settings>=2.7.0`, `supabase>=2.11.0`, `httpx>=0.28.0`, `pymupdf>=1.25.0`, `pdfplumber>=0.11.0`, `rapidocr-onnxruntime>=1.4.0`, `dateparser>=1.2.0` (plus `Pillow`).
- **Supabase Tables & Buckets (`backend/migrations/001, 004, 007, 008`):**
  - Tables: `auction_properties` (unique `auction_event_hash`, `asset_fingerprint`, `content_sha256`), `scrape_runs`, `scrape_settings`.
  - Storage buckets: `auction-notices` and `auction-images`.
  - **No new DB migrations needed** if Zenscrape 3.0 writes to these existing tables using `service_role`.

### Needs Adaptation *(Proposal)*
1. **Zenscrape Runs Page → SKANDX `scrape_runs`:** Adapt Zenscrape's run-completion hook to optionally mirror run summaries into Supabase `scrape_runs` (`portal`, `status`, `listings_scraped`, `listings_skipped`, `source_results`, `error_summary`), or keep Zenscrape's Runs page as the scraper-ops UI while SKANDX's Admin Desk handles only `auction_properties`.
2. **SKANDX Staff Review Queue Contract:** Any Zenscrape template/extractor writing to `auction_properties` must populate:
   - Required non-nulls (`001`): `bank_name`, `village_or_locality`, `reserve_price_inr`, `emd_amount_inr`, `asset_fingerprint`, `auction_event_hash`.
   - Draft gates (`004`, `backend/app.py#L2077-L2088`): `publication_status = "PENDING_ADMIN_APPROVAL"`, `review_status = "NEEDS_MANUAL_REVIEW"`, `verification_dimensions = {}`, `risk_disclosures = []`, unique `slug`.

---

## 5. Remaining Dependencies on SKANDX & Ordered Migration Plan

### Verified Coupling in SKANDX Today
- **GitHub Actions (`.github/workflows/scrape.yml`):** Hourly cron (`0 * * * *`) + `workflow_dispatch` runs `backend/ingestion/main.py --mode scrape`.
- **SKANDX Backend (`backend/app.py`):**
  - `POST /api/scrape/trigger` (`L1928-2019`) dispatches `scrape.yml` (or spawns `backend/ingestion/main.py` locally).
  - `GET / PATCH /api/scrape/schedule` (`L1610-1618`, `L2119-2139`) reads/writes `scrape_settings` (`id="default"`).
  - `GET /api/scrape/runs` (`L1593-1607`) reads `scrape_runs`.
  - `GET /api/admin/properties` and `PATCH /api/admin/properties` (`L1575-1590`, `L2055-2106`) have **no dependency** on the built-in crawler—they read/update Supabase `auction_properties` directly.

### Ordered Migration Plan *(Proposal)*

1. **Port the SARFAESI post-processor into Zenscrape 3.0:** Vendor `pdf_router.py`, `opensource_extractor.py`, `auction_schema.py`, `fingerprint.py`, and `supabase_client.py` into Zenscrape 3.0 so template runs output `PENDING_ADMIN_APPROVAL` / `NEEDS_MANUAL_REVIEW` rows to `auction_properties`.
2. **Verify duplicate handling before live writes:** Dry-run Zenscrape 3.0 against SBI and Baanknet and confirm `auction_event_hash`, `asset_fingerprint`, `source_pdf_url`, and `content_sha256` match SKANDX's hashes so `upsert_property()` updates/skips cleanly without duplicating rows or overwriting `PUBLISHED` listings.
3. **Migrate `eauctionsindia`, `canara`, `iob`, and `c1` first (0-risk cutover):** These 4 yield `0` records in SKANDX today; build/test their Zenscrape templates first.
4. **Migrate `sbi`:** Run Zenscrape 3.0 for SBI PDF discovery → SARFAESI OCR → `auction_properties`. Once 2 consecutive runs match SKANDX's output with zero duplicate rows, remove `sbi` from SKANDX's active schedule.
5. **Migrate `baanknet`:** Keep SKANDX's `--portal baanknet` active until Zenscrape 3.0 reliably paginates/captures Baanknet's `property-filter` listings with matching `auction_event_hash` drafts.
6. **Turn off SKANDX's built-in crawler & hourly cron:** After 48–72 hours of clean Zenscrape 3.0 runs feeding SKANDX's staff review queue, set `enabled = false` in `scrape_settings` and disable `.github/workflows/scrape.yml`, keeping SKANDX's `backend/app.py` staff review queue and buyer APIs untouched.
