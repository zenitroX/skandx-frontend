"""
SKANDX Backend API Server
High-Performance, Multi-Threaded REST API & Supabase Proxy.

Features:
- Decoupled REST API service for public customer browsing and admin verification
- GET /api/auctions : Public endpoint (returns only PUBLISHED / verified properties)
- GET /api/admin/properties : Protected admin verification queue
- POST /api/admin/properties/verify : Approves, updates, & persists property status
- POST /api/contact : Thread-safe public lead capture from "Contact" button (Rate limited)
- GET /api/admin/leads : Protected admin feed of customer inquiries with pagination
- GET /api/admin/pdf-proxy : Protected streaming proxy for remote tender notice PDFs
- POST /api/scrape/trigger : Concurrency-controlled scraper job runner
- Full CORS support with OPTIONS preflight handling
"""

import http.server
import http.client
import json
import os
import sys
import threading
import time
import uuid
import urllib.request
import urllib.parse
import urllib.error
import subprocess
import hmac
import hashlib
import socket
import ipaddress
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv

try:
    from hybrid_crypto import HYBRID_ALG, decrypt_hybrid_envelope, get_public_key_pem
except ImportError:
    from backend.hybrid_crypto import HYBRID_ALG, decrypt_hybrid_envelope, get_public_key_pem

if __package__:
    from .staff_workflow import (
        CHECKLIST_STAGES, MANAGED_ROLES, ROLE_STAGES, StaffWorkflow,
        current_verification_dimensions, validate_property_correction,
    )
    from .zenscrape_import import ZenscrapeImport
else:
    from staff_workflow import (
        CHECKLIST_STAGES, MANAGED_ROLES, ROLE_STAGES, StaffWorkflow,
        current_verification_dimensions, validate_property_correction,
    )
    from zenscrape_import import ZenscrapeImport

BASE_DIR = Path(__file__).resolve().parent
# Load .env from backend folder or project root
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

PORT = int(os.getenv("PORT", "8000"))
DATA_DIR = BASE_DIR / "data"
ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY", "")
ADMIN_SECRET = os.getenv("ADMIN_JWT_SECRET", "")
ADMIN_TOKEN_TTL_SECONDS = 28800  # 8 hours
staff_workflow = StaffWorkflow(SUPABASE_URL, SUPABASE_KEY)
auction_import = ZenscrapeImport(staff_workflow)

PUBLIC_AUCTION_COLUMNS = (
    "id",
    "property_title",
    "bank_name",
    "branch_name",
    "asset_category",
    "possession_type",
    "survey_numbers",
    "patta_or_door_no",
    "village_or_locality",
    "taluk",
    "district",
    "state",
    "pincode",
    "area_description",
    "area_sqft",
    "boundaries",
    "reserve_price_inr",
    "previous_reserve_price_inr",
    "price_drop_percentage",
    "emd_amount_inr",
    "bid_increment_inr",
    "emd_last_date",
    "inspection_date_info",
    "auction_date",
    "source_portal",
    "source_pdf_url",
    "bidding_portal_url",
    "review_status",
    "publication_status",
    "verification_dimensions",
    "risk_disclosures",
    "slug",
    "last_source_confirmed_at",
    "created_at",
)

RAW_AUCTION_COLUMNS = PUBLIC_AUCTION_COLUMNS + (
    "raw_extracted_json",
    "review_notes",
    "authorized_officer_name",
    "contact_phone",
)

ADMIN_EDITABLE_PROPERTY_FIELDS = {
    "title": "property_title",
    "property_title": "property_title",
    "bank": "bank_name",
    "bank_name": "bank_name",
    "branch": "branch_name",
    "branch_name": "branch_name",
    "category": "asset_category",
    "asset_category": "asset_category",
    "possession": "possession_type",
    "possession_type": "possession_type",
    "survey_numbers": "survey_numbers",
    "patta_or_door_no": "patta_or_door_no",
    "locality": "village_or_locality",
    "village_or_locality": "village_or_locality",
    "taluk": "taluk",
    "district": "district",
    "state": "state",
    "pincode": "pincode",
    "area_description": "area_description",
    "area": "area_sqft",
    "areaSqft": "area_sqft",
    "area_sqft": "area_sqft",
    "boundaries": "boundaries",
    "reserve": "reserve_price_inr",
    "reserve_price": "reserve_price_inr",
    "reserve_price_inr": "reserve_price_inr",
    "previous_reserve_price_inr": "previous_reserve_price_inr",
    "price_drop_percentage": "price_drop_percentage",
    "emd": "emd_amount_inr",
    "emd_amount_inr": "emd_amount_inr",
    "bidIncrement": "bid_increment_inr",
    "bid_increment_inr": "bid_increment_inr",
    "emdLastDate": "emd_last_date",
    "emd_last_date": "emd_last_date",
    "inspection_date_info": "inspection_date_info",
    "auctionDate": "auction_date",
    "auction_date": "auction_date",
    "source_portal": "source_portal",
    "sourcePdfUrl": "source_pdf_url",
    "source_pdf_url": "source_pdf_url",
    "biddingPortalUrl": "bidding_portal_url",
    "bidding_portal_url": "bidding_portal_url",
    "reviewNotes": "review_notes",
    "review_notes": "review_notes",
    "publicationStatus": "publication_status",
    "publication_status": "publication_status",
    "verificationDimensions": "verification_dimensions",
    "verification_dimensions": "verification_dimensions",
    "riskDisclosures": "risk_disclosures",
    "risk_disclosures": "risk_disclosures",
    "video_url": "video_url",
    "videoUrl": "video_url",
    "video": "video_url",
    "images": "images",
    "furnishing": "furnishing",
    "projectName": "project_name",
    "project_name": "project_name",
    "builtUpArea": "built_up_area",
    "built_up_area": "built_up_area",
    "officer": "authorized_officer_name",
    "authorized_officer_name": "authorized_officer_name",
    "contact": "contact_phone",
    "contact_phone": "contact_phone",
    "address": "village_or_locality",
    "desc": "desc",
    "docs": "docs",
}

PUBLIC_VERIFICATION_KEYS = ("status", "reviewed_at", "review_period")

VALID_LEAD_STATUSES = {
    "REQUEST_RECEIVED",
    "CONTACTED",
    "IN_PROGRESS",
    "CLOSED",
}

VALID_PROPERTY_STATUSES = {
    "PUBLISHED",
    "PENDING_ADMIN_APPROVAL",
    "PENDING_REVIEW",
    "HIDDEN",
    "ARCHIVED",
    "REJECTED",
}

INQUIRY_TYPE_MAP = {
    "General Auction Guidance": "GENERAL_GUIDANCE",
    "GENERAL_GUIDANCE": "GENERAL_GUIDANCE",
    "Site Inspection": "PHYSICAL_INSPECTION",
    "Physical Property Inspection": "PHYSICAL_INSPECTION",
    "PHYSICAL_INSPECTION": "PHYSICAL_INSPECTION",
    "Document Review": "DOCUMENT_REVIEW",
    "Legal Title Search Report": "DOCUMENT_REVIEW",
    "Download Notice": "GENERAL_GUIDANCE",
    "DOCUMENT_REVIEW": "DOCUMENT_REVIEW",
    "Legal Coordination": "LEGAL_COORDINATION",
    "LEGAL_COORDINATION": "LEGAL_COORDINATION",
    "Auction Guidance": "AUCTION_GUIDANCE",
    "AUCTION_GUIDANCE": "AUCTION_GUIDANCE",
    "Complete Buyer Assistance": "COMPLETE_ASSISTANCE",
    "COMPLETE_ASSISTANCE": "COMPLETE_ASSISTANCE",
}
AGREEMENT_REQUIRED_TYPES = {
    "PHYSICAL_INSPECTION",
    "DOCUMENT_REVIEW",
    "LEGAL_COORDINATION",
    "AUCTION_GUIDANCE",
    "COMPLETE_ASSISTANCE",
}
AGREEMENT_VERSION = "v1.0-proposed"
AGREEMENT_CALCULATION_BASIS = "5% of final successful auction hammer price (proposed; subject to formal written mandate)"
AGREEMENT_COMMISSION_RATE = 5.00

_in_memory_leads = deque(maxlen=500)
_in_memory_agreements = deque(maxlen=500)

def _get_admin_secret() -> str:
    """Return configured ADMIN_JWT_SECRET or fail closed."""
    secret = ADMIN_SECRET or os.getenv("ADMIN_JWT_SECRET", "")
    if not secret:
        raise RuntimeError("ADMIN_JWT_SECRET is not configured.")
    return secret

def serialize_public_auction(row: dict) -> dict:
    """Return only approved public auction fields, stripping borrower/officer PII and internal verification notes."""
    out = {col: row[col] for col in PUBLIC_AUCTION_COLUMNS if col in row}
    dims = out.get("verification_dimensions")
    if isinstance(dims, dict):
        out["verification_dimensions"] = {
            k: {pk: v[pk] for pk in PUBLIC_VERIFICATION_KEYS if pk in v}
            for k, v in dims.items()
            if isinstance(v, dict)
        }
    raw = row.get("raw_extracted_json")
    if isinstance(raw, dict):
        safe_keys = ("images", "video_url", "video", "beds", "baths", "furnishing", "project_name", "built_up_area", "desc", "badge", "ui_type")
        out["metadata"] = {k: raw[k] for k in safe_keys if k in raw}
        if "images" in raw and raw["images"]:
            out["images"] = raw["images"]
        if "video_url" in raw and raw["video_url"]:
            out["video_url"] = raw["video_url"]
        for k in ("beds", "baths", "furnishing", "project_name", "built_up_area", "desc", "video_url", "video"):
            if k in raw:
                out[k] = raw[k]
    return out

def _is_published_auction(row: dict) -> bool:
    status = row.get("publication_status") or row.get("review_status") or row.get("status") or ""
    return status == "PUBLISHED"

