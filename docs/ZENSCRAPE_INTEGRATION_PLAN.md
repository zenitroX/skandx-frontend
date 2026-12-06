# Zenscrape integration plan

The `ram` branch brings the newer Zenscrape changes into this repository's `zenscrape/` checkout. The Skandx marketplace backend and the standalone `scraper/` workflow remain available during migration.

## Included in this branch

1. Keep the vendored proxy settings, saved logins, browser pacing, and Chrome with Chromium fallback.
2. Add the [Baanknet Tamil Nadu pilot](../zenscrape/docs/templates/Baanknet-Tamil-Nadu-Pilot.json), [Canara Tamil Nadu](../zenscrape/docs/templates/Canara-Tamil-Nadu-Notices.json), and [IOB e-auctions](../zenscrape/docs/templates/IOB-E-Auction-Notices.json) templates. Scheduling starts disabled.
3. Bring over bank-notice batch history, overlapping-run protection, source links for manual review, and the read-only run detail UI.
4. Preserve existing direct Supabase sync for normal runs. Runs started with the staff-queue mode keep the result available through the Zenscrape API for the importer, without also writing a property draft through auto-sync.

## Staff Workspace setup and cutover

Use the [staging runbook](STAFF_STAGING_RUNBOOK.md) for deployment settings, preflight checks, and the browser verification sequence.

1. Apply forward migrations 009–014 in an isolated test Supabase project. The [schema reconciliation](STAFF_SCHEMA_RECONCILIATION.md) maps these changes against upstream migrations 001–008.
2. Configure the backend's Zenscrape URL, API key, and default template ID. Set `STAFF_INVITE_REDIRECT_URL` to the frontend invite route with `staff_invite=1` and add the same URL to the Supabase Auth allowlist.
3. Sign in as an admin, invite a staff account, and assign a template from **Staff Accounts**. In **Staff Workspace**, run the template and trace its export into candidate review and admin publication. Check repeat imports, missing values, source links, and OCR.
4. The Staff Workspace imports structured exports. An acquisition-capable user can dismiss a recorded failure for an assigned source. Retry collection through the assigned Zenscrape template. The marketplace API does not perform individual PDF OCR retries.
5. Move overlapping collection jobs to Zenscrape one source at a time. Verify the bounded Baanknet pilot's coverage and check any remaining manual CLI users before retiring the standalone jobs.
