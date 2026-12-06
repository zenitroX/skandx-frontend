"""Record import row failures and dismiss reviewed failures."""

from uuid import UUID

FAILURES_PATH = "/rest/v1/auction_failed_notices"


def record_failure(store, job, index, url, reason):
    store.request(
        f"{FAILURES_PATH}?on_conflict=import_id,row_number",
        {"import_id": job["id"], "source": job["source"], "row_number": index,
         "source_url": url[:2000] if url else None, "failure_reason": reason[:1000]},
        prefer="resolution=ignore-duplicates,return=representation",
    )


def dismiss_failed_notice(store, source, body, actor):
    raw_id = body.get("id")
    if not isinstance(raw_id, str):
        raise ValueError("Choose a valid failed notice.")
    notice_id = str(UUID(raw_id))
    reason = body.get("reason")
    if not isinstance(reason, str) or not 0 < len(reason.strip()) <= 1000:
        raise ValueError("Enter a dismissal reason up to 1,000 characters.")
    return store.request("/rest/v1/rpc/handle_failed_auction_notice", {
        "notice_id": notice_id, "source_name": source, "operation": "dismiss",
        "actor": actor, "reason": reason.strip(), "retry_url": None,
    })
