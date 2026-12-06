import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from types import SimpleNamespace

from backend.zenscrape_import import ZenscrapeImport


def test_worker_stages_partial_export_with_source_links(monkeypatch):
    candidates = []

    def request(path, body, **kwargs):
        assert path.startswith("/rest/v1/auction_import_candidates?")
        assert kwargs["prefer"] == "resolution=ignore-duplicates,return=representation"
        candidates.append(body)
        return [{"id": "candidate-1"}]

    importer = ZenscrapeImport(SimpleNamespace(request=request))
    export = [{
        "auction_id": "notice-1",
        "source_listing_url": "https://www.iob.bank.in/en/e-auctions",
        "source_pdf_url": "https://www.iob.bank.in/documents/notice.pdf",
    }]
    batch = {"total": 2, "checked": 1, "remaining": 1, "attempted": 1, "failed": 0}
    class ScraperHandler(BaseHTTPRequestHandler):
        def do_POST(self):
            if (self.path, self.headers.get("X-API-Key"), self.headers.get("X-ZS-Staff-Queue")) != (
                "/api/templates/6/run", "fixture-key", "true",
            ):
                self.send_error(403)
                return
            self.send_json({"id": 42})

        def do_GET(self):
            if self.headers.get("X-API-Key") != "fixture-key":
                self.send_error(403)
                return
            if self.path == "/api/runs/42":
                self.send_json({"status": "done", "site": {"notice_batch": batch}})
            elif self.path == "/api/runs/42/export?format=json":
                self.send_json(export)
            else:
                self.send_error(404)

        def send_json(self, payload):
            encoded = json.dumps(payload).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

    monkeypatch.setattr(importer, "update", lambda job, **fields: job.update(fields))
    job = {"id": "job-1", "run_id": None, "input_mode": "structured", "zenscrape_template_id": 6}
    with ThreadingHTTPServer(("127.0.0.1", 0), ScraperHandler) as server:
        importer.base = f"http://127.0.0.1:{server.server_port}"
        importer.key = "fixture-key"
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            importer.process_job(job)
        finally:
            server.shutdown()
            thread.join()

    assert job["run_id"] == 42
    assert job["status"] == "completed"
    assert job["result"]["notice_batch"] == batch
    assert len(candidates) == job["result"]["staged"] == 1
    fields = candidates[0]["fields"]
    assert fields["source_listing_url"] == export[0]["source_listing_url"]
    assert fields["source_pdf_url"] == export[0]["source_pdf_url"]
    assert "auction_date" not in fields
