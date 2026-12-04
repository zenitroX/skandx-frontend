# SkandX Bank Auction Platform — Project Vision, Progress, Gaps & Flexible Paths

* **Date:** 2026-12-04
* **Scope:** End-to-end overview from initial concept (`0`) to complete production vision, grounded in verified repo state.

---

## 1. The Complete Vision (0 → 100%)

Indian SARFAESI / bank-auction real-estate notices are scattered across bank websites, multi-page PDFs (often scanned or using legacy Tamil fonts), and inconsistent listing formats.

**SkandX's complete vision** is a verified, self-updating bank-auction marketplace:
1. **Automated Discovery:** Crawlers monitor Indian bank e-auction portals and notice tables on a schedule or on demand.
2. **Multimodal Extraction & Deduplication:** Notice PDFs and property images are downloaded safely, routed through digital text extraction (PyMuPDF), local OCR (RapidOCR), and multimodal LLM extraction (Gemini), deduplicated by asset fingerprint (`survey_no` + `district` + `bank`), and tracked for repeat-auction price drops.
3. **Human-in-the-Loop Verification:** Every newly ingested listing enters `PENDING_ADMIN_APPROVAL` / `NEEDS_MANUAL_REVIEW` and cannot go `PUBLISHED` until an admin verifies source documents and auction details.
4. **Buyer Marketplace & Lead Desk:** Buyers filter verified auctions by district, category, and price (in Indian numbering), inspect notice PDFs and maps, compare properties, and submit advisory leads.

---

## 2. How Far We Have Achieved (Verified Today)

### A. Backend API & Security (`backend/app.py`)
* **Auction & Stats Endpoints:** `/api/v1/auctions` (paginated, stripped of internal/PII fields, singleflight 60s cache), `/api/stats` (30s cached with `Cache-Control`), `/sitemap.xml`.
* **Authentication & Transport Security:** Admin JWT/HMAC auth, hybrid RSA-AES login envelope (`backend/hybrid_crypto.py`), HTTPS-only `*.vercel.app` CORS allowlist, CIDR-aware `TRUSTED_PROXY_IPS`, sliding-window rate limiters, and `no-store` cache headers on sensitive routes.
* **Verification & Persistence:** Strict `verification_dimensions` publication gate (`source_checked` and `auction_details_checked` == `COMPLETED`), `chk_lead_status`-aligned lead management, streaming `/api/admin/pdf-proxy` with `%PDF-` magic-byte and SSRF IP-pinning checks, and a Supabase circuit breaker (`CLOSED` when healthy).
* **Scrape Control:** `/api/scrape/runs`, `/api/scrape/schedule`, and `/api/scrape/trigger` (dispatches GitHub Actions when configured, or falls back to local `backend/ingestion/main.py` subprocess execution).

### B. Ingestion & OCR Pipeline (`backend/ingestion/`)
* **Playwright Scrapers:** `baanknet_scraper.py` (SPA XHR JSON interceptor), `bank_notice_crawler.py` (anchor/PDF crawler), `base_scraper.py` (streaming downloads with byte caps, SSRF peer-IP checks, Linux-aligned `stealth.js` headers).
* **Block & Login-Wall Detection (`scrapers/site_guard.py`):** Detects HTTP `401/403/407/429/503`, WAF vendors (Cloudflare, Akamai, DataDome, PerimeterX, Imperva, AWS WAF), CAPTCHA widgets, login redirects, and SPA XHR blocks.
* **Config-Driven Targets (`scrapers/bank_targets.json`):** Single JSON registry driving `BankNoticeCrawler` and `--portal` CLI choices.
* **OCR & Deduplication:** `pdf_router.py`, `opensource_extractor.py` (SARFAESI regex + `PossessionType.UNKNOWN` fallback), `fingerprint.py`, and `supabase_client.py` (`ScrapeRunTracker`).

### C. Frontend (`frontend/src/`)
* **Buyer Views:** `HomeView`, `PropertiesView` (filters, reset, Indian currency formatting), `PropertyDetailsView` (gallery, facts, notice modal), `CompareView`, and `DashboardView` (logout clears `localStorage` and state).
* **Admin Views:** `AdminLoginView` (accessible directly via `/admin`), `AdminView` (Verification Queue with `verification_dimensions` publish gate, Edit modal, PDF preview modal with `blobUrl` cleanup, Leads tab, and Crawler & Schedule tab).

