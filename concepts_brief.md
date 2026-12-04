# Selective Porting of Block Detection, Stealth Alignment & Config-Driven Targets into `backend/ingestion/`

* **Author:** rajkrish63
* **Date:** 2026-12-03

## Overview

SkandX's bank-auction ingestion pipeline (`backend/ingestion/`) already handles SARFAESI PDF/image downloads, PyMuPDF/RapidOCR/Gemini extraction, and asset fingerprinting inside stateless GitHub Actions runs. Instead of deploying `Zenscrape-2.0` as a second persistent FastAPI + PostgreSQL + Chrome server, this brief evaluates selectively porting **only** lightweight block/login-wall detection, fixing an existing `stealth.js` fingerprint mismatch, and consolidating bank target selectors into a single config registry.

## Analysis

Goldfish reviewers across design, codebase, architecture, comprehension, and inventive-catalyst lenses surfaced four concrete findings against our initial Option A hypothesis:

1. **`stealth.js` is already ported—but has a cross-layer mismatch:** `backend/ingestion/scrapers/stealth.js` already exists (identical to `Zenscrape-2.0/backend/app/stealth.js`) and is injected in `BaseScraper.new_page()`. However, `BaseScraper` sends a `Windows NT 10.0` Chrome/124 User-Agent while `stealth.js` spoofs a Linux Mesa Intel UHD 630 WebGL renderer—a detectable Windows-UA + Linux-GPU contradiction. Aligning UA/platform with the actual Chromium runtime (or one coherent profile) is what is actually needed.
2. **Silent 0-record runs hide WAF blocks and login walls:** `BankNoticeCrawler.scrape()` and `BaanknetScraper.scrape()` discard the `Response` returned by `page.goto()`, catch navigation errors internally, and return 0 items—causing `main.py` to record `status = "completed"`. Additionally, `main.py` aggregates `canara`, `iob`, `sbi`, and `c1` under a single `source_results["bank_crawler"]` key, hiding which specific bank failed.
3. **Document-only `siteinfo.py` misses SPA XHR blocks:** Porting the full `Zenscrape-2.0/backend/app/siteinfo.py` brings unneeded dependencies (`PageLoad` from `browser.py`), `robots.txt` fetches, and CMS/framework fingerprinting. For SkandX, we only need two lightweight primitives:
   - `inspect_navigation(page, response)` in `BaseScraper` (HTTP status, block titles, CAPTCHA widgets, WAF headers/cookies, login-wall detection).
   - XHR status inspection in `BaanknetScraper._handle_response()` (catching 403/429/503 responses even when the SPA shell returns HTTP 200).
   Recording `"blocked"` / `"login_required"` with `protection` and `http_status` per target in `scrape_runs.source_results` acts as an empirical telemetry gate: if GitHub Actions datacenter IPs are persistently blocked, that data justifies escalating to proxies or `Zenscrape-2.0` (Option B).
4. **JSON config alone does not eliminate Python edits:** Moving selectors to a JSON file (`bank_targets.json`) only removes Python edits for new portals if `DEFAULT_BANK_TARGETS`, `filter_bank_targets()`, and `main.py` `--portal` CLI choices all derive dynamically from that single registry, and if targets support scoped container/link/wait selectors rather than only page-wide `a[href]` scanning.

**Ideal Final Result:** Failed or blocked bank portals surface immediately as `"blocked"` or `"login_required"` per portal in `scrape_runs` with diagnostic metadata, `stealth.js` and HTTP headers present a consistent browser profile, and new table-based bank portals can be added via one validated config file—with zero new servers or databases.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Align `BaseScraper` User-Agent / `Sec-Ch-Ua-Platform` with `stealth.js` WebGL renderer.
  * Port trimmed block/CAPTCHA/WAF/login-wall checks from `Zenscrape-2.0/backend/app/siteinfo.py` into `BaseScraper`, plus XHR status checks in `BaanknetScraper`.
  * Report per-portal status (`"completed"`, `"blocked"`, `"login_required"`, `"failed"`) and diagnostics inside `scrape_runs.source_results`.
  * Unify `DEFAULT_BANK_TARGETS`, `filter_bank_targets()`, and `--portal` CLI validation around one schema-validated target registry (`bank_targets.json`).
* **Out-of-Scope Non-Goals:**
  * Running `Zenscrape-2.0` as a separate FastAPI/PostgreSQL server (Option B).
  * Merging SkandX's `backend/app.py` with `Zenscrape-2.0` (Option C).
  * Porting `siteinfo.py`'s `robots.txt` fetcher or CMS/framework fingerprinting (`_ANALYZE_JS`).
  * Automated 2FA/CAPTCHA solving or live streamed browser logins inside GitHub Actions.

## Alternatives Weighed

* **Option B — `Zenscrape-2.0` as Upstream Discovery Feeder:** Use `Zenscrape-2.0`'s visual picker, proxy manager, and live login browser to feed notice URLs into `backend/ingestion`. *Deferred:* Requires hosting and securing a second persistent Docker/VM + PostgreSQL + Chrome stack; only justified if `scrape_runs` telemetry proves stateless GitHub Actions IPs are persistently blocked or portals add mandatory 2FA logins.
* **Option C — Full Backend Merge:** Rewrite `backend/app.py` onto Zenscrape's FastAPI + Postgres server. *Rejected:* Couples marketplace traffic to heavy headless Chrome processes and abandons the existing Supabase + GitHub Actions architecture without buyer-facing value.
* **Porting Full `siteinfo.py` Verbatim:** *Rejected:* Imports Zenscrape-specific `browser.py` classes and performs extra `robots.txt` / tech-stack checks that add latency and brittleness to headless cron runs.

## Key Decisions & Staging for Next Steps

* **Open Questions to Resolve Before Drafting (`/egm-draft`):**
  1. Does Supabase `scrape_runs` enforce any `CHECK` constraint on `status` or `source_results` JSON keys if we emit `"blocked"` / `"login_required"` per target?
  2. Which of the 5 current portals (`baanknet`, `canara`, `iob`, `sbi`, `c1`) are actively failing or returning 0 records today?
  3. Should `bank_targets.json` stick to scoped link/container/wait selectors, or do any target banks need row/column table parsing?
