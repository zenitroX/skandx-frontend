# SKANDX — Bank Auction Real Estate Marketplace

Institutional discovery, SARFAESI notice verification, and buyer facilitation platform for Indian bank-auction properties.

The repository contains the following application components:

| Module | Directory | Description | Docs |
| --- | --- | --- | --- |
| **Frontend** | `frontend/` | React 19 + Vite + Tailwind CSS v4 customer marketplace & Admin Operations Desk | [frontend/README.md](frontend/README.md) |
| **Backend API** | `backend/` | Multi-threaded Python REST API, Supabase proxy, Hybrid RSA+AES auth, & SQL migrations | [backend/README.md](backend/README.md) |
| **Scraper & OCR** | `scraper/` | Playwright portal crawlers, PyMuPDF/RapidOCR extraction, & SHA-256 deduplication | [scraper/README.md](scraper/README.md) |
| **Zenscrape** | `zenscrape/` | Template editor, scheduled extraction, notice runs, and exports | [Zenscrape integration plan](docs/ZENSCRAPE_INTEGRATION_PLAN.md) |

---

## Architecture Overview

1. **Scraper & OCR (`scraper/`)** crawls bank & SARFAESI portals (`baanknet_scraper.py`, `bank_notice_crawler.py`), extracts structured property details via PyMuPDF + `pdfplumber` + `rapidocr-onnxruntime`, deduplicates documents/images by SHA-256, and upserts pending records into Supabase (`auction_properties`, `scrape_runs`) without overwriting already-published statuses.
2. **Backend API (`backend/`)** serves verified listings (`GET /api/v1/auctions`), buyer leads and 5% service-agreement capture (`POST /api/v1/leads`, `GET /api/v1/me/leads`), Admin Desk CRUD (`GET/PATCH/DELETE /api/admin/properties`, `GET/PATCH /api/admin/leads`), streaming PDF proxy with SSRF protection (`GET /api/admin/pdf-proxy`), and Hybrid `RSA-OAEP-256 + AES-256-GCM` login decryption (`GET /api/auth/public-key`, `POST /api/admin/login`).
3. **Frontend (`frontend/`)** renders the buyer catalog, property detail views, comparison tool, buyer watchlist/profile portal (`DashboardView`), and Admin Operations Desk (`AdminView`) using centralized theme tokens in `frontend/src/styles/colors.css`.

---

## Local Quick Start

### 1. Backend API (`backend/`)
```powershell
python -m venv .venv
.\.venv\Scripts\activate
pip install -r backend/requirements.txt
python serve.py
```
- Runs on `http://127.0.0.1:8000` by default.
- Copy `.env.example` / `backend/.env.example` to `backend/.env` and set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_JWT_SECRET`, and `RSA_PRIVATE_KEY_PEM` (required in `staging`/`production`).

### 2. Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev -- --port 5173
```
- Runs on `http://localhost:5173` (admin portal at `http://localhost:5173/#admin` or `/admin`).
- Copy `frontend/.env.example` to `frontend/.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `VITE_API_URL`.

### 3. Scraper & OCR (`scraper/`)
```powershell
pip install -r scraper/requirements.txt
playwright install chromium --with-deps
python scraper/main.py --mode scrape --portal all
```
- Also runs automatically on schedule or manual trigger via `.github/workflows/scrape.yml` (or `scraper/.github/workflows/scrape.yml` when split into its own repo).

---

## Security Highlights
- **Hybrid `RSA-OAEP-256 + AES-256-GCM` Login Envelope:** `frontend/src/lib/hybridCrypto.js` encrypts admin credentials in the browser using native Web Crypto (`window.crypto.subtle`) and the public key from `GET /api/auth/public-key`; `backend/hybrid_crypto.py` decrypts the envelope server-side.
- **Admin Token & Rate Limiting:** HMAC-SHA256 signed admin tokens (`ADMIN_JWT_SECRET`), per-IP rate limiting on login and lead submission, strict `ALLOWED_ORIGINS` CORS checks, and SSRF IP-pinning on `GET /api/admin/pdf-proxy`.
- **Database Access Control:** Postgres migrations (`backend/migrations/001`–`008`) enforce RLS and `service_role`-only execution on `create_lead_with_agreement`.
- **Nginx & CSP Headers:** `frontend/nginx.conf` and `deploy/` enforce `no-cache` on `index.html`, HSTS, frame protections, and Content Security Policy headers.

---

## Testing & Build Verification

### Backend & Scraper (`pytest`)
```powershell
.\.venv\Scripts\python.exe -m pytest backend/ scraper/ -q
```

### Frontend (`node --test` & `vite build`)
```powershell
cd frontend
npm test
npm run build
```

### Nginx Config Validation
```powershell
.\.venv\Scripts\python.exe deploy/validate_nginx_config.py
```
