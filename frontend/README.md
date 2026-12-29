# Skandaxis Frontend (`frontend/`)

React 19 + Vite single-page application for the Skandaxis bank-auction real estate marketplace and Admin Operations Desk.

## Stack
- React 19, React Router DOM 7, Vite 6, Tailwind CSS v4
- Supabase JS (`@supabase/supabase-js`) for buyer auth & saved watchlists
- Native Web Crypto (`src/lib/hybridCrypto.js`) for Hybrid `RSA-OAEP-256 + AES-256-GCM` admin login encryption

## Local Development
```bash
npm install
npm run dev -- --port 5173
```

## Scripts
- `npm run dev` — Start Vite dev server (proxies `/api` to the backend)
- `npm test` — Run unit tests (`node --test src/**/*.test.js`)
- `npm run build` — Build production bundle into `dist/`

## Environment Variables
Create `frontend/.env` from `.env.example`:
- `VITE_API_URL` / `VITE_API_BASE_URL` — Backend API origin (leave empty in local dev to use Vite proxy)
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anon key

## Structure
- `src/views/` — Customer pages (`HomeView`, `PropertiesView`, `PropertyDetailsView`, `CompareView`, `DashboardView`, `ServicesView`, `AboutView`) and Admin (`AdminView`, `AdminLoginView`)
- `src/components/` — Shared layout, modals, property cards, and UI primitives
- `src/styles/colors.css` — Single centralized palette file (`:root` CSS variables)
- `src/data/` — API client (`api.js`) and formatting/URL helpers (`propertiesData.js`)
- `nginx.conf` & `Dockerfile` — Production container serving `dist/` with SPA fallback and CSP headers