### D. Verified Baseline
* **Automated Tests:** `93/93` Python tests (`backend/ingestion/tests/test_pipeline.py` + `backend/test_app_security.py`), `7/7` frontend unit tests (`node --test`), Vite production build (`npm run build`), and Nginx validator (`deploy/validate_nginx_config.py`) all pass.
* **Live Local App:** Running cleanly on `http://127.0.0.1:8000` (`GET /api/health` → `200 OK`) and `http://localhost:5173/` (non-destructive browser check passed with zero uncaught console errors).
* **Live Portal `--dry-run`:** `baanknet` intercepted **1,010** records (`10` Tamil Nadu records prepared) and `sbi` found **48** PDFs (`15` processed, `1` valid record extracted).

---

## 3. Remaining Gaps to Overcome

| Area | Current Gap | Impact |
|---|---|---|
| **Bank Portal Targets (`bank_targets.json`)** | `canara` points to homepage (`0` PDFs); `iob` returns `HTTP 404`; `eauctionsindia` is Cloudflare-gated (`HTTP 403`); `c1` (`bankeauctions.com`) failed on local NAT64 IPv6 DNS (`64:ff9b::/96`). | Only `baanknet` and `sbi` currently yield live records automatically. |
| **Admin Crawler UI (`AdminView.jsx`)** | `Portal Scope` dropdown only lists `all`, `baanknet`, `banks`; `Recent Scrape Runs` table does not display `run.error_summary` or color-code `blocked` / `login_required` badges. | Admins cannot trigger individual banks from the UI or see why a run was blocked without opening logs/DB. |
| **Unverified Live Write Flows** | Live browser verification was non-destructive; Admin login → Publish property → Buyer lead submission has not been clicked through end-to-end against live Supabase. | Low risk (covered by unit tests), but needs one live smoke test. |
| **Broken External Image URL** | One external Unsplash URL on `/auctions` returns `404` / `ERR_BLOCKED_BY_ORB`. | One listing card renders without a thumbnail. |
| **Production Hosting (If Deploying)** | `render.yaml` / Vercel / GitHub Secrets require production env vars (`TRUSTED_PROXY_IPS`, `GITHUB_DISPATCH_TOKEN`, `ADMIN_JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`), and `docker compose up` / live TLS Certbot Nginx have not been runtime-tested. | Required only when moving off localhost to public hosting. |

---

## 4. Scraping-Only Strategy: Flexible Ways to Scale Coverage

Assuming hosting is not a constraint, here is the practical, flexible roadmap focused purely on **scraping & ingestion**:

### Current Portal Status
* **Working live:** `baanknet` (`1,010` records intercepted via JSON API) and `sbi` (`48` PDFs found, `15` processed, `1` extracted), plus `--mode folder` for manual PDF/image OCR.
* **Not producing records:** `canara` (homepage URL has `0` PDFs), `iob` (`HTTP 404`), `c1` (`bankeauctions.com` rejected on NAT64 IPv6 networks `64:ff9b::/96`), and `eauctionsindia` (`HTTP 403` Cloudflare challenge).

### Flexible Ways Forward (Ordered by ROI)

1. **Scale Baanknet First (`backend/ingestion/scrapers/baanknet_scraper.py`)**
   * `BaanknetScraper` currently defaults to `target_state="Tamil Nadu"` and `max_pages=5`, yet already intercepts `1,010` records in one pass.
   * **Action:** Support multi-state iteration (or an all-states mode) and raise `max_pages` to capture full national inventory from the official PSB Alliance portal.
2. **Fix & Expand Direct PSU Bank Notice Pages (`backend/ingestion/scrapers/bank_targets.json`)**
   * **Action:** Replace `canara` and `iob` URLs with their active SARFAESI notice subpages and add direct notice-board URLs for other PSU banks (Indian Bank, Bank of Baroda, Union Bank, PNB). Any portal with `.pdf` links works via JSON config alone.
3. **Add an HTML Row/Card Extractor for Non-PDF Portals**
   * `BankNoticeCrawler` only downloads `<a href="*.pdf">` links.
   * **Action:** For bank portals that render auction listings in HTML tables or cards without direct PDF links, add a structured HTML-row-to-`ExtractedAuctionProperty` mapper (mirroring `BaanknetScraper._map_structured_record`) instead of relying solely on PDF OCR.
4. **Skip Cloudflare Aggregators (`eauctionsindia`)**
   * **Action:** Remove `eauctionsindia` from automated runs; for any gated aggregator notices, ingest manually downloaded PDFs via `--mode folder` or integrate a commercial SARFAESI data API if needed later.
