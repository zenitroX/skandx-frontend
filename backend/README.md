# SKANDX Backend API (`backend/`)

Multi-threaded Python REST API server handling public auction discovery, authenticated buyer leads/service agreements, admin verification/publishing, PDF proxying, and scraper orchestration.

## Features
- **Public API:** `GET /api/v1/auctions`, `GET /api/v1/auctions/:idOrSlug`, `GET /api/v1/districts`, `GET /api/stats`, `GET /api/health`
- **Auth & Hybrid Crypto:** `GET /api/auth/public-key`, `POST /api/admin/login` (supports Hybrid `RSA-OAEP-256 + AES-256-GCM` encrypted login envelopes via `hybrid_crypto.py`)
- **Buyer Leads:** `POST /api/v1/leads`, `GET /api/v1/me/leads`
- **Admin Desk API:** `GET/PATCH/DELETE /api/admin/properties`, `GET/PATCH /api/admin/leads`, `GET /api/admin/advisors`, `GET /api/admin/pdf-proxy`, `POST /api/scrape/trigger`, `GET /api/scrape/runs`, `GET/PATCH /api/scrape/schedule`

## Local Development
```bash
pip install -r requirements.txt
python app.py
```

## Tests
```bash
pytest test_app_security.py -v
```

## Environment Variables
Create `backend/.env` from `.env.example`:
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_KEY`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_JWT_SECRET`
- `RSA_PRIVATE_KEY_PEM` (required in `staging`/`production` for Hybrid RSA-OAEP decryption)
- `ALLOWED_ORIGINS`, `TRUSTED_PROXY_IPS`, `ENVIRONMENT`
- `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPOSITORY` (to dispatch the standalone scraper workflow)

## Structure
- `app.py` — HTTP server, routes, auth, rate limiting, and Supabase proxy
- `hybrid_crypto.py` — `RSA-OAEP-256 + AES-256-GCM` envelope encryption/decryption
- `migrations/` — SQL DDL migrations (`001`–`008`) for Supabase/Postgres
- `data/` — Local fallback snapshots (`auctions_data.json`, `scrape_schedule.json`)
- `Dockerfile` — Standalone API container
