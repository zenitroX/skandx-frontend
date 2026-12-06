"""Check the Skandx and Zenscrape staging deployments with read-only requests."""

import argparse
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def origin(value):
    parsed = urlsplit(value)
    if (not parsed.hostname or parsed.username or parsed.password or parsed.query
            or parsed.fragment or parsed.path not in ("", "/")
            or (parsed.scheme != "https" and not (
                parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1", "::1")
            ))):
        raise ValueError("Use a staging HTTPS origin, or a loopback HTTP origin for local checks.")
    return value.rstrip("/")


def get_json(opener, base, path, *, headers=None, expected=200):
    request = Request(base + path, headers={"Accept": "application/json", **(headers or {})})
    try:
        response = opener.open(request, timeout=10)
    except HTTPError as error:
        response = error
    with response:
        if response.code != expected:
            raise RuntimeError(f"{path} returned HTTP {response.code}; expected {expected}.")
        return json.load(response)


def check(api, scraper, template_id, staff_token, scraper_key):
    api, scraper = origin(api), origin(scraper)
    opener = build_opener(NoRedirects())
    staff_headers = {"Authorization": f"Bearer {staff_token}"}
    scraper_headers = {"X-API-Key": scraper_key}

    health = get_json(opener, api, "/api/health")
    if health.get("status") != "healthy" or not health.get("supabase_connected"):
        raise RuntimeError("The Skandx API must be healthy and configured for Supabase.")
    if get_json(opener, scraper, "/api/health").get("status") != "ok":
        raise RuntimeError("The Zenscrape API health check failed.")
    inventory = get_json(opener, api, "/api/v1/auctions?page=1&limit=1")
    rows = inventory.get("data")
    paging = inventory.get("pagination") or {}
    if (inventory.get("source") not in ("SUPABASE_LIVE", "MEMORY_CACHE")
            or paging.get("page") != 1 or paging.get("limit") != 1 or not isinstance(rows, list)
            or len(rows) > 1 or any(row.get("publication_status") != "PUBLISHED" for row in rows)):
        raise RuntimeError("The public API did not return paginated, published-only Supabase inventory.")

    get_json(opener, api, "/api/admin/staff-accounts", expected=401)
    get_json(opener, api, "/api/admin/staff-workflow?templates=1", expected=401)
    get_json(opener, api, "/api/admin/staff-accounts", headers=staff_headers, expected=401)
    catalog = get_json(opener, api, "/api/admin/staff-workflow?templates=1", headers=staff_headers)
    if not catalog.get("assignments_enabled"):
        raise RuntimeError("Skandx does not have Zenscrape template assignments enabled.")
    assigned = next((item for item in catalog.get("templates", []) if item.get("id") == template_id), None)
    if assigned is None:
        raise RuntimeError(f"The staff account is missing its assignment for template {template_id}.")
    template = get_json(opener, scraper, f"/api/templates/{template_id}", headers=scraper_headers)
    if template.get("id") != template_id or template.get("name") != assigned.get("name"):
        raise RuntimeError("The Skandx assignment differs from the template returned by this Zenscrape API.")
    get_json(opener, api, f"/api/admin/staff-workflow?candidates=1&template_id={template_id}", headers=staff_headers)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", required=True, help="Skandx API staging origin")
    parser.add_argument("--scraper", required=True, help="Zenscrape staging origin")
    parser.add_argument("--template-id", type=int, required=True)
    args = parser.parse_args()
    staff_token = os.getenv("SKANDX_STAGING_STAFF_TOKEN")
    scraper_key = os.getenv("ZENSCRAPE_STAGING_API_KEY")
    if not staff_token or not scraper_key or args.template_id < 1:
        parser.error("Set SKANDX_STAGING_STAFF_TOKEN and ZENSCRAPE_STAGING_API_KEY and provide a valid template ID.")
    try:
        check(args.api, args.scraper, args.template_id, staff_token, scraper_key)
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f"Staff staging preflight failed: {error}\n")
    print("Staff staging preflight passed. No scraper runs or draft writes were started.")


if __name__ == "__main__":
    main()
