# Staff Workspace schema reconciliation

This map compares the upstream marketplace migrations on `ram` with the Skandx migrations that support staff review and Zenscrape imports.

| Area | Upstream baseline | Port decision |
| --- | --- | --- |
| Properties, leads, admin roles, publication, and customer accounts | Migrations 001–005 match the Skandx copies. | Use the existing tables and roles. |
| Service agreement RPC | Upstream 006 sets the function search path and grants execution to the service role. | Preserve the upstream function and its grants. |
| Legacy scrape status and schedules | Upstream 007 adds `scrape_runs`, media fields, and nullable auction dates. Upstream 008 adds `scrape_settings`. | Keep both migration files and their tables. The Zenscrape import queue tracks a different operation. |
| Staff identity and audit | Upstream has `admin_users` and property audit logs. | Add the staff enum value, unique Supabase Auth link, and staff account audit as forward migration 009. |
| Import queue and recovery | Skandx 008, 011, and 012 define the import job, failed notices, and lease functions. | Port these in dependency order after staff accounts. Preserve server-only access. |
| Candidates and template assignments | Skandx 015 and 017 add candidate staging and template IDs on staff accounts and import jobs. | Port after the import queue. Keep old rows valid when template IDs are absent. |
| Staff review and public listing checks | Skandx 007–010 contain review functions and publication triggers. Skandx 014 adds public search RPCs. | Adapt to upstream publication behavior. Verify the existing admin path and the new staffed path against both pending and published records. |
| Table grants | Skandx 016 grants the Data API access required by the staff API. | Compare privileges table by table. The upstream API has an admin property delete route, so retain the service-role access it requires. |

Run forward migrations against a fresh test database and a copy of the upstream schema with legacy scrape history and published properties. Verify staff and import tables are inaccessible to browser roles, existing records retain their publication state, and the current admin workflow still works. Run the full candidate-to-publication flow before applying the schema to a shared environment.
