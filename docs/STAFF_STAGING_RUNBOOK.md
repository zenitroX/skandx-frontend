# Staff Workspace staging runbook

Use the marketplace API and the vendored Zenscrape from the `ram` branch, with a dedicated Supabase test project. Record each deployed commit, both staging origins, and the Supabase project reference. Keep the existing live Zenscrape service outside this test.

## 1. Configure staging

1. Apply migrations 001–014 to a clean Supabase test project, or apply the outstanding migrations if it already has the upstream baseline. The [database verification workflow](../.github/workflows/staff-schema.yml) exercises clean installs and upgrades.
2. Deploy the Skandx backend and frontend to staging. Point their Supabase settings at the same test project and set the frontend API origin to the staging backend.
3. Deploy `zenscrape/` with its own staging PostgreSQL and app volumes. Set the Skandx API's `ZENSCRAPE_URL` to that scraper origin and match `ZENSCRAPE_API_KEY` to its `ZS_API_KEY`. Leave daily imports and template schedules disabled for the initial checks.
4. Import the test templates into Zenscrape. Set `ZENSCRAPE_TEMPLATE_ID` to the default auction source in the staging scraper. Template IDs are environment-specific.
5. Set `STAFF_INVITE_REDIRECT_URL` to the staging frontend URL with `staff_invite=1` and allow that exact URL in Supabase Auth. Invite a regular Staff test account and assign one template through **Staff Accounts**.

## 2. Run the read-only preflight

Set local environment variables `SKANDX_STAGING_STAFF_TOKEN` and `ZENSCRAPE_STAGING_API_KEY` for the regular Staff test account and staging scraper key. Substitute the staging origins and assigned template ID.

```text
python scripts/check_staff_staging.py --api https://api.staging.example --scraper https://scraper.staging.example --template-id 5
```

The script checks health, Supabase-backed public inventory, access restrictions, the template assignment, and candidate queue access. It only makes GET requests.

## 3. Verify the browser workflow

| Check | Expected result |
| --- | --- |
| Run the assigned Bankeauctions Tamil Nadu template from the Staff Workspace. | The import links to a Zenscrape run and stages candidates. Direct Zenscrape sync is skipped for the staff-requested run. |
| Open a candidate and compare it with the listing and notice. Run the same template again. | Both links remain usable. Missing fields stay blank for staff, and the repeat import avoids duplicate candidates. |
| Complete acquisition, verification, and legal review. Correct a reserve price before publication. | Verification reopens. The listing appears publicly in staging only after the checks are complete again and an admin publishes it. |
| Run an assigned SBI or IOB notice template. | The deployed OCR and manual-review fallback work. A failed document can be traced through its source or a run warning. |

Record the template and run IDs, candidate counts, failed notices, and publication result. Select the first source for cutover based on those results. Baanknet remains a pilot pending catalog coverage verification.