def _filter_and_paginate_auctions(data: list, query_params: dict):
    """Apply Phase 1 discovery filters, sorting, and pagination."""
    from datetime import datetime, timezone
    now_ts = time.time()
    include_expired = query_params.get("include_expired", ["false"])[0].lower() in ("true", "1")
    ids_raw = query_params.get("ids", [""])[0].strip()
    ids_filter = {i.strip() for i in ids_raw.split(",") if i.strip()} if ids_raw else None

    q = query_params.get("q", [""])[0].strip().lower()
    district = query_params.get("district", [""])[0].strip().lower()
    prop_type = query_params.get("type", [""])[0].strip().lower()
    bank = query_params.get("bank", [""])[0].strip().lower()
    possession = query_params.get("possession", [""])[0].strip().lower()
    min_price = query_params.get("min_price", [""])[0].strip()
    max_price = query_params.get("max_price", [""])[0].strip()
    deadline = query_params.get("deadline", [""])[0].strip().lower()
    sort_by = query_params.get("sort", ["deadline_asc"])[0].strip().lower()

    def parse_ts(val):
        if not val:
            return None
        try:
            return datetime.fromisoformat(str(val).replace("Z", "+00:00")).timestamp()
        except Exception:
            return None

    filtered = []
    for row in data:
        if not _is_published_auction(row):
            continue
        if ids_filter is not None and str(row.get("id")) not in ids_filter:
            continue
        auc_ts = parse_ts(row.get("auction_date"))
        if not include_expired and auc_ts is not None and auc_ts < now_ts and ids_filter is None:
            continue
        if q:
            hay = " ".join(str(row.get(k) or "") for k in ("property_title", "district", "village_or_locality", "bank_name", "patta_or_door_no")).lower()
            if q not in hay:
                continue
        if district and district != "all" and district not in str(row.get("district") or "").lower():
            continue
        if prop_type and prop_type != "all" and prop_type not in str(row.get("asset_category") or "").lower():
            continue
        if bank and bank != "all" and bank not in str(row.get("bank_name") or "").lower():
            continue
        if possession and possession != "all" and possession not in str(row.get("possession_type") or "").lower():
            continue
        price = float(row.get("reserve_price_inr") or 0)
        if min_price:
            try:
                if price < float(min_price):
                    continue
            except ValueError:
                pass
        if max_price:
            try:
                if price > float(max_price):
                    continue
            except ValueError:
                pass
        if deadline in ("7d", "14d", "30d") and auc_ts is not None:
            days = int(deadline[:-1])
            if auc_ts > now_ts + days * 86400:
                continue
        filtered.append(serialize_public_auction(row))

    if sort_by == "price_asc":
        filtered.sort(key=lambda r: float(r.get("reserve_price_inr") or 0))
    elif sort_by == "price_desc":
        filtered.sort(key=lambda r: float(r.get("reserve_price_inr") or 0), reverse=True)
    elif sort_by == "newest":
        filtered.sort(key=lambda r: str(r.get("created_at") or ""), reverse=True)
    else:
        filtered.sort(key=lambda r: str(r.get("auction_date") or "9999"))

    try:
        page = max(1, int(query_params.get("page", ["1"])[0]))
    except ValueError:
        page = 1
    try:
        limit = min(50, max(1, int(query_params.get("limit", ["20"])[0])))
    except ValueError:
        limit = 20

    total = len(filtered)
    total_pages = max(1, (total + limit - 1) // limit)
    start = (page - 1) * limit
    return filtered[start:start + limit], {
        "page": page,
        "limit": limit,
        "total": total,
        "total_pages": total_pages,
    }

# In-memory auction & stats caches
_cache = {
    "data": None,
    "timestamp": 0
}
_cache_lock = threading.Lock()
_auctions_refresh_lock = threading.Lock()
_stats_cache = {
    "data": None,
    "timestamp": 0.0,
}
_stats_cache_lock = threading.Lock()
_schedule_lock = threading.Lock()


def _invalidate_auctions_cache():
    """Clear in-memory auction and stats caches after admin mutations."""
    with _cache_lock:
        _cache["data"] = None
    with _stats_cache_lock:
        _stats_cache["data"] = None

class CircuitBreaker:
    """
    In-memory thread-safe circuit breaker pattern for external network calls (Supabase).

    States:
    - CLOSED: Normal operation. Requests to Supabase proceed. Success resets error counters.
    - OPEN: Tripped after failure_threshold (e.g. 3 consecutive timeouts/network errors).
      In this state, external requests to Supabase are IMMEDIATELY bypassed (0ms delay)
      and fall back to local snapshot/cache.
    - HALF_OPEN: After recovery_timeout (e.g. 30 seconds), allows one canary request to test
      if Supabase has recovered. If successful, transitions to CLOSED; if failed, resets the OPEN timer.
    """
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"

    def __init__(self, failure_threshold: int = 3, recovery_timeout: float = 30.0):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self._state = self.CLOSED
        self._failure_count = 0
        self._last_failure_time = 0.0
        self._half_open_in_flight = False
        self._lock = threading.Lock()

    @property
    def state(self) -> str:
        with self._lock:
            if self._state == self.OPEN:
                if time.time() - self._last_failure_time >= self.recovery_timeout:
                    self._state = self.HALF_OPEN
            return self._state

    def allow_request(self) -> bool:
        """
        Determines whether a remote request should be attempted.
        - In CLOSED: returns True.
        - In OPEN: transitions to HALF_OPEN if recovery_timeout elapsed, allowing one canary.
          Otherwise returns False (bypass external call).
        - In HALF_OPEN: returns True for a single canary request, False for concurrent requests.
        """
        with self._lock:
            now = time.time()
            if self._state == self.OPEN:
                if now - self._last_failure_time >= self.recovery_timeout:
                    self._state = self.HALF_OPEN
                    self._half_open_in_flight = True
                    return True
                return False
            elif self._state == self.HALF_OPEN:
                if not self._half_open_in_flight:
                    self._half_open_in_flight = True
                    return True
                return False
            else:  # CLOSED
                return True

    def record_success(self):
        """Record successful external call: resets failure counter and closes circuit."""
        with self._lock:
            self._failure_count = 0
            self._state = self.CLOSED
            self._half_open_in_flight = False

    def record_failure(self):
        """Record failed external call: increments failure counter and trips or resets OPEN timer."""
        with self._lock:
            self._failure_count += 1
            self._last_failure_time = time.time()
            self._half_open_in_flight = False
            if self._state == self.HALF_OPEN:
                self._state = self.OPEN
            elif self._failure_count >= self.failure_threshold:
                self._state = self.OPEN

    def trip(self):
        """Manually trip circuit to OPEN state."""
        with self._lock:
            self._state = self.OPEN
            self._last_failure_time = time.time()
            self._half_open_in_flight = False

    def reset(self):
        """Manually reset circuit to CLOSED state with cleared counters."""
        with self._lock:
            self._state = self.CLOSED
            self._failure_count = 0
            self._last_failure_time = 0.0
            self._half_open_in_flight = False

# Global circuit breaker instance
circuit_breaker = CircuitBreaker(failure_threshold=3, recovery_timeout=30.0)

# Thread synchronization locks
_leads_lock = threading.Lock()
_auctions_lock = threading.Lock()
_crawler_lock = threading.Lock()
_crawler_running = False
_crawler_logs = deque(maxlen=100)
_rate_limit_lock = threading.Lock()
_contact_rate_limits = {}  # ip -> list of timestamps
_login_rate_limits = {}  # ip -> list of timestamps

def _check_rate_limit(buckets: dict, client_ip: str, limit: int, window_seconds: int, prune_seconds: int) -> bool:
    """Thread-safe sliding window rate limiter with stale-bucket pruning."""
    now = time.time()
    cutoff = now - window_seconds
    prune_cutoff = now - prune_seconds

    with _rate_limit_lock:
        timestamps = [ts for ts in buckets.get(client_ip, []) if ts > prune_cutoff]
        if sum(1 for ts in timestamps if ts > cutoff) >= limit:
            buckets[client_ip] = timestamps
            return False

        timestamps.append(now)
        buckets[client_ip] = timestamps

        if len(buckets) > 200:
            stale_keys = [k for k, v in buckets.items() if not v or v[-1] <= prune_cutoff]
            for k in stale_keys:
                del buckets[k]

        return True

def check_login_rate_limit(client_ip: str, limit: int = 5, window_seconds: int = 60, prune_seconds: int = 120) -> bool:
    """Thread-safe sliding window rate limiter for POST /api/admin/login."""
    return _check_rate_limit(_login_rate_limits, client_ip, limit, window_seconds, prune_seconds)

def check_contact_rate_limit(client_ip: str, limit: int = 15, window_seconds: int = 60, prune_seconds: int = 120) -> bool:
    """Thread-safe sliding window rate limiter for POST /api/v1/leads."""
    return _check_rate_limit(_contact_rate_limits, client_ip, limit, window_seconds, prune_seconds)

def generate_admin_token() -> str:
    """Generate cryptographically signed, timestamped admin session token (valid 8h)."""
    secret = _get_admin_secret()
    ts = str(int(time.time()))
    sig = hmac.new(secret.encode("utf-8"), ts.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return f"skandx-adm-{ts}-{sig}"

def _resolve_safe_ip(url_str: str):
    """Resolve URL once and validate IP is not private, loopback, or cloud-metadata. Returns IP or None."""
    try:
        parsed = urllib.parse.urlparse(url_str)
        if parsed.scheme.lower() not in ("http", "https"):
            return None
        hostname = parsed.hostname
        if not hostname:
            return None

        if hostname.lower() in ("169.254.169.254", "metadata.google.internal", "instance-data"):
            return None

        addr_info = socket.getaddrinfo(hostname, None)
        is_testing = bool(os.getenv("PYTEST_CURRENT_TEST") or os.getenv("ALLOW_LOCAL_PROXY", "").lower() in ("true", "1"))
        first_ip = None

        for item in addr_info:
            ip_str = item[4][0]
            ip = ipaddress.ip_address(ip_str)
            if ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return None
            if ip.is_private and not is_testing:
                return None
            if ip.is_loopback and not is_testing:
                return None
            if first_ip is None:
                first_ip = ip_str
        return first_ip
    except Exception:
        return None

def is_safe_url(url_str: str) -> bool:
    """SSRF protection: verify URL scheme and ensure IP is not private, loopback, or cloud-metadata."""
    return _resolve_safe_ip(url_str) is not None

class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Enforce SSRF safe URL inspection on HTTP redirects and pin resolved IP."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        pinned_ip = _resolve_safe_ip(newurl)
        if not pinned_ip:
            raise urllib.error.HTTPError(newurl, 400, "Redirect to forbidden network address blocked.", headers, fp)
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is not None:
            new_req._pinned_ip = pinned_ip
        return new_req

def _make_pinned_opener(initial_ip: str):
    """Build a urllib opener that connects to the validated IP (preventing DNS rebinding)."""
    class PinnedHTTPConnection(http.client.HTTPConnection):
        def connect(self):
            ip = getattr(self, "_pinned_ip", initial_ip)
            self.sock = socket.create_connection((ip, self.port), self.timeout, self.source_address)

    class PinnedHTTPSConnection(http.client.HTTPSConnection):
        def connect(self):
            ip = getattr(self, "_pinned_ip", initial_ip)
            raw_sock = socket.create_connection((ip, self.port), self.timeout, self.source_address)
            self.sock = self._context.wrap_socket(raw_sock, server_hostname=self.host)

    class PinnedHTTPHandler(urllib.request.HTTPHandler):
        def http_open(self, req):
            def conn_factory(host, **kwargs):
                c = PinnedHTTPConnection(host, **kwargs)
                c._pinned_ip = getattr(req, "_pinned_ip", initial_ip)
                return c
            return self.do_open(conn_factory, req)

    class PinnedHTTPSHandler(urllib.request.HTTPSHandler):
        def https_open(self, req):
            def conn_factory(host, **kwargs):
                c = PinnedHTTPSConnection(host, context=self._context, **kwargs)
                c._pinned_ip = getattr(req, "_pinned_ip", initial_ip)
                return c
            return self.do_open(conn_factory, req)

    return urllib.request.build_opener(PinnedHTTPHandler(), PinnedHTTPSHandler(), SafeRedirectHandler())

def verify_admin_token(token: str) -> bool:
    """Validate HMAC signature and expiration window for admin token."""
    if not token or not token.startswith("skandx-adm-"):
        return False
    parts = token.split("-")
    if len(parts) != 4:  # ["skandx", "adm", ts, sig]
        return False
    ts_str, sig = parts[2], parts[3]
    try:
        secret = _get_admin_secret()
        ts = int(ts_str)
        # Token valid for 8 hours (28,800s), reject future tokens with >60s clock skew
        if time.time() - ts > ADMIN_TOKEN_TTL_SECONDS or time.time() < ts - 60:
            return False
        expected = hmac.new(secret.encode("utf-8"), ts_str.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
        return hmac.compare_digest(sig, expected)
    except Exception:
        return False

def load_leads(limit=None, offset=0, user_id=None):
    """Thread-safe lead retrieval from Supabase (with in-memory fallback when offline/unconfigured)."""
    # 1. Authoritative fetch from Supabase outside _leads_lock
    if SUPABASE_URL and SUPABASE_KEY and circuit_breaker.allow_request():
        try:
            url = f"{SUPABASE_URL}/rest/v1/customer_leads?select=*&order=created_at.desc"
            if user_id:
                url += f"&user_id=eq.{urllib.parse.quote(str(user_id), safe='')}"
            if limit is not None and limit > 0:
                url += f"&limit={int(limit)}"
            if offset > 0:
                url += f"&offset={int(offset)}"
            req = urllib.request.Request(
                url,
                headers={
                    "apikey": SUPABASE_KEY,
                    "Authorization": f"Bearer {SUPABASE_KEY}",
                    "Accept": "application/json",
                    "Prefer": "count=exact",
                }
            )
            with urllib.request.urlopen(req, timeout=3) as response:
                sb_leads = json.loads(response.read().decode("utf-8"))
                resp_headers = getattr(response, "headers", None)
                content_range = resp_headers.get("Content-Range", "") if resp_headers else ""
                circuit_breaker.record_success()
                if isinstance(sb_leads, list):
                    leads = [
                        {
                            "id": item.get("id"),
                            "customerName": item.get("customer_name"),
                            "phone": item.get("phone"),
                            "email": item.get("email"),
                            "propertyId": item.get("property_id"),
                            "propertyTitle": item.get("property_title"),
                            "inquiryType": item.get("inquiry_type"),
                            "message": item.get("notes"),
                            "createdAt": item.get("created_at"),
                            "status": item.get("status", "REQUEST_RECEIVED"),
                            "userId": item.get("user_id"),
                            "leadCode": item.get("lead_code"),
                        }
                        for item in sb_leads
                    ]
                    total = len(leads)
                    if "/" in content_range:
                        tail = content_range.rsplit("/", 1)[-1].strip()
                        if tail.isdigit():
                            total = int(tail)
                    return leads, total
        except Exception:
            circuit_breaker.record_failure()

    # 2. In-memory fallback only when Supabase is unconfigured or offline
    with _leads_lock:
        leads = list(reversed(_in_memory_leads)) if _in_memory_leads else []

    if user_id:
        leads = [l for l in leads if l.get("userId") == user_id]
    total = len(leads)
    if offset > 0:
        leads = leads[offset:]
    if limit is not None and limit > 0:
        leads = leads[:limit]
    return leads, total

def verify_customer_jwt(auth_header: str):
    """Verify Supabase customer JWT against {SUPABASE_URL}/auth/v1/user and return user_id or None."""
    if not auth_header or not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    if not token or not SUPABASE_URL:
        return None
    try:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {token}",
            },
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            user_obj = json.loads(resp.read().decode("utf-8"))
            return user_obj.get("id")
    except Exception:
        return None

def create_lead_and_agreement(user_id: str, body: dict, client_ip: str, user_agent: str):
    """Create lead (and service agreement when required) atomically, enforcing active-lead dedup."""
    prop_id = str(body.get("propertyId") or "").strip()
    if not prop_id:
        return {"error": "Validation failed", "message": "A valid propertyId is required."}, 400
    raw_type = str(body.get("inquiryType") or "General Auction Guidance").strip()
    canonical_type = INQUIRY_TYPE_MAP.get(raw_type)
    if not canonical_type:
        return {"error": "Validation failed", "message": "Unsupported inquiryType."}, 400

    require_agreement = canonical_type in AGREEMENT_REQUIRED_TYPES
    accepted_name = str(body.get("acceptedName") or body.get("customerName") or "").strip()
    if require_agreement and (not body.get("agreementAccepted") or not accepted_name):
        return {
            "error": "Agreement required",
            "message": "Explicit acceptance of the proposed 5% service agreement is required for substantive assistance.",
        }, 400

    with _leads_lock:
        for existing in _in_memory_leads:
            if (
                existing.get("userId") == user_id
                and str(existing.get("propertyId")) == prop_id
                and existing.get("status") != "CLOSED"
            ):
                return {"error": "Duplicate lead", "message": "An active request already exists for this property."}, 409

    if SUPABASE_URL and SUPABASE_KEY and circuit_breaker.allow_request():
        try:
            rpc_payload = {
                "p_user_id": user_id,
                "p_property_id": prop_id,
                "p_property_title": body.get("propertyTitle", "Property Auction"),
                "p_customer_name": body.get("customerName", "SKANDX Buyer"),
                "p_phone": body.get("phone", ""),
                "p_email": body.get("email", ""),
                "p_preferred_contact": body.get("preferredContact", "PHONE"),
                "p_inquiry_type": canonical_type,
                "p_notes": body.get("message", ""),
                "p_require_agreement": require_agreement,
                "p_commission_rate": AGREEMENT_COMMISSION_RATE,
                "p_calculation_basis": AGREEMENT_CALCULATION_BASIS,
                "p_agreement_version": AGREEMENT_VERSION,
                "p_accepted_name": accepted_name,
                "p_ip": client_ip,
                "p_ua": user_agent[:250],
            }
            req = urllib.request.Request(
                f"{SUPABASE_URL}/rest/v1/rpc/create_lead_with_agreement",
                data=json.dumps(rpc_payload).encode("utf-8"),
                headers={
                    "apikey": SUPABASE_KEY,
                    "Authorization": f"Bearer {SUPABASE_KEY}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                rpc_res = json.loads(resp.read().decode("utf-8"))
            circuit_breaker.record_success()
            return {
                "status": "success",
                "leadId": rpc_res.get("lead_id"),
                "leadCode": rpc_res.get("lead_code"),
                "agreementId": rpc_res.get("agreement_id"),
                "leadStatus": "REQUEST_RECEIVED",
            }, 201
        except urllib.error.HTTPError as he:
            err_text = he.read().decode("utf-8", errors="ignore")
            if he.code == 409 or "23505" in err_text:
                return {"error": "Duplicate lead", "message": "An active request already exists for this property."}, 409
            if 400 <= he.code < 500:
                return {"error": "Validation failed", "message": "Invalid lead or property reference."}, 422 if he.code == 422 else 400
            circuit_breaker.record_failure()
        except Exception:
            circuit_breaker.record_failure()

    with _leads_lock:
        for existing in _in_memory_leads:
            if (
                existing.get("userId") == user_id
                and str(existing.get("propertyId")) == prop_id
                and existing.get("status") != "CLOSED"
            ):
                return {"error": "Duplicate lead", "message": "An active request already exists for this property."}, 409
        lead_id = f"lead-{uuid.uuid4().hex[:12]}"
        lead_code = f"SK-{int(time.time()) % 1000000:06d}"
        record = {
            "id": lead_id,
            "leadCode": lead_code,
            "userId": user_id,
            "customerName": body.get("customerName", "SKANDX Buyer"),
            "phone": body.get("phone", ""),
            "email": body.get("email", ""),
            "propertyId": prop_id,
            "propertyTitle": body.get("propertyTitle", "Property Auction"),
            "inquiryType": canonical_type,
            "message": body.get("message", ""),
            "status": "REQUEST_RECEIVED",
            "createdAt": int(time.time()),
        }
        _in_memory_leads.append(record)
        agreement_id = None
        if require_agreement:
            agreement_id = f"agr-{uuid.uuid4().hex[:12]}"
            _in_memory_agreements.append({
                "id": agreement_id,
                "userId": user_id,
                "propertyId": prop_id,
                "leadId": lead_id,
                "commissionRatePct": AGREEMENT_COMMISSION_RATE,
                "agreementVersion": AGREEMENT_VERSION,
                "acceptedName": accepted_name,
            })
        return {
            "status": "success",
            "leadId": lead_id,
            "leadCode": lead_code,
            "agreementId": agreement_id,
            "leadStatus": "REQUEST_RECEIVED",
        }, 201

def persist_lead_update(lead_id, new_status, notes=None, assigned_advisor_id=None):
    """Persist admin lead status, advisor assignment, and optional notes."""
    if SUPABASE_URL and SUPABASE_KEY and lead_id:
        if not circuit_breaker.allow_request():
            return False, 503
        try:
            encoded_id = urllib.parse.quote(str(lead_id), safe="")
            url = f"{SUPABASE_URL}/rest/v1/customer_leads?id=eq.{encoded_id}"
            headers = {
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=minimal"
            }
            body = {"status": new_status}
            if notes is not None:
                body["notes"] = notes
            if assigned_advisor_id is not None:
                body["assigned_advisor_id"] = assigned_advisor_id
            req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="PATCH")
            with urllib.request.urlopen(req, timeout=3):
                pass
            circuit_breaker.record_success()
        except urllib.error.HTTPError as he:
            if 400 <= he.code < 500:
                return False, he.code
            circuit_breaker.record_failure()
            print(f"[Supabase Lead PATCH Notice]: {he}")
            return False, 502
        except Exception as e:
            circuit_breaker.record_failure()
            print(f"[Supabase Lead PATCH Notice]: {e}")
            return False, 502

    with _leads_lock:
        for item in _in_memory_leads:
            if str(item.get("id")) == str(lead_id):
                item["status"] = new_status
                if notes is not None:
                    item["message"] = notes
                if assigned_advisor_id is not None:
                    item["assignedAdvisorId"] = assigned_advisor_id
    return True, None

def _write_local_auctions(local_file: Path, items: list):
    """Atomically write auctions snapshot to local_file (caller must hold _auctions_lock)."""
    tmp_prop = local_file.with_suffix(".tmp")
    tmp_prop.write_text(json.dumps(items, indent=2), encoding="utf-8")
    os.replace(tmp_prop, local_file)

def persist_property_update(prop_id, new_status, updated_fields=None):
    """Persist verified status and edited details to Supabase (if configured) and local storage."""
    if not isinstance(new_status, str) or new_status not in VALID_PROPERTY_STATUSES:
        return False, 400
    updated_fields = updated_fields or {}

    # 1. Update Supabase table first if credentials configured
    if SUPABASE_URL and SUPABASE_KEY and prop_id:
        if not circuit_breaker.allow_request():
            return False, 503
        try:
            headers = {
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=representation"
            }
            body = {"review_status": new_status, "publication_status": new_status}
            raw_only_cols = ("images", "video_url", "furnishing", "project_name", "built_up_area", "desc", "docs")
            for k, v in updated_fields.items():
                db_col = ADMIN_EDITABLE_PROPERTY_FIELDS.get(k)
                if db_col and v is not None and db_col not in raw_only_cols:
                    body[db_col] = v
            encoded_id = urllib.parse.quote(str(prop_id), safe="")

            # Merge media and extended specs into raw_extracted_json
            media_keys = ("images", "video_url", "video", "videoUrl", "furnishing", "project_name", "projectName", "built_up_area", "builtUpArea", "beds", "baths", "desc", "docs")
            if any(k in updated_fields for k in media_keys):
                existing_raw = {}
                fetch_url = f"{SUPABASE_URL}/rest/v1/auction_properties?id=eq.{encoded_id}&select=raw_extracted_json"
                fetch_req = urllib.request.Request(fetch_url, headers=headers)
                with urllib.request.urlopen(fetch_req, timeout=4) as f_resp:
                    raw_data = json.loads(f_resp.read().decode())
                    if raw_data and isinstance(raw_data, list):
                        existing_raw = raw_data[0].get("raw_extracted_json") or {}

                if "images" in updated_fields and isinstance(updated_fields["images"], list):
                    existing_raw["images"] = updated_fields["images"]
                v_url = updated_fields.get("video_url") or updated_fields.get("videoUrl") or updated_fields.get("video")
                if v_url is not None:
                    existing_raw["video_url"] = v_url
                if "furnishing" in updated_fields:
                    existing_raw["furnishing"] = updated_fields["furnishing"]
                p_name = updated_fields.get("project_name") or updated_fields.get("projectName")
                if p_name is not None:
                    existing_raw["project_name"] = p_name
                b_area = updated_fields.get("built_up_area") or updated_fields.get("builtUpArea")
                if b_area is not None:
                    existing_raw["built_up_area"] = b_area
                if "beds" in updated_fields:
                    existing_raw["beds"] = updated_fields["beds"]
                if "baths" in updated_fields:
                    existing_raw["baths"] = updated_fields["baths"]
                if "desc" in updated_fields:
                    existing_raw["desc"] = updated_fields["desc"]
                if "docs" in updated_fields:
                    existing_raw["docs"] = updated_fields["docs"]

                body["raw_extracted_json"] = existing_raw

            url = f"{SUPABASE_URL}/rest/v1/auction_properties?id=eq.{encoded_id}"
            req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="PATCH")
            with urllib.request.urlopen(req, timeout=3) as resp:
                resp_body = resp.read().decode("utf-8", errors="ignore").strip()
            circuit_breaker.record_success()
            if resp_body:
                updated_rows = json.loads(resp_body)
                if isinstance(updated_rows, list) and len(updated_rows) == 0:
                    return False, 404
        except urllib.error.HTTPError as he:
            if 400 <= he.code < 500:
                return False, he.code
            circuit_breaker.record_failure()
            print(f"[Supabase PATCH Notice]: {he}")
            return False, 502
        except Exception as e:
            circuit_breaker.record_failure()
            print(f"[Supabase PATCH Notice]: {e}")
            return False, 502

    # 2. Update local snapshot file if present (thread-safe and atomic)
    local_file = DATA_DIR / "auctions_data.json"
    with _auctions_lock:
        if local_file.exists():
            try:
                items = json.loads(local_file.read_text(encoding="utf-8"))
                matched = False
                for item in items:
                    # Match strictly by string ID or asset_id
                    item_id = str(item.get("id") or item.get("asset_id") or "")
                    if item_id != "" and item_id == str(prop_id):
                        item["review_status"] = new_status
                        item["publication_status"] = new_status
                        item["status"] = new_status
                        item["verified"] = (new_status == "PUBLISHED")
                        for k, v in updated_fields.items():
                            db_col = ADMIN_EDITABLE_PROPERTY_FIELDS.get(k)
                            if db_col and v is not None:
                                item[db_col] = v
                        if "images" in updated_fields:
                            item["images"] = updated_fields["images"]
                        v_url = updated_fields.get("video_url") or updated_fields.get("videoUrl") or updated_fields.get("video")
                        if v_url is not None:
                            item["video_url"] = v_url
                        elif "video" in updated_fields:
                            item["video_url"] = updated_fields["video"]
                        matched = True
                        break
                
                if matched:
                    _write_local_auctions(local_file, items)
            except Exception as e:
                print(f"[Persistence Error local_file]: {e}")
    return True, None

def _fallback_auctions(now: float, file_source: str, cache_source: str, empty_source: str):
    """Read auctions from local snapshot or in-memory cache under lock."""
    fallback_file = DATA_DIR / "auctions_data.json"
    data = None
    with _auctions_lock:
        if fallback_file.exists():
            try:
                data = json.loads(fallback_file.read_text(encoding="utf-8"))
            except Exception:
                data = None
    if data is not None:
        with _cache_lock:
            _cache["data"] = data
            _cache["timestamp"] = 0
        return data, file_source
    with _cache_lock:
        cached = _cache["data"]
    if cached is not None:
        return cached, cache_source
    return [], empty_source

def get_raw_auctions():
    """Retrieve raw auctions from in-memory cache, Supabase, or local snapshot."""
    now = time.time()

    # 1. Fast circuit breaker check: if OPEN, immediately return local snapshot / cache
    if circuit_breaker.state == CircuitBreaker.OPEN:
        return _fallback_auctions(now, "CIRCUIT_BREAKER_FALLBACK", "CIRCUIT_BREAKER_FALLBACK", "CIRCUIT_BREAKER_FALLBACK")

    # 2. In CLOSED state, return memory cache if fresh (<60s)
    # (In HALF_OPEN state, we bypass memory cache to allow canary request to probe Supabase)
    if circuit_breaker.state == CircuitBreaker.CLOSED:
        with _cache_lock:
            cached = _cache["data"]
            ts = _cache["timestamp"]
        if cached is not None and (now - ts) < 60:
            return cached, "MEMORY_CACHE"

    # 3. Only attempt live cloud network call when Supabase key is configured and breaker allows it
    if SUPABASE_URL and SUPABASE_KEY:
        with _auctions_refresh_lock:
            now = time.time()
            if circuit_breaker.state == CircuitBreaker.CLOSED:
                with _cache_lock:
                    cached = _cache["data"]
                    ts = _cache["timestamp"]
                if cached is not None and (now - ts) < 60:
                    return cached, "MEMORY_CACHE"
            if circuit_breaker.allow_request():
                headers = {
                    "apikey": SUPABASE_KEY,
                    "Authorization": f"Bearer {SUPABASE_KEY}",
                    "User-Agent": "SKANDX-Backend/2.0"
                }
                try:
                    data = []
                    page_size = 1000
                    offset = 0
                    select_cols = ",".join(RAW_AUCTION_COLUMNS)
                    while True:
                        url = f"{SUPABASE_URL}/rest/v1/auction_properties?select={select_cols}&order=auction_date.desc,id.asc&limit={page_size}&offset={offset}"
                        req = urllib.request.Request(url, headers=headers)
                        with urllib.request.urlopen(req, timeout=3) as resp:
                            batch = json.loads(resp.read().decode("utf-8"))
                        if not isinstance(batch, list) or not batch:
                            break
                        data.extend(batch)
                        if len(batch) < page_size:
                            break
                        offset += page_size

                    circuit_breaker.record_success()
                    with _cache_lock:
                        _cache["data"] = data
                        _cache["timestamp"] = now

                    try:
                        with _auctions_lock:
                            DATA_DIR.mkdir(parents=True, exist_ok=True)
                            _write_local_auctions(DATA_DIR / "auctions_data.json", data)
                    except Exception:
                        pass

                    return data, "SUPABASE_LIVE"
                except Exception as e:
                    circuit_breaker.record_failure()
                    print(f"[{time.strftime('%H:%M:%S')}] [Supabase Error]: {e}")
                    if circuit_breaker.state == CircuitBreaker.OPEN:
                        return _fallback_auctions(now, "CIRCUIT_BREAKER_FALLBACK", "CIRCUIT_BREAKER_FALLBACK", "CIRCUIT_BREAKER_FALLBACK")

    # Fallback to local snapshot file
    return _fallback_auctions(now, "LOCAL_SNAPSHOT", "STALE_CACHE", "OFFLINE_EMPTY")

def _create_queued_scrape_run(portal: str = "all", trigger_source: str = "admin_api"):
    """Insert a 'queued' row in Supabase scrape_runs before dispatching GitHub Actions."""
    if not SUPABASE_URL or not SUPABASE_KEY or not circuit_breaker.allow_request():
        return None
    try:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/scrape_runs",
            data=json.dumps({
                "trigger_source": trigger_source,
                "portal": portal,
                "status": "queued",
            }).encode("utf-8"),
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=representation",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=4) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
            circuit_breaker.record_success()
            if isinstance(rows, list) and rows:
                return rows[0].get("id")
    except urllib.error.HTTPError as he:
        if he.code >= 500:
            circuit_breaker.record_failure()
    except Exception:
        circuit_breaker.record_failure()
    return None


def _update_scrape_run_status(run_id: str, status: str, error_summary: str = None):
    """Best-effort update of a scrape_runs row status in Supabase."""
    if not run_id or not SUPABASE_URL or not SUPABASE_KEY or not circuit_breaker.allow_request():
        return
    try:
        encoded_id = urllib.parse.quote(str(run_id), safe="")
        payload = {"status": status}
        if error_summary:
            payload["error_summary"] = error_summary[:500]
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/scrape_runs?id=eq.{encoded_id}",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=minimal",
            },
            method="PATCH",
        )
        with urllib.request.urlopen(req, timeout=4):
            pass
        circuit_breaker.record_success()
    except urllib.error.HTTPError as he:
        if he.code >= 500:
            circuit_breaker.record_failure()
    except Exception:
        circuit_breaker.record_failure()


