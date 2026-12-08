# Skandx frontend

This repository contains the Vite application for the customer marketplace,
Admin Desk, and Staff Desk. The production backend and scraper are maintained
in [skandx-backend](https://github.com/zenitroX/skandx-backend) and
[skandx-zenscraper](https://github.com/zenitroX/skandx-zenscraper).

## Local development

```sh
cd frontend
npm ci
npm run dev
```

Copy `frontend/.env.example` to `frontend/.env` and configure the API origin
and public Supabase settings. See the [frontend README](frontend/README.md) for
the application routes and build instructions.

## Build and deploy

From `frontend/`, run `npm test` and `npm run build`. The repository-root
Vercel configuration builds the application under `frontend/` and publishes
`frontend/dist`. A Vercel project configured with `frontend/` as its Root
Directory uses the Vercel configuration in that directory.
