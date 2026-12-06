"""Restrict staff template choices to the configured auction sources."""

from urllib.parse import urlsplit


def template_catalog(client):
    if not client.enabled:
        return []
    templates = client.api_request("/api/templates")
    if not isinstance(templates, list):
        raise ValueError("Invalid template catalog from Zenscrape.")
    default = next((item for item in templates if isinstance(item, dict)
                    and str(item.get("id")) == client.template), {})
    source_host = urlsplit(default.get("url") or "").hostname
    if not source_host:
        return []
    notice_hosts = {
        "bank.sbi", "sbi.bank.in", "canarabank.com", "www.canarabank.bank.in",
        "www.iob.in", "www.iob.bank.in", "www.bankeauctions.com", "baanknet.com",
    }

    def supported(item):
        url = urlsplit(item.get("url") or "")
        if url.hostname == source_host:
            return True
        detail = item.get("detail")
        return (url.scheme == "https" and url.hostname in notice_hosts
                and isinstance(detail, dict) and detail.get("strategy") == "bank_notice")

    return [{"id": item["id"], "name": item["name"]} for item in templates
            if isinstance(item, dict) and type(item.get("id")) is int
            and isinstance(item.get("name"), str)
            and supported(item)]
