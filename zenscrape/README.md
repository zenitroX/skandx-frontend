# Zenscrape 2.0

Visual web scraper: open any website, click the data you want, save it as a
template, and re-run it whenever you need fresh data.

See [docs/PLAN.md](docs/PLAN.md) for the product plan and roadmap.

## Run with Docker (what clients use)

```bash
docker compose up -d --build
```

Open http://localhost:8000. Data is stored in PostgreSQL (`pgdata` volume).
Set `POSTGRES_PASSWORD` in a `.env` file before the first start in production.

## Development

Requirements: Python 3.12+, Node 22+.

```bash
# Backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r backend/requirements.txt pytest httpx
playwright install --with-deps chromium
cd backend && uvicorn app.main:app --reload --port 8000

# Control panel (second terminal) — opens on http://localhost:5173, proxies /api to :8000
cd frontend && npm install && npm run dev
```

In development the app uses SQLite in `backend/data/`. To serve the panel from
the backend instead, run `npm run build` in `frontend/`; the API serves
`frontend/dist` automatically.

### Tests

```bash
cd backend && python -m pytest
```

## How it works

1. **Load page**: the API opens the URL in headless Chromium, waits for it to
   render, removes all scripts, and stores a static copy.
2. **Pick**: the copy is shown in a sandboxed iframe with a picker script.
   Clicking an element proposes a selector and detects repeating lists
   (e.g. one product card out of 20).
3. **Template**: URL + optional list selector + fields. In list mode each list
   item becomes one row.
4. **Run**: the template is applied to the live page; results can be exported as
   CSV or JSON. Fields that come back empty everywhere are flagged.
5. **Site info**: every load, test and run analyses the site (HTTP status,
   redirects, bot protection, block pages, CAPTCHAs, login walls, technology,
   robots.txt, pagination, structured data) and shows a verdict.
6. **Logins**: the user logs in once in a live browser streamed into the panel
   (2FA and CAPTCHAs work because a person handles them), or imports cookies.
   The session is stored encrypted and attached to templates; expired logins
   are detected and the user is asked to log in again.
7. **More pages**: follow a "Next" button, page numbers in the address,
   infinite scroll or "Load more"; open each row's **detail page** for extra
   fields; clean values into numbers or with a pattern.
8. **Not looking like a bot**: real Google Chrome with fingerprint fixes
   (`stealth.js`), proxies per template or login (with matching time zone and
   language), polite random delays, retries with backoff, and cookies kept
   between runs so the site sees a returning visitor.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | SQLite in `backend/data/` | SQLAlchemy database URL |
| `ZS_DATA_DIR` | `backend/data` | Database (SQLite) and page snapshots |
| `ZS_MAX_PAGES` | `3` | Browser pages open at the same time |
| `ZS_NAV_TIMEOUT_MS` | `30000` | Page load timeout |
| `ZS_USER_AGENT` | matches the real browser | Browser user agent |
| `ZS_BROWSER_CHANNEL` | `chrome` | `chrome` (real Google Chrome, hardest to detect), `chromium`, or `chromium-headless-shell` (lightest). Falls back to `chromium` if not installed |
| `ZS_LOCALE` / `ZS_TIMEZONE` | `en-US` / server's | Browser language and clock when no proxy sets them |
| `ZS_MIN_DELAY_MS` | `2000` | Minimum pause between loads on the same site (randomised 1–2×) |
| `ZS_RUN_RETRIES` | `2` | Extra attempts when a run is blocked or fails temporarily |
| `ZS_RETRY_BACKOFF_SECONDS` | `5` | First retry delay; doubles each time |
| `ZS_PROXY_CHECK_URL` | `https://ipinfo.io/json` | Page used by "Test proxy" |
| `ZS_SECRET_KEY` | generated in `ZS_DATA_DIR/secret.key` | Encrypts saved logins. Back it up: losing it means logging in again |
| `ZS_LOGIN_SESSION_IDLE_SECONDS` | `900` | Live login browsers close after this much inactivity |
| `ZS_ALLOW_LOCAL_URLS` | `false` | Set to `1` to allow loading private/local network addresses (SSRF guard) |
| `ZS_API_KEY` | none | Require `Bearer` token or `X-API-Key` on API endpoints for security |
| `ZS_MAX_INTERACTIVE_PAGES` | `2` | Reserved slots for interactive previews and live logins |
| `ZS_MAX_BATCH_PAGES` | `2` | Concurrency slots dedicated to background scraper runs |
| `ZS_SCHEDULER_INTERVAL` | `30` | Check interval in seconds for recurring scheduled templates |

## Project layout

```
backend/app/
  main.py         FastAPI app
  browser.py      shared headless browser
  snapshot.py     page copies for the visual editor
  picker.js       click-to-select script injected into the copies
  extractor.py    applies templates to live pages
  siteinfo.py     site analysis, block and login-wall detection
  livebrowser.py  live login browser (screencast + input relay)
  profiles.py     saved logins, cookie import; crypto.py encrypts them
  proxies.py      proxy settings and "Test proxy"
  stealth.js      fingerprint fixes injected into every page
  runner.py       background runs
  routers/        API endpoints (preview, templates, runs)
frontend/src/
  pages/Editor.tsx      visual template editor
  pages/PickDialog.tsx  "add field" dialog
```
