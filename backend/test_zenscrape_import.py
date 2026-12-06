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
    called = []

    def api_request(path, method="GET"):
        called.append((path, method))
        return {
            "/api/templates/6/run": {"id": 42},
            "/api/runs/42": {"status": "done", "site": {"notice_batch": batch}},
            "/api/runs/42/export?format=json": export,
        }[path]

    monkeypatch.setattr(importer, "api_request", api_request)
    monkeypatch.setattr(importer, "update", lambda job, **fields: job.update(fields))
    job = {"id": "job-1", "run_id": None, "input_mode": "structured", "zenscrape_template_id": 6}
    importer.process_job(job)

    assert called[0] == ("/api/templates/6/run", "POST")
    assert job["status"] == "completed"
    assert job["result"]["notice_batch"] == batch
    assert len(candidates) == job["result"]["staged"] == 1
    fields = candidates[0]["fields"]
    assert fields["source_listing_url"] == export[0]["source_listing_url"]
    assert fields["source_pdf_url"] == export[0]["source_pdf_url"]
    assert "auction_date" not in fields
