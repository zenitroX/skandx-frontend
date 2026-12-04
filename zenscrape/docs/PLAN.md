# Zenscrape 2.0 — Product Plan

## What it is

A visual web-scraping tool we sell to clients. Each client gets their own
installation (self-hosted with Docker, or a copy we host for them). In the
control panel a client:

1. Enters a target website; we open it in our own browser and show it in the panel.
2. Clicks the data they want (prices, titles, links, images…) and names each field.
3. Saves that as a **template** for the site.
4. Runs the template whenever they need fresh data and exports it (CSV / JSON / API).
5. Edits the template at any time when the site changes or they need more fields.

## Business model

- **License per client**: one-time or yearly, checked by a license key.
- **Self-hosted**: client runs `docker compose up` on their own server.
- **Managed**: we host a separate instance per client (setup fee + monthly).
- Each installation serves one client, so no data mixing between clients and
  no per-tenant billing inside the app.
- Clients bring their own proxies and (later) their own AI API key.

## Architecture

```
Control panel (React)  ──►  API (FastAPI)  ──►  Headless Chromium (Playwright)
                                │
                                └──► Database (PostgreSQL / SQLite in dev)
```

- **Preview**: the target page is rendered by our browser, scripts are stripped,
  and the static copy is shown in a sandboxed iframe with our picker script.
  (Most sites block being framed directly, so this is the only reliable way.)
- **Picker**: proposes selectors for a clicked element, detects repeating
  lists ("this price is one of 20 product cards"), and highlights fields.
- **Template**: URL + optional list selector + fields
  (name, CSS selector, text/html/attribute, single/all matches, item/page scope).
- **Runs**: a template is executed against the live site; results and a copy of
  the template used are stored, with warnings when fields come back empty.

## Roadmap

### Phase 1 — MVP ✅ (current)
- Load any URL in the panel, click-to-select fields, automatic list detection
- Save / edit / delete templates, test before saving
- Run templates, run history, CSV and JSON export
- Broken-template warnings (field empty everywhere, list matched nothing)
- Docker Compose packaging (app + PostgreSQL)

### Phase 1.5 — Logins and site insight ✅
- Login profiles: log in through a live browser in the panel, or import cookies
- Encrypted session storage, attach a login to templates
- Expired-login detection with "log in again" prompts
- Site info box: status, redirects, bot protection, block pages, CAPTCHA,
  login walls, technology, robots.txt, pagination, structured data
- Block pages reported as failures instead of empty results

### Phase 1.6 — Harder to block ✅
- Real Google Chrome + fingerprint fixes (passes all 31 checks on bot.sannysoft.com)
- Proxies: per template or per login, "Test proxy" with IP/country/data-center warning,
  browser time zone and language matched to the proxy
- Polite random delays per site, automatic retries with backoff when blocked
- Cookies kept between runs; logins refreshed after each run
- Preview no longer reveals the panel's address to target sites

### Phase 2 — Real-world sites ✅
- Pagination: "Next" button/link (picked in the preview), page number in the
  address, infinite scroll, "Load more"; page limits; stops at the last page
- Detail pages: follow each row's link, pick fields on a sample detail page
- Field clean-up: number, whole number, pattern (regex)
- Wait for an element before scraping
- Live run progress ("Page 3 of 10", "Detail page 12 of 50")
- Editor tests limited to 2 pages / 3 detail pages to stay quick

### Later for real-world sites
- Custom headers per template
- Parallel detail pages (with per-site limits)
- Login/consent pop-up dismissal steps

### Phase 3 — Automation and integration ✅
- Scheduling (cron-style & friendly intervals) per template ✅
- Client REST API with API keys: protected with Bearer / X-API-Key token ✅
- Webhooks on run completion & failures (POST notification with stats) ✅
- Concurrency isolation: interactive slots separated from batch scrape slots ✅
- SSRF hardening: private & local IP blocking on user-supplied URLs ✅
- Automatic snapshot garbage collector in background ✅
- Redis-backed worker queue for parallel runs (planned)

### Phase 4 — Productization
- Admin login and team users
- License keys with expiry, update channel
- Proxy pools (several proxies per template, rotate on block)
- Alerts (email / webhook) when a template breaks

### Phase 5 — AI (differentiator)
- Self-healing: when a selector breaks, an LLM finds the field on the new page
- "Describe what you want" template creation without clicking
- Automatic field naming and data cleaning

## Legal

Clients choose what they scrape. The license terms must make clients
responsible for complying with target sites' terms and data-protection law
(e.g. GDPR).
