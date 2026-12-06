# Zenscrape integration plan

The `ram` branch brings the newer Zenscrape changes into this repository's `zenscrape/` checkout. The Skandx marketplace backend and the standalone `scraper/` workflow remain available during migration.

## Included in this branch

1. Keep the vendored proxy settings, saved logins, browser pacing, and Chrome with Chromium fallback.
2. Add the [Baanknet Tamil Nadu pilot](../zenscrape/docs/templates/Baanknet-Tamil-Nadu-Pilot.json), [Canara Tamil Nadu](../zenscrape/docs/templates/Canara-Tamil-Nadu-Notices.json), and [IOB e-auctions](../zenscrape/docs/templates/IOB-E-Auction-Notices.json) templates. Scheduling starts disabled.
3. Bring over bank-notice batch history, overlapping-run protection, source links for manual review, and the read-only run detail UI.
4. Preserve existing direct Supabase sync for normal runs. Runs started with the staff-queue mode keep the result available through the Zenscrape API for the importer, without also writing a property draft through auto-sync.

## Staff Workspace migration and cutover

1. Bring the Staff Workspace, importer, and review permissions into the marketplace in a follow-up change. Reconcile the database first. Both codebases already use migration numbers 007 and 008 for different changes, so assign forward migration numbers after comparing the deployed schema.
2. Deploy the components to a test environment. Assign the templates and verify the full flow from a scrape through candidate review and admin publication. Check repeat imports, missing values, source links, and OCR.
3. Move overlapping collection jobs to Zenscrape one source at a time. Verify the bounded Baanknet pilot's coverage and check any remaining manual CLI users before retiring the standalone jobs.
