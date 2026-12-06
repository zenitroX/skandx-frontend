"""Fetch Zenscrape runs for the staff candidate queue."""

import ipaddress
import json
import os
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

RUN_WAIT_SECONDS = 15 * 60
PRIVATE_NETWORKS = tuple(ipaddress.ip_network(value) for value in
                         ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"))


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ZenscrapeClient:
    def __init__(self):
        self.base = os.getenv("ZENSCRAPE_URL", "").rstrip("/")
        self.private_http_host = os.getenv("ZENSCRAPE_PRIVATE_HTTP_HOST", "").strip().lower()
        self.key = os.getenv("ZENSCRAPE_API_KEY", "")
        self.template = os.getenv("ZENSCRAPE_TEMPLATE_ID", "")
        self.api = build_opener(NoRedirects())
        self.private_api = build_opener(ProxyHandler({}), NoRedirects())

    @property
    def enabled(self):
        url = urlsplit(self.base)
        return bool(
            self.key
            and self.template.isascii() and self.template.isdecimal()
            and not (url.username or url.password or url.query or url.fragment)
            and (url.scheme == "https" and url.hostname or
                 url.scheme == "http" and url.hostname and (
                     url.hostname in ("localhost", "127.0.0.1", "::1") or
                     url.hostname == self.private_http_host))
        )

    def api_request(self, path, method="GET"):
        url = urlsplit(self.base)
        opener = self.api
        if url.scheme == "http":
            opener = self.private_api
            if url.hostname not in ("localhost", "127.0.0.1", "::1"):
                if url.hostname != self.private_http_host:
                    raise ValueError("The scraper HTTP host has not been approved for private networking.")
                records = socket.getaddrinfo(url.hostname, url.port or 80, type=socket.SOCK_STREAM)
                addresses = [ipaddress.ip_address(record[4][0]) for record in records]
                if not addresses or any(not any(address in network for network in PRIVATE_NETWORKS)
                                        for address in addresses):
                    raise ValueError("The scraper HTTP host must resolve to private addresses.")
        request = Request(self.base + path, method=method, headers={
            "X-API-Key": self.key, "Accept": "application/json", "X-ZS-Staff-Queue": "true",
        })
        with opener.open(request, timeout=12) as response:
            payload = response.read(4 * 1024 * 1024 + 1)
            if len(payload) > 4 * 1024 * 1024:
                raise ValueError("Zenscrape response exceeds the import limit.")
            return json.loads(payload)

    def start_run(self, template_id=None):
        path = f"/api/templates/{template_id if template_id is not None else self.template}"
        try:
            run = self.api_request(path + "/run", "POST")
        except HTTPError as error:
            if error.code not in (404, 405):
                raise
            run = self.api_request(path + "/runs", "POST")
        run_id = int(run.get("run_id") or run["id"])
        if run_id < 1:
            raise ValueError("Zenscrape returned an invalid run ID.")
        return run_id

    def wait_for_rows(self, run_id):
        deadline = time.monotonic() + RUN_WAIT_SECONDS
        while time.monotonic() < deadline:
            try:
                detail = self.api_request(f"/api/runs/{run_id}")
            except (TimeoutError, URLError) as error:
                if isinstance(error, HTTPError) and error.code not in (429, 500, 502, 503, 504):
                    raise
                time.sleep(4)
                continue
            status = str(detail["status"]).lower()
            if status in ("done", "completed", "success", "succeeded"):
                rows = self.api_request(f"/api/runs/{run_id}/export?format=json")
                if isinstance(rows, dict):
                    rows = rows.get("rows", rows.get("data"))
                if not isinstance(rows, list):
                    raise ValueError("Zenscrape export must contain a list of rows.")
                return rows, (detail.get("site") or {}).get("notice_batch")
            if status in ("failed", "error", "cancelled", "canceled"):
                raise ValueError(f"Zenscrape run {run_id} ended with status {status}.")
            time.sleep(4)
        raise TimeoutError(f"Zenscrape run {run_id} is still unfinished after 15 minutes. Check its status before starting another run.")