def _fetch_scrape_runs(limit: int = 20):
    """Fetch recent scrape_runs rows from Supabase for the Admin status panel."""
    if not SUPABASE_URL or not SUPABASE_KEY or not circuit_breaker.allow_request():
        return []
    try:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/scrape_runs?select=*&order=started_at.desc&limit={limit}",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=4) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
            circuit_breaker.record_success()
            return rows if isinstance(rows, list) else []
    except Exception:
        circuit_breaker.record_failure()
        return []


_ALLOWED_SCHEDULE_INTERVALS = (1, 4, 6, 8, 12, 24)
_ALLOWED_SCRAPE_PORTALS = ("all", "baanknet", "banks", "canara", "iob", "sbi", "c1", "eauctionsindia")


def _default_scrape_schedule():
    return {
        "id": "default",
        "enabled": True,
        "interval_hours": 8,
        "portal": "all",
        "last_scheduled_run_at": None,
        "updated_at": None,
        "updated_by": None,
    }


def _fetch_scrape_schedule():
    """Load admin-configured scrape schedule from Supabase `scrape_settings` or local fallback."""
    local_file = DATA_DIR / "scrape_schedule.json"
    if SUPABASE_URL and SUPABASE_KEY and circuit_breaker.allow_request():
        try:
            req = urllib.request.Request(
                f"{SUPABASE_URL}/rest/v1/scrape_settings?id=eq.default&select=*&limit=1",
                headers={
                    "apikey": SUPABASE_KEY,
                    "Authorization": f"Bearer {SUPABASE_KEY}",
                    "Accept": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=4) as resp:
                rows = json.loads(resp.read().decode("utf-8"))
                circuit_breaker.record_success()
                if isinstance(rows, list) and rows:
                    return rows[0]
        except Exception:
            circuit_breaker.record_failure()

    if local_file.exists():
        try:
            return {**_default_scrape_schedule(), **json.loads(local_file.read_text(encoding="utf-8"))}
        except Exception:
            pass
    return _default_scrape_schedule()


def _save_scrape_schedule(updates: dict):
    """Persist admin-updated scrape schedule to local file and Supabase `scrape_settings`."""
    with _schedule_lock:
        current = _fetch_scrape_schedule()
        if "enabled" in updates:
            if not isinstance(updates["enabled"], bool):
                raise ValueError("enabled must be a boolean")
            enabled = updates["enabled"]
        else:
            enabled = bool(current.get("enabled", True))

        if "interval_hours" in updates:
            raw_interval = updates["interval_hours"]
            if not isinstance(raw_interval, int) or isinstance(raw_interval, bool):
                raise ValueError(f"interval_hours must be one of {_ALLOWED_SCHEDULE_INTERVALS}")
            interval_hours = raw_interval
        else:
            interval_hours = int(current.get("interval_hours", 8))

        if interval_hours not in _ALLOWED_SCHEDULE_INTERVALS:
            raise ValueError(f"interval_hours must be one of {_ALLOWED_SCHEDULE_INTERVALS}")
        portal = str(updates.get("portal", current.get("portal", "all")) or "all").strip().lower()
        if portal not in _ALLOWED_SCRAPE_PORTALS:
            raise ValueError(f"portal must be one of {_ALLOWED_SCRAPE_PORTALS}")

        updated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        record = {
            "id": "default",
            "enabled": enabled,
            "interval_hours": interval_hours,
            "portal": portal,
            "last_scheduled_run_at": current.get("last_scheduled_run_at"),
            "updated_at": updated_at,
            "updated_by": updates.get("updated_by") or "admin",
        }

        if SUPABASE_URL and SUPABASE_KEY:
            if not circuit_breaker.allow_request():
                return None, 503
            try:
                req = urllib.request.Request(
                    f"{SUPABASE_URL}/rest/v1/scrape_settings?on_conflict=id",
                    data=json.dumps({
                        "id": "default",
                        "enabled": enabled,
                        "interval_hours": interval_hours,
                        "portal": portal,
                        "updated_at": updated_at,
                        "updated_by": record["updated_by"],
                    }).encode("utf-8"),
                    headers={
                        "apikey": SUPABASE_KEY,
                        "Authorization": f"Bearer {SUPABASE_KEY}",
                        "Content-Type": "application/json",
                        "Prefer": "resolution=merge-duplicates,return=representation",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=4) as resp:
                    rows = json.loads(resp.read().decode("utf-8"))
                    circuit_breaker.record_success()
                    if isinstance(rows, list) and rows:
                        record = rows[0]
            except urllib.error.HTTPError as he:
                if 400 <= he.code < 500:
                    return None, he.code
                circuit_breaker.record_failure()
                return None, 502
            except Exception:
                circuit_breaker.record_failure()
                return None, 502

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        local_file = DATA_DIR / "scrape_schedule.json"
        tmp_file = local_file.with_suffix(".tmp")
        tmp_file.write_text(json.dumps(record, indent=2), encoding="utf-8")
        os.replace(tmp_file, local_file)

        return record, None


def _dispatch_github_scrape_workflow(portal: str = "all", run_id: str = ""):
    """Trigger GitHub Actions `.github/workflows/scrape.yml` via workflow_dispatch in <1s."""
    gh_token = os.getenv("GITHUB_DISPATCH_TOKEN") or os.getenv("GITHUB_TOKEN", "")
    gh_repo = os.getenv("GITHUB_REPOSITORY", "").strip()
    gh_ref = os.getenv("GITHUB_WORKFLOW_REF", "main").strip() or "main"
    if not gh_token or not gh_repo:
        return False, "GITHUB_DISPATCH_TOKEN or GITHUB_REPOSITORY not configured"

    url = f"https://api.github.com/repos/{gh_repo}/actions/workflows/scrape.yml/dispatches"
    payload = json.dumps({
        "ref": gh_ref,
        "inputs": {
            "portal": portal,
            "run_id": run_id or "",
            "trigger_source": "admin_api",
        },
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Authorization": f"Bearer {gh_token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "SKANDX-Backend/2.2",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status in (200, 201, 204), f"HTTP {resp.status}"
    except urllib.error.HTTPError as e:
        return False, f"GitHub API HTTP {e.code}"
    except Exception as e:
        return False, str(e)


class ApiRequestHandler(http.server.BaseHTTPRequestHandler):
    def address_string(self):
        # Windows reverse-DNS freeze fix (instant 0ms localhost latency)
        return self.client_address[0]

    @staticmethod
    def _is_trusted_proxy(ip_str: str, trusted_entries: list) -> bool:
        try:
            addr = ipaddress.ip_address(ip_str)
        except ValueError:
            return ip_str in trusted_entries
        for entry in trusted_entries:
            try:
                if "/" in entry:
                    if addr in ipaddress.ip_network(entry, strict=False):
                        return True
                elif addr == ipaddress.ip_address(entry):
                    return True
            except ValueError:
                if ip_str == entry:
                    return True
        return False

    def get_client_ip(self) -> str:
        """
        Extract client IP: only trust X-Forwarded-For when the direct peer
        is in TRUSTED_PROXY_IPS (supports exact IPs and CIDR ranges; defaults to 127.0.0.1,::1).
        """
        peer_ip = (
            self.client_address[0]
            if hasattr(self, "client_address") and self.client_address
            else "127.0.0.1"
        )
        trusted_raw = os.getenv("TRUSTED_PROXY_IPS", "127.0.0.1,::1")
        trusted_entries = [ip.strip() for ip in trusted_raw.split(",") if ip.strip()]
        if ApiRequestHandler._is_trusted_proxy(peer_ip, trusted_entries):
            forwarded_for = self.headers.get("X-Forwarded-For", "")
            if forwarded_for:
                ips = [ip.strip() for ip in forwarded_for.split(",") if ip.strip()]
                for ip in reversed(ips):
                    if not ApiRequestHandler._is_trusted_proxy(ip, trusted_entries):
                        return ip
                if ips:
                    return ips[-1]
        return peer_ip

    def log_message(self, format, *args):
        print(f"[{time.strftime('%H:%M:%S')}] {format % args}")

    def send_cors_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        allowed_origins_env = (os.getenv("CORS_ALLOWED_ORIGINS") or os.getenv("ALLOWED_ORIGINS", "")).strip()
        origin = self.headers.get("Origin", "").strip()
        current_env = os.getenv("ENVIRONMENT", ENVIRONMENT).lower()

        if allowed_origins_env:
            allowed_origins = [o.strip().rstrip("/") for o in allowed_origins_env.split(",") if o.strip()]
            clean_origin = origin.rstrip("/")
            is_allowed = (
                clean_origin in allowed_origins
                or "*" in allowed_origins
                or any(
                    pattern.startswith("*.")
                    and clean_origin.startswith("https://")
                    and clean_origin.endswith(pattern[1:])
                    for pattern in allowed_origins
                )
            )
            if origin and is_allowed:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            elif not origin and allowed_origins and "*" not in allowed_origins[0]:
                self.send_header("Access-Control-Allow-Origin", allowed_origins[0])
        elif current_env not in ("staging", "production"):
            if origin:
                parsed_origin = urllib.parse.urlparse(origin)
                if parsed_origin.hostname in ("localhost", "127.0.0.1", "0.0.0.0"):
                    self.send_header("Access-Control-Allow-Origin", origin)
                    self.send_header("Vary", "Origin")
                else:
                    self.send_header("Access-Control-Allow-Origin", "*")
            else:
                self.send_header("Access-Control-Allow-Origin", "*")

        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept, X-Requested-With, X-Admin-Token")
        self.send_header("Access-Control-Max-Age", "86400")

    def check_admin_auth(self):
        """Validate admin bearer token for protected back-office endpoints."""
        auth_header = self.headers.get("Authorization", "")
        token = ""
        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1].strip()
        elif "X-Admin-Token" in self.headers:
            token = self.headers["X-Admin-Token"].strip()

        if verify_admin_token(token):
            return True
        account = self.get_staff_account()
        return bool(account and account["role"] == "SUPER_ADMIN")

    def get_staff_account(self):
        if not hasattr(self, "_staff_account"):
            scheme, _, token = self.headers.get("Authorization", "").partition(" ")
            self._staff_account = staff_workflow.identity(token) if (
                scheme == "Bearer" and token and not token.startswith("skandx-adm-")
            ) else None
        return self._staff_account

    def admin_actor_email(self):
        account = self.get_staff_account()
        return account["email"] if account else (os.getenv("ADMIN_EMAIL") or "admin@skandx.com")

    def send_unauthorized(self):
        self._send_json(401, {
            "error": "Unauthorized",
            "message": "Valid admin authentication token required.",
        }, cache_private=False)

    def do_OPTIONS(self):
        """Handle CORS preflight requests from separately hosted frontend."""
        self.send_response(204)
        self.send_cors_headers()
        self.end_headers()

    def do_GET(self):
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        query_params = urllib.parse.parse_qs(parsed_url.query)
        if path == "/api/admin/staff-workflow":
            self._handle_staff_workflow(query=query_params)
            return
        if path == "/api/admin/staff-accounts":
            self._handle_staff_accounts(query=query_params)
            return

        # Route 1: Public /api/auctions & /api/v1/auctions (Returns only published/verified properties, PII-stripped)
        if path in ("/api/auctions", "/api/v1/auctions"):
            t0 = time.time()
            data, source = get_raw_auctions()
            filtered, pagination = _filter_and_paginate_auctions(data, query_params)
            latency_ms = round((time.time() - t0) * 1000, 2)
            self._send_json(200, {
                "status": "success",
                "source": source,
                "count": len(filtered),
                "latency_ms": latency_ms,
                "data": filtered,
                "pagination": pagination,
            }, cache_private=False, cache_control="public, max-age=30")
            return

        # Route 1b: Public /api/v1/auctions/<idOrSlug>
        elif path.startswith("/api/v1/auctions/"):
            id_or_slug = urllib.parse.unquote(path[len("/api/v1/auctions/"):]).strip("/")
            data, _ = get_raw_auctions()
            match = next(
                (
                    serialize_public_auction(p)
                    for p in data
                    if _is_published_auction(p) and (str(p.get("id")) == id_or_slug or p.get("slug") == id_or_slug)
                ),
                None,
            )
            if not match:
                self._send_json(404, {"error": "Not Found", "message": "Auction listing not found."})
                return
            self._send_json(200, {"status": "success", "data": match}, cache_private=False)
            return

        # Route 1c: Public /api/v1/districts
        elif path == "/api/v1/districts":
            data, _ = get_raw_auctions()
            counts = {}
            for p in data:
                if _is_published_auction(p) and p.get("district"):
                    d = str(p["district"]).strip()
                    counts[d] = counts.get(d, 0) + 1
            districts = [{"district": k, "count": v} for k, v in sorted(counts.items())]
            self._send_json(200, {"status": "success", "data": districts}, cache_private=False)
            return

        # Route 1e: Public /api/stats (Read-only database-computed platform stats, 30s cached)
        elif path in ("/api/stats", "/api/v1/stats"):
            now = time.time()
            with _stats_cache_lock:
                cached_stats = _stats_cache["data"]
                stats_ts = _stats_cache["timestamp"]
            if cached_stats is not None and (now - stats_ts) < 30:
                self._send_json(200, cached_stats, cache_private=False, cache_control="public, max-age=30")
                return

            data, source = get_raw_auctions()
            published = [p for p in data if _is_published_auction(p)]
            assets_listed = len(published) if published else None
            auctions_tracked = len(data) if data else None
            reserve_sum = sum(
                float(p.get("reserve_price_inr") or 0)
                for p in published
                if p.get("reserve_price_inr") is not None
            )
            auctioned_asset_value = reserve_sum if reserve_sum > 0 else None
            registered_buyers = None
            fetched_live_count = False
            if SUPABASE_URL and SUPABASE_KEY and circuit_breaker.allow_request():
                try:
                    req = urllib.request.Request(
                        f"{SUPABASE_URL}/rest/v1/customer_leads?select=id&limit=1",
                        headers={
                            "apikey": SUPABASE_KEY,
                            "Authorization": f"Bearer {SUPABASE_KEY}",
                            "Accept": "application/json",
                            "Prefer": "count=exact",
                        },
                    )
                    with urllib.request.urlopen(req, timeout=3) as resp:
                        resp_headers = getattr(resp, "headers", None)
                        content_range = resp_headers.get("Content-Range", "") if resp_headers else ""
                    circuit_breaker.record_success()
                    if "/" in content_range:
                        tail = content_range.rsplit("/", 1)[-1].strip()
                        if tail.isdigit():
                            count_val = int(tail)
                            registered_buyers = count_val if count_val > 0 else None
                            fetched_live_count = True
                except Exception:
                    circuit_breaker.record_failure()

            if not fetched_live_count:
                leads_list, _ = load_leads(limit=1000)
                distinct_buyers = {
                    str(l.get("userId") or l.get("email") or l.get("phone") or "").strip().lower()
                    for l in leads_list
                    if (l.get("userId") or l.get("email") or l.get("phone"))
                }
                registered_buyers = len(distinct_buyers) if distinct_buyers else None
            stats_payload = {
                "status": "success",
                "source": source,
                "data": {
                    "assets_listed": assets_listed,
                    "auctions_tracked": auctions_tracked,
                    "auctioned_asset_value": auctioned_asset_value,
                    "registered_buyers": registered_buyers,
                },
            }
            with _stats_cache_lock:
                _stats_cache["data"] = stats_payload
                _stats_cache["timestamp"] = now
            self._send_json(200, stats_payload, cache_private=False, cache_control="public, max-age=30")
            return

        # Route 1d: Public /sitemap.xml
        elif path == "/sitemap.xml":
            data, _ = get_raw_auctions()
            base_url = os.getenv("PUBLIC_SITE_URL", "https://skandx.com").rstrip("/")
            urls = [f"{base_url}/", f"{base_url}/auctions", f"{base_url}/about", f"{base_url}/services"]
            for p in data:
                if _is_published_auction(p):
                    slug_or_id = p.get("slug") or p.get("id")
                    if slug_or_id:
                        urls.append(f"{base_url}/properties/{urllib.parse.quote(str(slug_or_id))}")
            xml_items = "".join(f"<url><loc>{u}</loc></url>" for u in urls)
            xml_body = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{xml_items}</urlset>'.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/xml; charset=utf-8")
            self.send_header("Content-Length", str(len(xml_body)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(xml_body)
            return

        # Route 2: Admin /api/admin/properties (Protected: Returns all properties including PENDING_REVIEW)
        elif path == "/api/admin/properties":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return

            t0 = time.time()
            data, source = get_raw_auctions()
            latency_ms = round((time.time() - t0) * 1000, 2)
            self._send_json(200, {
                "status": "success",
                "source": source,
                "count": len(data),
                "latency_ms": latency_ms,
                "data": data,
            })
            return

        # Route 3b: Admin /api/scrape/runs (Protected: Recent ingestion job runs from Supabase scrape_runs)
        elif path == "/api/scrape/runs":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return
            runs = _fetch_scrape_runs(limit=20)
            with _crawler_lock:
                logs_snapshot = list(_crawler_logs)
                running_snapshot = _crawler_running
            self._send_json(200, {
                "status": "success",
                "runs": runs,
                "local_crawler_running": running_snapshot,
                "logs": logs_snapshot,
            })
            return

        # Route 3b2: Admin /api/scrape/schedule (Protected: Get admin-configured auto-scrape schedule)
        elif path == "/api/scrape/schedule":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return
            self._send_json(200, {
                "status": "success",
                "schedule": _fetch_scrape_schedule(),
            })
            return

        # Route 3c: Customer /api/v1/me/leads (Protected by customer Supabase JWT, excludes internal notes)
        elif path == "/api/v1/me/leads":
            user_id = verify_customer_jwt(self.headers.get("Authorization", ""))
            if not user_id:
                self._send_json(401, {"error": "Unauthorized", "message": "Valid customer session required."})
                return
            all_leads, _ = load_leads(limit=200, user_id=user_id)
            mine = [
                {
                    "id": l.get("id"),
                    "leadCode": l.get("leadCode"),
                    "propertyId": l.get("propertyId"),
                    "propertyTitle": l.get("propertyTitle"),
                    "inquiryType": l.get("inquiryType"),
                    "status": l.get("status"),
                    "createdAt": l.get("createdAt"),
                }
                for l in all_leads
                if l.get("userId") == user_id
            ]
            self._send_json(200, {"status": "success", "leads": mine})
            return

        # Route 3c: Admin /api/admin/advisors (Protected: Returns active admin_users for lead assignment)
        elif path == "/api/admin/advisors":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return
            advisors = []
            if SUPABASE_URL and SUPABASE_KEY and circuit_breaker.allow_request():
                try:
                    req = urllib.request.Request(
                        f"{SUPABASE_URL}/rest/v1/admin_users?select=id,full_name,email,role&is_active=eq.true",
                        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
                    )
                    with urllib.request.urlopen(req, timeout=4) as resp:
                        advisors = json.loads(resp.read().decode("utf-8"))
                    circuit_breaker.record_success()
                except Exception:
                    circuit_breaker.record_failure()
            self._send_json(200, {"status": "success", "advisors": advisors})
            return

        # Route 3: Admin /api/admin/leads (Protected: Returns customer inquiries with pagination)
        elif path == "/api/admin/leads":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return

            try:
                limit = int(query_params.get("limit", [100])[0])
                offset = int(query_params.get("offset", [0])[0])
            except ValueError:
                self._send_json(400, {"error": "Bad Request", "message": "Invalid 'limit' or 'offset' integer."})
                return
            limit = min(500, max(1, limit))
            offset = max(0, offset)

            leads_slice, total = load_leads(limit=limit, offset=offset)
            self._send_json(200, {
                "status": "success",
                "total": total,
                "count": len(leads_slice),
                "limit": limit,
                "offset": offset,
                "leads": leads_slice,
            })
            return

        # Route 4: Admin /api/admin/pdf-proxy (Protected: Streaming Notice PDF Proxy Endpoint)
        elif path == "/api/admin/pdf-proxy":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return

            target_url = query_params.get("url", [""])[0].strip()
            if not target_url:
                self._send_json(400, {"error": "Missing 'url' query parameter."}, cache_private=False)
                return

            parsed_target = urllib.parse.urlparse(target_url)
            if parsed_target.scheme.lower() not in ("http", "https") or not parsed_target.netloc:
                self._send_json(400, {"error": "Invalid URL scheme or format. Only http and https URLs are permitted."}, cache_private=False)
                return

            pinned_ip = _resolve_safe_ip(target_url)
            if not pinned_ip:
                self._send_json(400, {"error": "Access to local or private network addresses is forbidden."}, cache_private=False)
                return

            req = urllib.request.Request(
                target_url,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                    "Accept": "application/pdf,application/octet-stream,*/*",
                }
            )
            req._pinned_ip = pinned_ip

            opener = _make_pinned_opener(pinned_ip)
            try:
                with opener.open(req, timeout=10) as resp:
                    total_bytes = 0
                    max_bytes = 25 * 1024 * 1024  # 25 MB safety ceiling
                    headers_sent = False
                    initial_buf = bytearray()
                    while True:
                        chunk = resp.read(65536)
                        if not chunk:
                            break
                        total_bytes += len(chunk)
                        if total_bytes > max_bytes:
                            if not headers_sent:
                                self._send_json(413, {"error": "Remote PDF exceeded 25MB safety ceiling."}, cache_private=False)
                            return
                        if not headers_sent:
                            initial_buf.extend(chunk)
                            stripped = bytes(initial_buf).lstrip()
                            if len(stripped) < 5 and len(initial_buf) < 1024:
                                continue
                            if not stripped.startswith(b"%PDF-"):
                                self._send_json(415, {"error": "Remote resource is not a valid PDF."}, cache_private=False)
                                return
                            self.send_response(200)
                            self.send_header("Content-Type", "application/pdf")
                            self.send_header("Content-Disposition", "inline; filename=\"auction_notice.pdf\"")
                            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, private")
                            self.send_header("Pragma", "no-cache")
                            self.send_cors_headers()
                            self.end_headers()
                            headers_sent = True
                            self.wfile.write(initial_buf)
                            initial_buf.clear()
                        else:
                            self.wfile.write(chunk)
                    if not headers_sent:
                        if initial_buf:
                            self._send_json(415, {"error": "Remote resource is not a valid PDF."}, cache_private=False)
                        else:
                            self._send_json(502, {"error": "Remote PDF response was empty."}, cache_private=False)
                    return
            except urllib.error.HTTPError as e:
                status_code = e.code if e.code in (400, 401, 403, 404, 410, 500, 502, 503) else 502
                self._send_json(status_code, {"error": f"Remote server returned HTTP {e.code}: {e.reason}", "status_code": e.code}, cache_private=False)
                return
            except (urllib.error.URLError, TimeoutError, socket.timeout) as e:
                is_timeout = isinstance(e, (TimeoutError, socket.timeout)) or "timed out" in str(e).lower()
                status_code = 504 if is_timeout else 502
                msg = "Remote PDF fetch timed out after 10 seconds." if is_timeout else f"Failed to connect to remote PDF host: {e}"
                self._send_json(status_code, {"error": msg}, cache_private=False)
                return
            except Exception as e:
                self._send_json(500, {"error": f"Unexpected error streaming PDF: {str(e)}"}, cache_private=False)
                return

        # Route 4b: Public /api/auth/public-key (RSA-OAEP-256 public key for Hybrid encryption)
        elif path == "/api/auth/public-key":
            try:
                pem = get_public_key_pem()
            except RuntimeError as e:
                self._send_json(503, {"status": "error", "message": str(e)})
                return
            self._send_json(200, {
                "status": "success",
                "algorithm": HYBRID_ALG,
                "publicKey": pem,
            })
            return

        # Route 5: Health Check /api/health or /health
        elif path == "/api/health" or path == "/health" or path == "/":
            with _crawler_lock:
                crawling = _crawler_running
            self._send_json(200, {
                "status": "healthy",
                "service": "skandx-auction-backend-api",
                "version": "2.2.0",
                "crawler_active": crawling,
                "supabase_connected": bool(SUPABASE_URL and SUPABASE_KEY),
                "circuit_breaker": circuit_breaker.state,
                "timestamp": int(time.time()),
            })
            return

        # 404 Not Found
        self._send_json(404, {"error": "Not Found", "message": "Endpoint does not exist."}, cache_private=False)

    def do_POST(self):
        post_data = self._read_json_body(max_bytes=10 * 1024 * 1024)
        if post_data is None:
            return
        path = urllib.parse.urlparse(self.path).path

        if path == "/api/admin/staff-workflow":
            self._handle_staff_workflow(raw_body=post_data)
            return
        if path == "/api/admin/staff-accounts":
            self._handle_staff_accounts(raw_body=post_data)
            return

        # Route: POST /api/admin/login (Admin authentication for admin.skandx.com)
        if path == "/api/admin/login":
            client_ip = self.get_client_ip()
            if not check_login_rate_limit(client_ip, limit=5, window_seconds=60, prune_seconds=120):
                self._send_json(429, {"error": "Too many login attempts. Please wait 60 seconds."}, cache_private=False, extra_headers={"Retry-After": "60"})
                return

            try:
                body = json.loads(post_data.decode("utf-8")) if post_data else {}
            except Exception:
                body = {}

            if isinstance(body, dict) and "encryptedPayload" in body:
                try:
                    decrypted = decrypt_hybrid_envelope(body["encryptedPayload"])
                    if not isinstance(decrypted, dict):
                        raise ValueError("Decrypted payload must be a JSON object.")
                    body = decrypted
                except Exception as exc:
                    self._send_json(400, {
                        "status": "error",
                        "message": f"Invalid encrypted login payload: {exc}",
                    })
                    return

            email = str(body.get("email", "")).strip().lower()
            password = str(body.get("password", ""))

            admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
            admin_password = os.getenv("ADMIN_PASSWORD", "")
            current_env = os.getenv("ENVIRONMENT", ENVIRONMENT).lower()

            if email and email != admin_email:
                staff_session = staff_workflow.login(email, password)
                if staff_session:
                    self._send_json(200, staff_session)
                    return

            # Strict security gate: in staging & production, default credentials are strictly forbidden
            if (not admin_password or not admin_email) and current_env in ("staging", "production"):
                self._send_json(503, {
                    "status": "error",
                    "message": "Admin authentication is disabled: ADMIN_EMAIL and ADMIN_PASSWORD must be explicitly configured in staging and production.",
                })
                return

            # Development fallback
            admin_email = admin_email or "admin@skandx.com"
            admin_password = admin_password or "skandx@admin2026"

            # Constant-time comparison to prevent timing attacks
            is_valid_email = hmac.compare_digest(email.encode("utf-8"), admin_email.encode("utf-8"))
            is_valid_password = hmac.compare_digest(password.encode("utf-8"), admin_password.encode("utf-8"))

            if is_valid_email and is_valid_password:
                try:
                    token = generate_admin_token()
                except RuntimeError as e:
                    self._send_json(503, {"status": "error", "message": str(e)})
                    return
                self._send_json(200, {
                    "status": "success",
                    "token": token,
                    "admin": {
                        "name": "Chief Auction Officer",
                        "email": admin_email,
                        "role": "SUPER_ADMIN",
                    },
                })
            else:
                self._send_json(401, {"status": "error", "message": "Invalid admin credentials."})
            return

        # Route: POST /api/contact (Retired in Phase 3 in favor of POST /api/v1/leads)
        elif path == "/api/contact":
            self._send_json(410, {
                "error": "Gone",
                "message": "POST /api/contact has been retired. Use POST /api/v1/leads with customer authentication.",
            })
            return

        # Route: POST /api/v1/leads (Authenticated customer lead + optional 5% service agreement)
        elif path == "/api/v1/leads":
            client_ip = self.get_client_ip()
            if not check_contact_rate_limit(client_ip, limit=15, window_seconds=60, prune_seconds=120):
                self._send_json(429, {"error": "Rate limit exceeded. Please wait 60 seconds."}, cache_private=False, extra_headers={"Retry-After": "60"})
                return

            user_id = verify_customer_jwt(self.headers.get("Authorization", ""))
            if not user_id:
                self._send_json(401, {"error": "Unauthorized", "message": "Please sign in to connect with an advisor."})
                return

            try:
                body = json.loads(post_data.decode("utf-8"))
            except Exception:
                body = {}

            phone = str(body.get("phone", "")).strip()
            if not phone or len(phone) < 7:
                self._send_json(400, {
                    "error": "Validation failed",
                    "message": "A valid phone number (at least 7 digits) is required.",
                })
                return

            res_body, code = create_lead_and_agreement(
                user_id=user_id,
                body=body,
                client_ip=client_ip,
                user_agent=self.headers.get("User-Agent", ""),
            )
            self._send_json(code, res_body)
            return

        # Route: POST /api/admin/properties/verify (Protected: Admin verifies & persists scraped property)
        elif path == "/api/admin/properties/verify":
            self._handle_admin_property_update(post_data)
            return

        # Route: POST /api/scrape/trigger (Protected: Dispatches GitHub Actions scrape.yml or local fallback)
        elif path == "/api/scrape/trigger":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return

            try:
                body = json.loads(post_data.decode("utf-8")) if post_data else {}
            except Exception:
                body = {}
            portal = str(body.get("portal", "all") or "all").strip().lower()
            if portal not in _ALLOWED_SCRAPE_PORTALS:
                portal = "all"

            gh_token = os.getenv("GITHUB_DISPATCH_TOKEN") or os.getenv("GITHUB_TOKEN", "")
            gh_repo = os.getenv("GITHUB_REPOSITORY", "").strip()

            if gh_token and gh_repo:
                run_id = _create_queued_scrape_run(portal=portal, trigger_source="admin_api") or ""
                ok, detail = _dispatch_github_scrape_workflow(portal=portal, run_id=run_id)
                if not ok:
                    if run_id:
                        _update_scrape_run_status(run_id, "failed", error_summary=detail)
                    self._send_json(502, {
                        "status": "error",
                        "message": f"Failed to dispatch GitHub Actions scraper: {detail}",
                        "run_id": run_id or None,
                    })
                    return

                self._send_json(202, {
                    "status": "queued",
                    "dispatch_mode": "github_actions",
                    "portal": portal,
                    "run_id": run_id or None,
                    "message": "Scraper workflow queued on GitHub Actions.",
                    "timestamp": int(time.time()),
                })
                return

            global _crawler_running
            with _crawler_lock:
                if _crawler_running:
                    self._send_json(409, {
                        "status": "already_running",
                        "message": "Crawler microservice is already actively executing.",
                    }, cache_private=False)
                    return
                _crawler_running = True
                _crawler_logs.clear()
                _crawler_logs.append(f"[{time.strftime('%H:%M:%S')}] Starting local ingestion pipeline (portal={portal})...")

            def run_crawler():
                global _crawler_running
                try:
                    script = BASE_DIR.parent / "scraper" / "main.py"
                    if not script.exists():
                        script = BASE_DIR / "ingestion" / "main.py"
                    proc = subprocess.Popen(
                        [sys.executable, "-u", str(script), "--scrape-all", "--portal", portal, "--trigger-source", "admin_api"],
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        bufsize=1,
                    )
                    if proc.stdout:
                        for raw_line in proc.stdout:
                            clean_line = raw_line.rstrip()
                            if clean_line:
                                print(clean_line)
                                with _crawler_lock:
                                    _crawler_logs.append(clean_line)
                    rc = proc.wait()
                    with _crawler_lock:
                        _crawler_logs.append(f"[{time.strftime('%H:%M:%S')}] Ingestion process finished (exit code {rc}).")
                except Exception as e:
                    print(f"[Crawler Run Error]: {e}")
                    with _crawler_lock:
                        _crawler_logs.append(f"[Crawler Run Error]: {e}")
                finally:
                    with _crawler_lock:
                        _crawler_running = False

            threading.Thread(target=run_crawler, daemon=True).start()

            self._send_json(202, {
                "status": "started",
                "dispatch_mode": "local_subprocess",
                "portal": portal,
                "message": "Background web scraping job triggered locally.",
                "timestamp": int(time.time()),
            })
            return

        # 404 Not Found
        self._send_json(404, {"error": "Not Found", "message": "Invalid POST endpoint."}, cache_private=False)

    def _read_json_body(self, max_bytes: int):
        try:
            content_length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            self._send_json(400, {"error": "Bad Request", "message": "Invalid Content-Length header."})
            return None
        if content_length < 0:
            self._send_json(400, {"error": "Bad Request", "message": "Invalid Content-Length header."})
            return None
        if content_length > max_bytes:
            self._send_json(413, {"error": "Payload Too Large", "message": f"Request body exceeds {max_bytes} byte limit."}, cache_private=False)
            return None
        return self.rfile.read(content_length) if content_length > 0 else b"{}"

    def _send_json(self, status_code: int, body_obj: dict, cache_private: bool = True, cache_control: str = None, extra_headers: dict = None):
        payload = json.dumps(body_obj).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        if cache_control:
            self.send_header("Cache-Control", cache_control)
        elif cache_private:
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, private")
            self.send_header("Pragma", "no-cache")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(payload)

    def _assigned_templates(self, account):
        catalog = auction_import.template_catalog()
        if account is None or not catalog:
            return catalog
        query = urllib.parse.urlencode({
            "id": f"eq.{account['id']}", "is_active": "eq.true",
            "select": "zenscrape_template_ids", "limit": 1,
        })
        rows = staff_workflow.request("/rest/v1/admin_users?" + query)
        ids = rows[0]["zenscrape_template_ids"] if rows else []
        return [template for template in catalog if template["id"] in ids]

    def _handle_staff_accounts(self, raw_body=None, query=None):
        if not self.check_admin_auth():
            self.send_unauthorized()
            return
        if not SUPABASE_URL or not SUPABASE_KEY:
            self._send_json(503, {"message": "Staff accounts require Supabase configuration."})
            return

        redirect = os.getenv("STAFF_INVITE_REDIRECT_URL", "")
        try:
            if raw_body is None:
                offset = max(0, int(query.get("offset", ["0"])[0]))
                accounts = staff_workflow.list_accounts(offset)
                if auction_import.enabled:
                    ids = [item["id"] for item in accounts["accounts"]]
                    assignments = {}
                    if ids:
                        query = urllib.parse.urlencode({
                            "id": "in.(" + ",".join(ids) + ")", "select": "id,zenscrape_template_ids",
                        })
                        assignments = {row["id"]: row["zenscrape_template_ids"]
                                       for row in staff_workflow.request("/rest/v1/admin_users?" + query)}
                    for item in accounts["accounts"]:
                        item["zenscrape_template_ids"] = assignments.get(item["id"], [])
                    accounts["scraper_templates"] = auction_import.template_catalog()
                self._send_json(200, {**accounts, "roles": MANAGED_ROLES, "invites_configured": bool(redirect)})
                return
            body = json.loads(raw_body)
            if not isinstance(body, dict):
                raise ValueError("Expected a JSON object.")
            caller = self.get_staff_account()
            actor = self.admin_actor_email()
            action = body.get("action")
            if action == "invite":
                account = staff_workflow.invite_account(body, actor, redirect)
                self._send_json(201, {"account": account})
            elif action == "access":
                account = staff_workflow.change_access(body, actor, caller["id"] if caller else None)
                if account:
                    self._send_json(200, {"account": account})
                else:
                    self._send_json(404, {"message": "The staff account was not found."})
            elif action == "scraper_assignments" and auction_import.enabled:
                ids = body.get("template_ids")
                account_id = body.get("id")
                available = {item["id"] for item in auction_import.template_catalog()}
                if not isinstance(account_id, str) or not isinstance(ids, list) or len(ids) > 100 or any(
                    type(item) is not int or item not in available for item in ids
                ):
                    raise ValueError("Select valid Zenscrape templates and a staff account.")
                params = urllib.parse.urlencode({
                    "id": f"eq.{account_id}", "role": "in.(STAFF,ACQUISITION_TEAM)",
                    "select": "id,full_name,email,role,is_active,created_at,zenscrape_template_ids",
                })
                updated = staff_workflow.request("/rest/v1/admin_users?" + params,
                    {"zenscrape_template_ids": sorted(set(ids))}, method="PATCH", actor=actor)
                if not updated:
                    self._send_json(404, {"message": "Choose an acquisition-capable staff account."})
                else:
                    self._send_json(200, {"account": updated[0]})
            else:
                raise ValueError("Choose invite or update access.")
        except ValueError as error:
            self._send_json(400, {"message": str(error)})
        except RuntimeError as error:
            self._send_json(502, {"message": str(error)})
        except urllib.error.HTTPError as error:
            if error.code in (409, 422):
                self._send_json(409, {"message": "Supabase could not invite or update this address. Check for an existing account."})
            elif error.code == 429:
                self._send_json(429, {"message": "Supabase is rate limiting requests. Try again later."})
            else:
                self._send_json(502, {"message": "Supabase could not load or update staff accounts."})
        except OSError:
            self._send_json(502, {"message": "Could not reach Supabase."})

    def _handle_staff_workflow(self, raw_body=None, query=None):
        super_admin = self.check_admin_auth()
        account = self.get_staff_account() if not super_admin else None
        if not super_admin and not account:
            self.send_unauthorized()
            return

        try:
            stages = ROLE_STAGES["STAFF"] if super_admin else ROLE_STAGES[account["role"]]
            if raw_body is None:
                if query.get("candidates") == ["1"]:
                    if "acquisition" not in stages:
                        self._send_json(403, {"message": "Your role cannot review imported candidates."})
                        return
                    offset = max(0, int(query.get("offset", ["0"])[0]))
                    location = query.get("location", [""])[0].strip()
                    if len(location) > 80 or any(not (ch.isalnum() or ch in " -") for ch in location):
                        raise ValueError("Enter a city or district name using letters, numbers, spaces, or hyphens.")
                    filters = {
                        "select": "id,source,external_ref,fields,created_at", "confirmed_at": "is.null",
                        "order": "created_at.desc,id.asc", "limit": 21, "offset": offset,
                    }
                    if auction_import.enabled or not super_admin:
                        allowed = {str(item["id"]) for item in self._assigned_templates(account)}
                        selected = query.get("template_id", [""])[0]
                        if selected not in allowed:
                            self._send_json(403, {"message": "Select an assigned scraper template."})
                            return
                        relation = "auction_import_jobs"
                        filters["select"] += f",{relation}!inner(zenscrape_template_id)"
                        if selected == auction_import.template:
                            filters[f"{relation}.or"] = f"(zenscrape_template_id.eq.{selected},zenscrape_template_id.is.null)"
                        else:
                            filters[f"{relation}.zenscrape_template_id"] = f"eq.{selected}"
                    queues = {
                        "imported": {"or": "(fields->>location_review.is.null,fields->>location_review.eq.cleared)"},
                        "attention": {"fields->>location_review": "eq.needs_attention"},
                    }
                    queue = "attention" if query.get("attention") == ["1"] else "imported"
                    if location:
                        search = (f"or(fields->>district.ilike.*{location}*,"
                                  f"fields->>village_or_locality.ilike.*{location}*)")
                        filters["and"] = f"({search})"
                    path = "/rest/v1/auction_import_candidates?"
                    count_filters = {key: value for key, value in filters.items()
                                     if key not in ("order", "limit", "offset")}
                    counts = {
                        name: staff_workflow.request(
                            path + urllib.parse.urlencode({**count_filters, **queue_filters}),
                            method="HEAD", prefer="count=exact",
                        )
                        for name, queue_filters in queues.items()
                    }
                    params = urllib.parse.urlencode({**filters, **queues[queue]})
                    rows = staff_workflow.request(path + params)
                    self._send_json(200, {"candidates": rows[:20], "has_more": len(rows) > 20, "counts": counts})
                    return
                if query.get("templates") == ["1"]:
                    if "acquisition" not in stages:
                        self._send_json(403, {"message": "Your role cannot run templates."})
                    else:
                        enabled = auction_import.enabled
                        self._send_json(200, {"assignments_enabled": enabled,
                            "templates": self._assigned_templates(account) if enabled else []})
                    return
                if query.get("import") == ["1"]:
                    if "acquisition" not in stages:
                        self._send_json(403, {"message": "Your role cannot import notices."})
                    else:
                        offset = max(0, int(query.get("offset", ["0"])[0]))
                        history_offset = max(0, int(query.get("history_offset", ["0"])[0]))
                        template_id = None
                        if auction_import.enabled:
                            permitted = {str(item["id"]): item["id"] for item in self._assigned_templates(account)}
                            template_id = permitted.get(query.get("template_id", [""])[0])
                            if template_id is None:
                                self._send_json(403, {"message": "Select an assigned scraper template."})
                                return
                        status = (auction_import.status(offset, history_offset, template_id) if template_id is not None
                                  else auction_import.status(offset, history_offset))
                        self._send_json(200, status)
                    return
                published_queue = query.get("published") == ["1"]
                if published_queue and not super_admin:
                    self._send_json(403, {"message": "Only admins can edit published checklists."})
                    return
                offset = max(0, int(query.get("offset", ["0"])[0]))
                params = urllib.parse.urlencode({
                    "select": ("id,property_title,bank_name,village_or_locality,district,source_pdf_url,source_listing_url,"
                               "reserve_price_inr,emd_amount_inr,auction_date,staff_reviews,staff_revision,verification_dimensions"),
                    "publication_status": "eq.PUBLISHED" if published_queue else "eq.PENDING_ADMIN_APPROVAL",
                    "or": "(scraper_import_id.not.is.null,source_portal.eq.Manual staff entry,staff_reviews.neq.{})",
                    "order": "created_at.desc,id.asc", "limit": 25, "offset": offset,
                })
                rows = staff_workflow.request("/rest/v1/auction_properties?" + params)
                for row in rows:
                    row["verification_dimensions"] = current_verification_dimensions(row)
                self._send_json(200, {"properties": rows})
                return

            body = json.loads(raw_body)
            if not isinstance(body, dict):
                raise ValueError("Expected a JSON object.")
            action = body.get("action")
            if action in ("import", "dismiss"):
                if "acquisition" not in stages:
                    self._send_json(403, {"message": "Your role cannot import notices."})
                elif not auction_import.enabled:
                    self._send_json(503, {"message": "Auction imports are not configured."})
                else:
                    actor = account["email"] if account else self.admin_actor_email()
                    template_id = None
                    allowed = {item["id"] for item in self._assigned_templates(account)}
                    if action == "import":
                        selected = body.get("template_id")
                        if type(selected) is not int or selected not in allowed:
                            self._send_json(403, {"message": "Select an assigned scraper template to run."})
                            return
                        template_id = selected
                    elif not super_admin:
                        raw_notice_id = body.get("id")
                        if not isinstance(raw_notice_id, str):
                            raise ValueError("Choose a valid failed notice.")
                        notice_id = str(uuid.UUID(raw_notice_id))
                        filters = urllib.parse.urlencode({
                            "id": f"eq.{notice_id}",
                            "select": "auction_import_jobs!auction_failed_notices_import_id_fkey(zenscrape_template_id)",
                        })
                        rows = staff_workflow.request("/rest/v1/auction_failed_notices?" + filters)
                        job = (rows[0].get("auction_import_jobs") or {}) if rows else {}
                        if job.get("zenscrape_template_id") not in allowed:
                            self._send_json(403, {"message": "You can only dismiss failures from assigned templates."})
                            return
                    try:
                        if action == "import":
                            job = auction_import.enqueue(actor, template_id)
                            outcome = {"job": job}
                        else:
                            outcome = auction_import.handle_failed_notice(body, actor)
                    except urllib.error.HTTPError as error:
                        if error.code != 409:
                            raise
                        self._send_json(409, {"message": "An import is already in progress for this source."})
                    else:
                        if outcome is None:
                            self._send_json(409, {"message": "This notice is no longer open. Refresh the queue."})
                        else:
                            self._send_json(200 if action == "dismiss" else 202, outcome)
                return
            if action == "acquire" and "acquisition" in stages:
                self._send_json(201, {"property": staff_workflow.acquire(body)})
                return
            property_id = body.get("id")
            if not isinstance(property_id, str) or not property_id:
                raise ValueError("A property ID is required.")
            if action in ("confirm_candidate", "dismiss_location_candidate") and "acquisition" in stages:
                candidate_id = str(uuid.UUID(property_id))
                path = "/rest/v1/auction_import_candidates?"
                filters = {"id": f"eq.{candidate_id}", "confirmed_at": "is.null"}
                check_assignment = auction_import.enabled or not super_admin
                columns = "fields,auction_import_jobs!inner(zenscrape_template_id)" if check_assignment else "fields"
                candidates = staff_workflow.request(path + urllib.parse.urlencode({
                    **filters, "select": columns, "limit": 1,
                }))
                if not candidates:
                    self._send_json(404, {"message": "This open candidate was not found."})
                    return
                if check_assignment:
                    job_template = (candidates[0].get("auction_import_jobs") or {}).get("zenscrape_template_id")
                    actual = str(job_template) if job_template is not None else auction_import.template
                    if actual not in {str(item["id"]) for item in self._assigned_templates(account)}:
                        self._send_json(403, {"message": "This candidate belongs to an unassigned template."})
                        return
                fields = candidates[0]["fields"]
                location_review = fields.get("location_review")
                if action == "dismiss_location_candidate":
                    if location_review != "needs_attention":
                        self._send_json(409, {"message": "This candidate no longer needs a location check."})
                        return
                    updated = staff_workflow.request(path + urllib.parse.urlencode({
                        **filters, "fields->>location_review": "eq.needs_attention", "select": "id",
                    }), {
                        "fields": {**fields, "location_review": "dismissed"},
                        "confirmed_at": datetime.now(timezone.utc).isoformat(),
                        "confirmed_by": account["email"] if account else self.admin_actor_email(),
                    }, method="PATCH")
                    self._send_json(200 if updated else 409, {"dismissed": bool(updated)})
                    return
                if location_review == "dismissed":
                    self._send_json(409, {"message": "This location candidate was dismissed."})
                    return
                expected_state = fields.get("location_review_state") or "Tamil Nadu"
                if location_review == "needs_attention" and (
                    body.get("location_confirmed") is not True
                    or str(body.get("state", "")).strip().casefold() != expected_state.casefold()
                ):
                    raise ValueError(f"Confirm the {expected_state} property address against the original source.")
                submitted = staff_workflow.prepare_acquisition(body, structured=True)
                result = staff_workflow.request("/rest/v1/rpc/confirm_auction_import_candidate", {
                    "candidate_id": candidate_id, "submitted": submitted,
                    "actor_id": account["id"] if account else None,
                    "actor_email": account["email"] if account else self.admin_actor_email(),
                })
                if not result or not result.get("id"):
                    self._send_json(409, {"message": "This import candidate is no longer open."})
                else:
                    _invalidate_auctions_cache()
                    self._send_json(200, {"property": result})
                return
            if action == "checklist":
                item = body.get("item")
                if not isinstance(item, str) or item not in CHECKLIST_STAGES:
                    raise ValueError("Choose a valid checklist item.")
                if CHECKLIST_STAGES[item] not in stages:
                    self._send_json(403, {"message": "Your role cannot record this check."})
                    return
                updated = staff_workflow.save_checklist_item(
                    property_id, body.get("revision"), item, body.get("status"), body.get("notes", ""),
                    account["email"] if account else self.admin_actor_email(), super_admin,
                )
                if updated is None:
                    self._send_json(409, {"message": "The checklist changed or the property left your queue. Refresh and try again."})
                else:
                    _invalidate_auctions_cache()
                    self._send_json(200, {"verification_dimensions": updated})
                return
            if (action == "correct" and "verification" in stages) or (action == "review" and body.get("stage") in stages):
                revision = body.get("revision")
                if type(revision) is not int or not 0 <= revision < 2**31:
                    raise ValueError("Reload the property to get its current revision.")
                actor = {
                    "actor_id": account["id"] if account else None,
                    "actor_email": account["email"] if account else self.admin_actor_email(),
                }
                if action == "correct":
                    patch, reason = validate_property_correction(body.get("fields"), body.get("reason"))
                    property_update = staff_workflow.request("/rest/v1/rpc/correct_staff_property", {
                        "property_id": property_id, "expected_revision": revision,
                        "patch": patch, "reason": reason, **actor,
                    })
                    if property_update is None:
                        self._send_json(409, {"message": "The property changed or left the queue. Refresh before saving."})
                    else:
                        _invalidate_auctions_cache()
                        self._send_json(200, {"property": property_update})
                    return
            if action == "review" and body.get("stage") in stages:
                decision, notes = body.get("decision"), body.get("notes", "")
                if decision not in ("completed", "needs_changes") or not isinstance(notes, str) or len(notes) > 4000:
                    raise ValueError("Choose a valid decision and keep notes under 4,000 characters.")
                if decision == "needs_changes" and not notes.strip():
                    raise ValueError("Describe the changes needed.")
                reviews = staff_workflow.request("/rest/v1/rpc/record_staff_review", {
                    "property_id": property_id, "stage": body["stage"], "decision": decision, "notes": notes.strip(),
                    "expected_revision": revision, **actor,
                })
                if reviews is None:
                    self._send_json(409, {"message": "The property changed or left the queue. Refresh before saving."})
                else:
                    self._send_json(200, {"reviews": reviews})
                return
            if action == "publish" and super_admin:
                published = staff_workflow.request(
                    "/rest/v1/rpc/publish_staff_property", {"property_id": property_id},
                    actor=self.admin_actor_email(),
                )
                if published:
                    _invalidate_auctions_cache()
                    self._send_json(200, {"status": "success"})
                else:
                    self._send_json(409, {"message": "The property must be pending with all three checks complete."})
                return
            self._send_json(403, {"message": "Your role cannot perform this action."})
        except urllib.error.HTTPError as error:
            if error.code == 409:
                self._send_json(409, {"message": "This auction event is already in the queue."})
            else:
                self._send_json(502, {"message": "Could not save or load the staff workflow in Supabase."})
        except OSError:
            self._send_json(502, {"message": "Could not reach Supabase."})
        except ValueError as error:
            self._send_json(400, {"message": str(error)})

    def _handle_admin_property_update(self, raw_body: bytes):
        if not self.check_admin_auth():
            self.send_unauthorized()
            return
        try:
            body = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON payload."})
            return

        prop_id = body.get("id")
        if not prop_id:
            self._send_json(400, {"error": "Missing required field 'id'."})
            return

        new_status = body.get("publication_status") or body.get("publicationStatus") or body.get("status", "PUBLISHED")
        if not isinstance(new_status, str) or new_status not in VALID_PROPERTY_STATUSES:
            self._send_json(400, {
                "error": "Validation failed",
                "message": f"Invalid publication_status. Must be one of: {', '.join(sorted(VALID_PROPERTY_STATUSES))}.",
            })
            return
        if new_status == "PUBLISHED":
            dims = body.get("verification_dimensions")
            if not isinstance(dims, dict):
                dims = {}
            src_ok = (dims.get("source_checked") or {}).get("status") == "COMPLETED"
            auc_ok = (dims.get("auction_details_checked") or {}).get("status") == "COMPLETED"
            if not (src_ok and auc_ok):
                self._send_json(400, {
                    "error": "Publication gate failed",
                    "message": "source_checked and auction_details_checked must be COMPLETED before publishing.",
                })
                return
        result = persist_property_update(prop_id, new_status, updated_fields=body)
        if isinstance(result, tuple) and not result[0]:
            status_code = result[1]
            if status_code == 503:
                msg = "Database temporarily unavailable (circuit breaker open)."
            elif status_code == 404:
                msg = f"Property {prop_id} not found."
            else:
                msg = "Failed to persist property update to Supabase."
            err_title = "Not Found" if status_code == 404 else "Upstream Error"
            self._send_json(status_code, {"error": err_title, "message": msg})
            return
        _invalidate_auctions_cache()
        self._send_json(200, {
            "status": "success",
            "message": f"Property {prop_id} successfully persisted as {new_status}.",
            "verified": new_status == "PUBLISHED",
        })

    def do_PATCH(self):
        """Handle PATCH requests for admin property and lead updates."""
        raw_body = self._read_json_body(max_bytes=1048576)
        if raw_body is None:
            return
        path = urllib.parse.urlparse(self.path).path

        if path == "/api/admin/properties":
            self._handle_admin_property_update(raw_body)
            return

        if path == "/api/scrape/schedule":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return
            try:
                body = json.loads(raw_body.decode("utf-8")) if raw_body else {}
                saved, err_code = _save_scrape_schedule(body)
            except ValueError as ve:
                self._send_json(400, {"error": "Validation failed", "message": str(ve)})
                return
            except Exception as e:
                self._send_json(400, {"error": "Invalid request", "message": str(e)})
                return
            if err_code:
                msg = (
                    "Database temporarily unavailable (circuit breaker open)."
                    if err_code == 503
                    else "Failed to persist scrape schedule to Supabase."
                )
                self._send_json(err_code, {"error": "Upstream Error", "message": msg})
                return
            self._send_json(200, {"status": "success", "schedule": saved})
            return

        if path == "/api/admin/leads":
            if not self.check_admin_auth():
                self.send_unauthorized()
                return
            try:
                body = json.loads(raw_body.decode("utf-8"))
            except Exception:
                self._send_json(400, {"error": "Invalid JSON payload."})
                return

            lead_id = body.get("id")
            new_status = str(body.get("status", "")).strip()
            if not lead_id or new_status not in VALID_LEAD_STATUSES:
                self._send_json(400, {
                    "error": "Validation failed",
                    "message": f"Valid 'id' and 'status' in {sorted(VALID_LEAD_STATUSES)} required.",
                })
                return

            notes = body.get("notes")
            assigned_advisor_id = body.get("assigned_advisor_id")
            ok, err_code = persist_lead_update(lead_id, new_status, notes=notes, assigned_advisor_id=assigned_advisor_id)
            if not ok:
                msg = (
                    "Database temporarily unavailable (circuit breaker open)."
                    if err_code == 503
                    else "Failed to persist lead update to Supabase."
                )
                self._send_json(err_code, {"error": "Upstream Error", "message": msg})
                return
            self._send_json(200, {
                "status": "success",
                "id": lead_id,
                "leadStatus": new_status,
                "assignedAdvisorId": assigned_advisor_id,
            })
            return

        self._send_json(404, {"error": "Not Found", "message": "Invalid PATCH endpoint."})

    def do_DELETE(self):
        """Handle DELETE requests for admin property removal."""
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/admin/properties":
            self._send_json(404, {"error": "Not Found", "message": "Invalid DELETE endpoint."})
            return

        if not self.check_admin_auth():
            self.send_unauthorized()
            return

        query_params = urllib.parse.parse_qs(parsed.query)
        prop_id = (query_params.get("id", [None])[0] or "").strip()
        if not prop_id:
            self._send_json(400, {"error": "Bad Request", "message": "Missing required query parameter 'id'."})
            return

        if SUPABASE_URL and SUPABASE_KEY:
            if not circuit_breaker.allow_request():
                self._send_json(503, {
                    "error": "Service Unavailable",
                    "message": "Database temporarily unavailable (circuit breaker open).",
                })
                return
            try:
                encoded_id = urllib.parse.quote(prop_id, safe="")
                req = urllib.request.Request(
                    f"{SUPABASE_URL}/rest/v1/auction_properties?id=eq.{encoded_id}",
                    headers={
                        "apikey": SUPABASE_KEY,
                        "Authorization": f"Bearer {SUPABASE_KEY}",
                        "Prefer": "return=representation",
                    },
                    method="DELETE",
                )
                with urllib.request.urlopen(req, timeout=4) as resp:
                    resp_body = resp.read().decode("utf-8", errors="ignore").strip()
                circuit_breaker.record_success()
                if resp_body:
                    deleted_rows = json.loads(resp_body)
                    if isinstance(deleted_rows, list) and len(deleted_rows) == 0:
                        self._send_json(404, {
                            "error": "Not Found",
                            "message": f"Property {prop_id} not found.",
                        })
                        return
            except urllib.error.HTTPError as he:
                if 400 <= he.code < 500:
                    self._send_json(he.code, {
                        "error": "Bad Request",
                        "message": f"Supabase rejected property delete (HTTP {he.code}).",
                    })
                    return
                circuit_breaker.record_failure()
                self._send_json(502, {
                    "error": "Bad Gateway",
                    "message": "Failed to delete property from Supabase.",
                })
                return
            except Exception:
                circuit_breaker.record_failure()
                self._send_json(502, {
                    "error": "Bad Gateway",
                    "message": "Failed to delete property from Supabase.",
                })
                return

        local_file = DATA_DIR / "auctions_data.json"
        with _auctions_lock:
            if local_file.exists():
                try:
                    items = json.loads(local_file.read_text(encoding="utf-8"))
                    filtered_items = [
                        item for item in items
                        if str(item.get("id") or item.get("asset_id") or "") != prop_id
                    ]
                    if len(filtered_items) != len(items):
                        _write_local_auctions(local_file, filtered_items)
                except Exception as e:
                    print(f"[Delete Error local_file]: {e}")

        _invalidate_auctions_cache()
        self._send_json(200, {
            "status": "success",
            "message": f"Property {prop_id} deleted.",
            "id": prop_id,
        })

def main():
    server_address = ("0.0.0.0", PORT)
    with http.server.ThreadingHTTPServer(server_address, ApiRequestHandler) as httpd:
        print("=" * 65)
        print("SKANDX Decoupled REST API Server (v2.2.0)")
        print(f"Listening on   : 0.0.0.0:{PORT}")
        print(f"Public API     : http://127.0.0.1:{PORT}/api/auctions (Verified only)")
        print(f"Admin API      : http://127.0.0.1:{PORT}/api/admin/properties (Protected)")
        print(f"Leads API      : http://127.0.0.1:{PORT}/api/admin/leads (Protected)")
        print(f"PDF Proxy      : http://127.0.0.1:{PORT}/api/admin/pdf-proxy (Protected)")
        print(f"CORS           : Enabled (Supports separate frontend hosting)")
        print("=" * 65)
        if auction_import.enabled:
            threading.Thread(target=auction_import.worker, name="auction-import", daemon=True).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nGracefully stopped API server.")

if __name__ == "__main__":
    main()
