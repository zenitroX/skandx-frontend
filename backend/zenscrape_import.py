"""Queue Zenscrape exports and stage candidates for staff review."""

import logging
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlencode

if __package__:
    from .failed_notices import FAILURES_PATH, dismiss_failed_notice, record_failure
    from .import_candidates import normalize_structured_candidate, raw_candidate_fields
    from .zenscrape_catalog import template_catalog
    from .zenscrape_client import ZenscrapeClient
else:
    from failed_notices import FAILURES_PATH, dismiss_failed_notice, record_failure
    from import_candidates import normalize_structured_candidate, raw_candidate_fields
    from zenscrape_catalog import template_catalog
    from zenscrape_client import ZenscrapeClient

logger = logging.getLogger(__name__)
JOB_PATH = "/rest/v1/auction_import_jobs"
CANDIDATES_PATH = "/rest/v1/auction_import_candidates"
FAILURE_PAGE_SIZE = 20
HISTORY_PAGE_SIZE = 10
HISTORY_FIELDS = "id,status,run_id,result,created_at,requested_by,retry_notice_id,started_at,finished_at,input_mode"
MAX_STRUCTURED_ROWS = 250
INDIA_TIME = timezone(timedelta(hours=5, minutes=30))


class ZenscrapeImport(ZenscrapeClient):
    def __init__(self, store):
        super().__init__()
        self.store = store
        self.source = os.getenv("ZENSCRAPE_SOURCE_NAME") or "Bank auction notices"
        hour = os.getenv("ZENSCRAPE_DAILY_IMPORT_HOUR_IST", "").strip()
        self.daily_hour = int(hour) if hour.isdecimal() and 0 <= int(hour) <= 23 else None
        self.next_schedule_check = 0.0
        self.wake = threading.Event()

    @property
    def enabled(self):
        return bool(self.store.url and self.store.key and super().enabled)

    def template_catalog(self):
        return template_catalog(self)

    def handle_failed_notice(self, body, actor):
        return dismiss_failed_notice(self.store, self.source, body, actor)

    def status(self, failure_offset=0, history_offset=0, template_id=None):
        if not self.enabled:
            return {"enabled": False}
        query = {"source": f"eq.{self.source}", "order": "created_at.desc,id.asc", "select": HISTORY_FIELDS}
        if template_id is not None:
            if str(template_id) == self.template:
                query["or"] = f"(zenscrape_template_id.eq.{template_id},zenscrape_template_id.is.null)"
            else:
                query["zenscrape_template_id"] = f"eq.{template_id}"
        history = self.store.request(f"{JOB_PATH}?" + urlencode({
            **query, "limit": HISTORY_PAGE_SIZE + 1, "offset": history_offset,
        }))
        latest = self.store.request(f"{JOB_PATH}?" + urlencode({**query, "limit": 1})) if history_offset else history
        failures_query = urlencode({
            "source": f"eq.{self.source}", "status": "in.(open,retrying)",
            "select": "id,row_number,source_url,failure_reason,status,updated_at",
            "order": "updated_at.desc,id.asc", "limit": FAILURE_PAGE_SIZE + 1, "offset": failure_offset,
        })
        if template_id is not None:
            failure_filters = {
                "select": "id,row_number,source_url,failure_reason,status,updated_at,auction_import_jobs!auction_failed_notices_import_id_fkey!inner(zenscrape_template_id)",
                "auction_import_jobs.zenscrape_template_id": f"eq.{template_id}",
            }
            failures_query = urlencode(dict(parse_qsl(failures_query)) | failure_filters)
        failures = self.store.request(f"{FAILURES_PATH}?{failures_query}")
        source_busy = bool(self.store.request(f"{JOB_PATH}?" + urlencode({
            "source": f"eq.{self.source}", "status": "in.(queued,running)", "select": "id", "limit": 1,
        }))) if template_id is not None else False
        return {"enabled": True, "source_busy": source_busy, "source": self.source, "input_mode": "structured", "can_retry_pdf": False,
                "job": latest[0] if latest else None,
                "failures": failures[:FAILURE_PAGE_SIZE], "has_more_failures": len(failures) > FAILURE_PAGE_SIZE,
                "history": history[:HISTORY_PAGE_SIZE], "has_more_history": len(history) > HISTORY_PAGE_SIZE}

    def enqueue(self, actor, template_id=None):
        body = {
            "source": self.source, "requested_by": actor, "input_mode": "structured",
            "zenscrape_template_id": template_id if template_id is not None else int(self.template),
        }
        job = self.store.request(JOB_PATH, body)[0]
        self.wake.set()
        return job

    def update(self, job, **fields):
        query = urlencode({"id": f"eq.{job['id']}", "lease_until": f"eq.{job['lease_until']}"})
        rows = self.store.request(f"{JOB_PATH}?{query}", fields, method="PATCH")
        if not rows:
            raise RuntimeError("Import lease expired.")

    def renew_lease_if_needed(self, job):
        lease = datetime.fromisoformat(job["lease_until"])
        if (lease - datetime.now(timezone.utc)).total_seconds() > 300:
            return
        renewed = self.store.request("/rest/v1/rpc/renew_auction_import_lease", {
            "job_id": job["id"], "expected_lease": job["lease_until"],
        })
        if not renewed:
            raise RuntimeError("Import lease expired.")
        job["lease_until"] = renewed

    def import_structured_rows(self, rows, job):
        stats = {"found": len(rows), "staged": 0, "needs_attention": 0, "added": 0, "duplicates": 0, "failed": 0,
                 "deferred": max(0, len(rows) - MAX_STRUCTURED_ROWS), "row_limit": MAX_STRUCTURED_ROWS, "errors": []}
        seen = set()
        for index, row in enumerate(rows[:MAX_STRUCTURED_ROWS], 1):
            if job.get("lease_until"):
                self.renew_lease_if_needed(job)
            try:
                external_ref, fields = normalize_structured_candidate(row)
            except ValueError as error:
                stats["failed"] += 1
                record_failure(self.store, job, index, None, str(error))
                if len(stats["errors"]) < 10:
                    stats["errors"].append(f"Row {index}: {error}")
                continue
            if external_ref in seen:
                stats["duplicates"] += 1
                continue
            seen.add(external_ref)
            fields["raw_source"] = raw_candidate_fields(row)
            staged = self.store.request(
                f"{CANDIDATES_PATH}?on_conflict=source,external_ref&select=id",
                {"import_id": job["id"], "source": job.get("source", self.source),
                 "external_ref": external_ref, "fields": fields},
                prefer="resolution=ignore-duplicates,return=representation",
            )
            if not staged:
                query = urlencode({"source": f"eq.{job.get('source', self.source)}", "external_ref": f"eq.{external_ref}",
                                   "import_id": f"eq.{job['id']}", "select": "id"})
                staged = self.store.request(f"{CANDIDATES_PATH}?{query}")
            stats["staged" if staged else "duplicates"] += 1
            if staged and fields.get("location_review") == "needs_attention":
                stats["needs_attention"] += 1
        return stats

    def get_or_start_run(self, job):
        if job["run_id"] is not None:
            return job["run_id"]
        if job.get("launch_requested_at"):
            raise ValueError("The scraper launch was interrupted before its run ID was saved. Check Zenscrape run history before starting again.")
        self.update(job, launch_requested_at=datetime.now(timezone.utc).isoformat())
        template_id = job.get("zenscrape_template_id")
        run_id = self.start_run(template_id) if template_id is not None else self.start_run()
        self.update(job, run_id=run_id)
        return run_id

    def process_job(self, job):
        if job.get("input_mode") != "structured" or job.get("retry_notice_id"):
            raise ValueError("This worker accepts Zenscrape structured imports.")
        rows, notice_batch = self.wait_for_rows(self.get_or_start_run(job))
        result = self.import_structured_rows(rows, job)
        if isinstance(notice_batch, dict):
            fields = ("total", "checked", "remaining", "attempted", "failed")
            if all(type(notice_batch.get(key)) is int and notice_batch[key] >= 0 for key in fields):
                result["notice_batch"] = {key: notice_batch[key] for key in fields}
        self.update(job, status="completed", result=result)

    def queue_daily_import(self, now):
        if self.daily_hour is None or now.hour < self.daily_hour:
            return
        actor = f"system:daily-import:{now.date().isoformat()}"
        midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
        query = urlencode({"source": f"eq.{self.source}", "created_at": f"gte.{midnight.isoformat()}",
                           "retry_notice_id": "is.null", "select": "id", "limit": 1})
        if self.store.request(f"{JOB_PATH}?{query}"):
            return
        try:
            self.enqueue(actor)
        except HTTPError as error:
            if error.code != 409:
                raise

    def worker(self):
        while True:
            try:
                if self.daily_hour is not None and time.monotonic() >= self.next_schedule_check:
                    self.next_schedule_check = time.monotonic() + 60
                    self.queue_daily_import(datetime.now(INDIA_TIME))
                jobs = self.store.request("/rest/v1/rpc/claim_auction_import", {"source_name": self.source})
                if jobs:
                    job = jobs[0]
                    try:
                        self.process_job(job)
                    except Exception as error:
                        logger.warning("Auction import %s failed (%s)", job["id"], type(error).__name__)
                        message = str(error) if isinstance(error, (ValueError, TimeoutError)) else "Import failed. Check the service logs."
                        result = {"errors": [message]}
                        self.update(job, status="failed", result=result)
                    continue
            except (OSError, ValueError, RuntimeError) as error:
                logger.warning("Could not process the auction import queue (%s)", type(error).__name__)
            self.wake.wait(15)
            self.wake.clear()
