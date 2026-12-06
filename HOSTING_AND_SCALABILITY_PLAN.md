# SkandX + Zenscrape Hosting & Scalability Plan

* **Date:** 2026-12-06
* **Status:** Verified by Swarm (`infra-ci`, `backend-api`, `ingestion`) + EGM Design Critic (`egm-design`)

---

## 1. Is This Repo Clean & Well Structured?

**Yes.**
- **SKANDX (`frontend/`, `backend/`, `backend/ingestion/`, `deploy/`):** Cleanly separated into React/Vite static frontend, Python API (`backend/app.py`), stateless batch ingestion (`backend/ingestion/`), and Nginx/Docker/PaaS deployment configs (`deploy/`, `docker-compose.yml`, `render.yaml`, `frontend/vercel.json`, `wrangler.json`).
- **Zenscrape (`zenscrape/`):** Self-contained FastAPI + Playwright + React app vendored inside `zenscrape/`, with `pytest.ini` keeping root `pytest` isolated from `zenscrape/backend/tests/conftest.py`.
- **Config Hardening Applied:** `zenscrape/docker-compose.yml` and `zenscrape/docker-compose.prod.yml` now pass `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, bind `127.0.0.1:${ZENSCRAPE_PORT:-8001}:8000` (avoiding `:8000` collision with SKANDX), enforce `POSTGRES_PASSWORD:?` in prod, add memory/log limits, and `skandx_sync.py` chunks `auction_event_hash` lookups in batches of 50 to prevent `414 URI Too Long`.

---

## 2. Hosting Options Across Different Providers

### A. SKANDX Frontend (`frontend/`)
- **Vercel (`frontend/vercel.json`):** Set Root Directory = `frontend`, Build Command = `npm run build`, Output = `dist`. Set `VITE_API_URL` (pointing to your backend HTTPS URL), `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
- **Cloudflare Pages / Workers (`wrangler.json`):** Build `cd frontend && npm ci && npm run build`, serve `./frontend/dist` with `single-page-application` routing (`VITE_API_URL` required at build time).
- **Netlify / Static Nginx (`frontend/Dockerfile`, `frontend/nginx.conf`):** Serve `frontend/dist` behind Nginx/CDN.

### B. SKANDX Backend API (`backend/app.py`)
- **Render (`render.yaml`) or Railway / Fly.io (`backend/Dockerfile`):**
  - Run as **1 instance** (see Scalability below).
  - Required env vars in the provider dashboard: `ENVIRONMENT=production`, `ADMIN_JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TRUSTED_PROXY_IPS` (platform edge proxy CIDR—never leave at `127.0.0.1,::1` on PaaS or rate limits collapse globally), `ALLOWED_ORIGINS` (set **exact** frontend origin(s) like `https://skandx.vercel.app` rather than `*.vercel.app` multi-tenant wildcards), and `GITHUB_DISPATCH_TOKEN` + `GITHUB_REPOSITORY` (so `/api/scrape/trigger` dispatches GitHub Actions instead of spawning Playwright inside a 512MB API container).
- **Self-Hosted VPS (`docker-compose.yml` + `deploy/nginx.conf` + `deploy/skandx.site.conf`):**
  - Runs `backend` (`127.0.0.1:8000`) + `frontend` Nginx + Certbot TLS on one VM, passing `GITHUB_DISPATCH_TOKEN` / `GITHUB_REPOSITORY` and `TRUSTED_PROXY_IPS`.

### C. Zenscrape (`zenscrape/`)
- **Persistent Docker/VPS Host Only** (Fly.io with Volume, Railway with Volume, Hetzner/DigitalOcean/AWS EC2 + `zenscrape/docker-compose.prod.yml` + Caddy TLS):
  - **Why not Render Free / Serverless:** Zenscrape stores encrypted login profiles (`ZS_SECRET_KEY`), PostgreSQL (`pgdata`), and runs headless Chromium (`shm_size: 1gb`, `ZS_MAX_INTERACTIVE_PAGES=1`, `ZS_MAX_BATCH_PAGES=2`).
  - **Required env vars:** `POSTGRES_PASSWORD`, `ZS_API_KEY`, `ZS_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ZS_ALLOW_LOCAL_URLS=false`.

### D. Database & Object Storage
- **Supabase (Managed Postgres + Storage):** Shared source of truth (`auction_properties`, `customer_leads`, `scrape_runs`, `scrape_settings`, buckets `auction-notices` & `auction-images`).

---

## 3. Which App Is Fully Scalable?

| Component | Horizontal Scaling? | Verified Architecture & Real Bottlenecks |
|---|---|---|
| **SKANDX Frontend (`frontend/`)** | **Yes (Fully Scalable)** | Static CDN bundle; scales horizontally to unlimited concurrent buyers with zero backend state. |
| **SKANDX Ingestion (`backend/ingestion/`)** | **Stateless Batch** | Runs as isolated GitHub Actions jobs (`workflow_dispatch` / cron); scales per job without affecting live API traffic. |
| **SKANDX Backend (`backend/app.py`)** | **Single-Instance Only** | Uses stdlib `ThreadingHTTPServer` (unbounded thread-per-connection, single GIL process), in-memory `_cache`/`_stats_cache`/`_contact_rate_limits`/`_login_rate_limits`, and O(N) `get_raw_auctions()` + `_filter_and_paginate_auctions()` in Python. Multiple replicas split rate limits and caches; sustained high traffic requires externalizing rate limits/caching (Redis/CDN) and moving `/api/auctions` filtering into SQL/PostgREST. Also avoid relying on `_in_memory_leads` / `_in_memory_admin_users` fallbacks on ephemeral PaaS restarts. |
| **Zenscrape (`zenscrape/`)** | **Single-Node Stateful** | `runner.py` executes runs in-process inside FastAPI with local `secret.key` and synchronous `SessionLocal()` DB calls. Built for single-node operator/scheduled scraping, not multi-node auto-scaling (would require Redis/Celery + async DB + shared KMS). |
