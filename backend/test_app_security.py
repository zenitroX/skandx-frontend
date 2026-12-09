import os
os.environ.setdefault("ADMIN_JWT_SECRET", "pytest-admin-jwt-secret-key-2026")
import time
import json
import socket
import threading
import urllib.request
import urllib.error
import http.server
import pytest

from backend.app import (
    generate_admin_token,
    verify_admin_token,
    create_lead_and_agreement,
    _filter_and_paginate_auctions,
    load_leads,
    check_contact_rate_limit,
    check_login_rate_limit,
    _contact_rate_limits,
    _login_rate_limits,
    _rate_limit_lock,
    ApiRequestHandler,
    CircuitBreaker,
    circuit_breaker,
    get_raw_auctions,
    persist_property_update,
)

def test_admin_token_generation_and_verification():
    token = generate_admin_token()
    assert token.startswith("skandx-adm-")
    assert verify_admin_token(token) is True

def test_admin_token_rejects_unauthorized_forged_tokens():
    # Attackers passing forged prefixes MUST be rejected
    assert verify_admin_token("skandx-adm-forged-token") is False
    assert verify_admin_token("skandx-adm-anything") is False
    assert verify_admin_token("Bearer skandx-adm-12345") is False
    assert verify_admin_token("") is False
    assert verify_admin_token(None) is False
    # Insecure bypasses previously present must now be rejected
    assert verify_admin_token("test-token") is False
    assert verify_admin_token("bypass") is False
    assert verify_admin_token("skandx-test") is False
    assert verify_admin_token("skandx-test-token") is False
    assert verify_admin_token("skandx-test-token-bypass") is False

def test_save_and_load_lead_atomic(monkeypatch):
    import backend.app as app_mod
    from backend.app import _in_memory_leads
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    with _rate_limit_lock:
        _in_memory_leads.clear()

    saved, code = create_lead_and_agreement(
        user_id="u-atomic-1",
        body={
            "customerName": "Test Bidder",
            "phone": "+91 99999 88888",
            "email": "test@skandx.com",
            "propertyId": "p-test-1",
            "inquiryType": "Site Inspection",
            "agreementAccepted": True,
            "acceptedName": "Test Bidder",
        },
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code == 201
    assert saved["leadId"].startswith("lead-")
    assert saved["agreementId"].startswith("agr-")

    leads, total = load_leads(limit=10)
    assert total >= 1
    assert any(l["id"] == saved["leadId"] and l["customerName"] == "Test Bidder" for l in leads)

def test_contact_rate_limiter_allows_up_to_15_burst():
    test_ip = "192.168.1.100"
    with _rate_limit_lock:
        _contact_rate_limits.pop(test_ip, None)

    for i in range(15):
        assert check_contact_rate_limit(test_ip, limit=15, window_seconds=60) is True

    # 16th request in the same 60s window must fail
    assert check_contact_rate_limit(test_ip, limit=15, window_seconds=60) is False

    # Different IP is not throttled
    different_ip = "192.168.1.101"
    assert check_contact_rate_limit(different_ip, limit=15, window_seconds=60) is True

def test_contact_rate_limiter_prunes_older_than_cutoff():
    test_ip = "192.168.1.200"
    now = time.time()
    with _rate_limit_lock:
        # Seed with timestamps older than 120s
        _contact_rate_limits[test_ip] = [now - 150, now - 130, now - 80]

    # Calling check_contact_rate_limit should prune timestamps older than 120s
    allowed = check_contact_rate_limit(test_ip, limit=15, window_seconds=60, prune_seconds=120)
    assert allowed is True

    with _rate_limit_lock:
        # Only the timestamp > now - 120 (and the newly added timestamp) remain
        for ts in _contact_rate_limits[test_ip]:
            assert ts > (now - 120 - 1)

def test_get_client_ip_proxy_forwarded_and_fallback():
    class DummyHandler:
        def __init__(self, headers, client_address):
            self.headers = headers
            self.client_address = client_address

    # Case 1: Multiple comma-separated IPs in X-Forwarded-For picks rightmost non-trusted IP
    h1 = DummyHandler({"X-Forwarded-For": "203.0.113.195, 70.41.3.18, 150.172.238.178"}, ("127.0.0.1", 54321))
    assert ApiRequestHandler.get_client_ip(h1) == "150.172.238.178"

    # Case 1b: Skips trailing trusted proxy IPs in X-Forwarded-For
    h1b = DummyHandler({"X-Forwarded-For": "203.0.113.195, 198.51.100.10, 127.0.0.1"}, ("127.0.0.1", 54321))
    assert ApiRequestHandler.get_client_ip(h1b) == "198.51.100.10"

    # Case 2: Single IP in X-Forwarded-For with whitespace
    h2 = DummyHandler({"X-Forwarded-For": "  10.0.0.5  "}, ("127.0.0.1", 54321))
    assert ApiRequestHandler.get_client_ip(h2) == "10.0.0.5"

    # Case 3: Missing X-Forwarded-For falls back to client_address[0]
    h3 = DummyHandler({}, ("192.168.1.50", 54321))
    assert ApiRequestHandler.get_client_ip(h3) == "192.168.1.50"


@pytest.fixture(scope="module")
def api_server():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), ApiRequestHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"
    yield base_url
    server.shutdown()


def test_contact_endpoint_burst_and_rate_limiting_http(api_server, monkeypatch):
    # Legacy /api/contact is retired (410 Gone)
    legacy_req = urllib.request.Request(
        f"{api_server}/api/contact",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as legacy_exc:
        urllib.request.urlopen(legacy_req, timeout=5)
    assert legacy_exc.value.code == 410

    monkeypatch.setattr("backend.app.verify_customer_jwt", lambda auth: "cust-burst-1")
    monkeypatch.setattr("backend.app.create_lead_and_agreement", lambda **kw: ({"status": "success", "leadId": "lead-mock"}, 201))

    unique_ip = "198.51.100.42"
    url = f"{api_server}/api/v1/leads"
    payload = json.dumps({
        "customerName": "Burst Tester",
        "phone": "9876543210",
        "propertyId": "prop-burst",
        "inquiryType": "General Auction Guidance",
        "message": "Testing burst"
    }).encode("utf-8")

    # Send 15 requests - should all succeed (201 Created)
    for _ in range(15):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer fake-cust-jwt",
                "X-Forwarded-For": unique_ip
            },
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status in (200, 201)

    # 16th request from the same IP must receive HTTP 429
    req_throttled = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "X-Forwarded-For": unique_ip
        },
        method="POST"
    )
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req_throttled, timeout=5)
    
    assert exc_info.value.code == 429
    body = json.loads(exc_info.value.read().decode("utf-8"))
    assert "error" in body
    assert "Rate limit exceeded" in body["error"]


def test_pdf_proxy_unauthorized(api_server):
    # Without admin token: must return 401
    url = f"{api_server}/api/admin/pdf-proxy?url=https://example.com/notice.pdf"
    req = urllib.request.Request(url)
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req, timeout=5)
    assert exc_info.value.code == 401


def test_pdf_proxy_missing_url(api_server):
    token = generate_admin_token()
    url = f"{api_server}/api/admin/pdf-proxy"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req, timeout=5)
    assert exc_info.value.code == 400
    body = json.loads(exc_info.value.read().decode("utf-8"))
    assert "Missing 'url' query parameter" in body.get("error", "")


def test_pdf_proxy_invalid_scheme(api_server):
    token = generate_admin_token()
    url = f"{api_server}/api/admin/pdf-proxy?url=file:///etc/passwd"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req, timeout=5)
    assert exc_info.value.code == 400
    body = json.loads(exc_info.value.read().decode("utf-8"))
    assert "Invalid URL scheme" in body.get("error", "")


def test_pdf_proxy_streaming_success(api_server):
    # Spin up a mock PDF source server
    fake_pdf_content = b"%PDF-1.4 Fake bank auction notice binary stream"

    class MockPDFHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(len(fake_pdf_content)))
            self.end_headers()
            self.wfile.write(fake_pdf_content)

        def log_message(self, *args):
            pass

    mock_server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), MockPDFHandler)
    mock_port = mock_server.server_address[1]
    threading.Thread(target=mock_server.serve_forever, daemon=True).start()

    token = generate_admin_token()
    proxy_url = f"{api_server}/api/admin/pdf-proxy?url=" + urllib.parse.quote(f"http://127.0.0.1:{mock_port}/notice.pdf")
    req = urllib.request.Request(proxy_url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
        assert resp.headers.get("Content-Type") == "application/pdf"
        assert "inline" in resp.headers.get("Content-Disposition", "")
        content = resp.read()
        assert content == fake_pdf_content

    mock_server.shutdown()


def test_admin_login_rate_limiting(api_server):
    unique_ip = "198.51.100.77"
    url = f"{api_server}/api/admin/login"
    payload = json.dumps({
        "email": "admin@skandx.com",
        "password": "wrong-password"
    }).encode("utf-8")

    # Clear rate limits for this IP before test
    with _rate_limit_lock:
        _login_rate_limits.pop(unique_ip, None)

    # First 5 attempts: should reach login logic and return 401 (not rate limited)
    for _ in range(5):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Forwarded-For": unique_ip
            },
            method="POST"
        )
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(req, timeout=5)
        assert exc_info.value.code == 401

    # 6th attempt from the same IP must receive HTTP 429
    req_throttled = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "X-Forwarded-For": unique_ip
        },
        method="POST"
    )
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req_throttled, timeout=5)

    assert exc_info.value.code == 429
    assert exc_info.value.headers.get("Retry-After") == "60"
    body = json.loads(exc_info.value.read().decode("utf-8"))
    assert body.get("error") == "Too many login attempts. Please wait 60 seconds."

    # A different IP is not affected by the first IP's rate limit
    diff_ip = "198.51.100.78"
    req_diff = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "X-Forwarded-For": diff_ip
        },
        method="POST"
    )
    with pytest.raises(urllib.error.HTTPError) as exc_diff:
        urllib.request.urlopen(req_diff, timeout=5)
    assert exc_diff.value.code == 401


def test_admin_login_invalid_credentials(api_server):
    unique_ip = "198.51.100.80"
    url = f"{api_server}/api/admin/login"

    bad_payloads = [
        {"email": "admin@skandx.com", "password": "incorrect_password"},
        {"email": "hacker@skandx.com", "password": "skandx@admin2026"},
        {"email": "", "password": ""},
    ]

    for p in bad_payloads:
        with _rate_limit_lock:
            _login_rate_limits.pop(unique_ip, None)

        req = urllib.request.Request(
            url,
            data=json.dumps(p).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-Forwarded-For": unique_ip
            },
            method="POST"
        )
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(req, timeout=5)

        assert exc_info.value.code == 401
        body = json.loads(exc_info.value.read().decode("utf-8"))
        assert body.get("status") == "error"
        assert "Invalid admin credentials" in body.get("message", "")


def test_admin_login_success(api_server, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "admin@skandx.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "skandx@admin2026")
    unique_ip = "198.51.100.85"
    url = f"{api_server}/api/admin/login"

    with _rate_limit_lock:
        _login_rate_limits.pop(unique_ip, None)

    valid_payload = json.dumps({
        "email": "admin@skandx.com",
        "password": "skandx@admin2026"
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=valid_payload,
        headers={
            "Content-Type": "application/json",
            "X-Forwarded-For": unique_ip
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))

    assert body.get("status") == "success"
    token = body.get("token")
    assert token is not None
    assert token.startswith("skandx-adm-")
    assert verify_admin_token(token) is True


def test_cors_origin_whitelist_configuration(api_server, monkeypatch):
    url = f"{api_server}/api/health"

    # 1. Configured whitelist
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:5173,https://admin.skandx.com")

    # Matching origin
    req_match = urllib.request.Request(url, headers={"Origin": "http://localhost:5173"})
    with urllib.request.urlopen(req_match, timeout=5) as resp:
        assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
        assert resp.headers.get("Vary") == "Origin"

    # Non-matching origin
    req_evil = urllib.request.Request(url, headers={"Origin": "https://evil-site.com"})
    with urllib.request.urlopen(req_evil, timeout=5) as resp:
        assert resp.headers.get("Access-Control-Allow-Origin") is None

    # 2. Missing ALLOWED_ORIGINS fallback
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)

    # Localhost origin is reflected
    req_local = urllib.request.Request(url, headers={"Origin": "http://localhost:3000"})
    with urllib.request.urlopen(req_local, timeout=5) as resp:
        assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"

    # Non-localhost origin falls back to wildcard *
    req_any = urllib.request.Request(url, headers={"Origin": "https://example.com"})
    with urllib.request.urlopen(req_any, timeout=5) as resp:
        assert resp.headers.get("Access-Control-Allow-Origin") == "*"


def test_circuit_breaker_trips_and_recovers():
    # 1. Isolated CircuitBreaker instance testing
    cb = CircuitBreaker(failure_threshold=3, recovery_timeout=0.2)
    # Verifies initial state is CLOSED
    assert cb.state == CircuitBreaker.CLOSED
    assert cb.allow_request() is True

    # Simulates consecutive failures to verify transition to OPEN
    cb.record_failure()
    assert cb.state == CircuitBreaker.CLOSED
    cb.record_failure()
    assert cb.state == CircuitBreaker.CLOSED

    # 3rd consecutive failure trips breaker to OPEN
    cb.record_failure()
    assert cb.state == CircuitBreaker.OPEN
    assert cb.allow_request() is False

    # 2. Integration with backend app: verifies fast fallback (0ms) when OPEN
    try:
        circuit_breaker.trip()
        assert circuit_breaker.state == CircuitBreaker.OPEN

        t0 = time.perf_counter()
        data, source = get_raw_auctions()
        elapsed_sec = time.perf_counter() - t0

        assert source == "CIRCUIT_BREAKER_FALLBACK"
        # Bypassed network: fast fallback takes < 50ms (nominal ~0ms)
        assert elapsed_sec < 0.05

        # Verify create_lead_and_agreement fast path when OPEN (bypasses Supabase)
        lead_t0 = time.perf_counter()
        saved, code = create_lead_and_agreement(
            user_id="u-cb-1",
            body={
                "propertyId": "p-cb-1",
                "customerName": "Fallback Bidder",
                "phone": "9999900000",
                "inquiryType": "General Auction Guidance",
                "message": "Breaker test",
            },
            client_ip="127.0.0.1",
            user_agent="pytest",
        )
        lead_elapsed = time.perf_counter() - lead_t0
        assert code == 201
        assert saved["status"] == "success"
        assert lead_elapsed < 0.05

        # Verify persist_property_update fast path when OPEN (bypasses Supabase PATCH)
        update_t0 = time.perf_counter()
        persist_property_update("test-prop-id", "PUBLISHED", {"reserve": 5000000})
        update_elapsed = time.perf_counter() - update_t0
        assert update_elapsed < 0.05

    finally:
        circuit_breaker.reset()


    # 3. Verifies recovery transition through HALF_OPEN back to CLOSED
    # Wait for recovery_timeout on isolated cb
    time.sleep(0.25)
    assert cb.state == CircuitBreaker.HALF_OPEN

    # In HALF_OPEN, allows one canary request
    assert cb.allow_request() is True
    # Concurrent request while canary in flight is denied
    assert cb.allow_request() is False

    # Simulate canary failure resets OPEN timer
    cb.record_failure()
    assert cb.state == CircuitBreaker.OPEN
    assert cb.allow_request() is False

    # Wait for recovery_timeout again
    time.sleep(0.25)
    assert cb.state == CircuitBreaker.HALF_OPEN
    assert cb.allow_request() is True

    # Canary success transitions circuit to CLOSED and resets failure counter
    cb.record_success()
    assert cb.state == CircuitBreaker.CLOSED
    assert cb.allow_request() is True
    assert cb._failure_count == 0


def test_health_check_reports_circuit_breaker_state(api_server):
    try:
        # 1. In normal CLOSED state
        circuit_breaker.reset()
        assert circuit_breaker.state == CircuitBreaker.CLOSED

        req = urllib.request.Request(f"{api_server}/api/health")
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status == 200
            data = json.loads(resp.read().decode("utf-8"))
            assert "circuit_breaker" in data
            assert data["circuit_breaker"] == "CLOSED"

        # 2. In tripped OPEN state
        circuit_breaker.trip()
        assert circuit_breaker.state == CircuitBreaker.OPEN

        req = urllib.request.Request(f"{api_server}/api/health")
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status == 200
            data = json.loads(resp.read().decode("utf-8"))
            assert data["circuit_breaker"] == "OPEN"

    finally:
        circuit_breaker.reset()



def test_test_token_bypass_rejected_in_production_mode():
    """Verify test-token bypass is strictly rejected when ALLOW_TEST_TOKEN is unset or false."""
    orig_env = os.environ.get("ALLOW_TEST_TOKEN")
    orig_pytest = os.environ.get("PYTEST_CURRENT_TEST")
    try:
        if "ALLOW_TEST_TOKEN" in os.environ:
            del os.environ["ALLOW_TEST_TOKEN"]
        if "PYTEST_CURRENT_TEST" in os.environ:
            del os.environ["PYTEST_CURRENT_TEST"]

        # skandx-test-token-bypass must ALWAYS be rejected
        assert verify_admin_token("skandx-test-token-bypass") is False

        os.environ["ALLOW_TEST_TOKEN"] = "true"
        assert verify_admin_token("skandx-test-token-bypass") is False

    finally:
        if orig_env is not None:
            os.environ["ALLOW_TEST_TOKEN"] = orig_env
        elif "ALLOW_TEST_TOKEN" in os.environ:
            del os.environ["ALLOW_TEST_TOKEN"]

        if orig_pytest is not None:
            os.environ["PYTEST_CURRENT_TEST"] = orig_pytest


def test_sensitive_endpoints_emit_no_store_cache_headers(api_server):
    """Verify sensitive administrative routes return Cache-Control: no-store and Pragma: no-cache."""
    token = generate_admin_token()

    # 1. Admin properties
    req1 = urllib.request.Request(f"{api_server}/api/admin/properties", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req1, timeout=15) as resp1:
        assert resp1.status == 200
        cc = resp1.headers.get("Cache-Control", "")
        assert "no-store" in cc
        assert "no-cache" in cc
        assert "private" in cc

    # 2. Admin leads
    req2 = urllib.request.Request(f"{api_server}/api/admin/leads", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req2, timeout=10) as resp2:
        assert resp2.status == 200
        cc = resp2.headers.get("Cache-Control", "")
        assert "no-store" in cc
        assert "no-cache" in cc

    # 3. Admin login
    login_body = json.dumps({"email": "wrong@skandx.com", "password": "bad"}).encode("utf-8")
    req3 = urllib.request.Request(f"{api_server}/api/admin/login", data=login_body, headers={"Content-Type": "application/json"})
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req3, timeout=5)
    assert exc_info.value.code == 401
    cc3 = exc_info.value.headers.get("Cache-Control", "")
    assert "no-store" in cc3


def test_pdf_proxy_blocks_malicious_redirect_ssrf(api_server, monkeypatch):
    """Verify SafeRedirectHandler catches and blocks HTTP redirects to private / loopback IP space."""
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.delenv("ALLOW_LOCAL_PROXY", raising=False)
    token = generate_admin_token()

    # Mock server that redirects to 127.0.0.1 or 169.254.169.254
    class RedirectHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(302)
            self.send_header("Location", "http://127.0.0.1:8000/api/admin/leads")
            self.end_headers()
        def log_message(self, *args):
            pass

    redirect_server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), RedirectHandler)
    r_port = redirect_server.server_address[1]
    threading.Thread(target=redirect_server.serve_forever, daemon=True).start()

    try:
        # We simulate a target URL that is on a remote or allowed host, which redirects to an internal endpoint
        target = urllib.parse.quote(f"http://127.0.0.1:{r_port}/innocent.pdf")
        proxy_url = f"{api_server}/api/admin/pdf-proxy?url={target}"
        req = urllib.request.Request(proxy_url, headers={"Authorization": f"Bearer {token}"})

        # By default is_safe_url blocks 127.0.0.1; let's verify either initial request or redirect is blocked
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(req, timeout=5)
        assert exc_info.value.code in (400, 502)
    finally:
        redirect_server.shutdown()


def test_admin_login_rejects_default_credentials_in_production_environment(api_server, monkeypatch):
    """Verify that in staging or production, login attempts fail with 503 if ADMIN_PASSWORD is unset or default."""
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)

    payload = json.dumps({"email": "admin@skandx.com", "password": "skandx@admin2026"}).encode("utf-8")
    req = urllib.request.Request(
        f"{api_server}/api/admin/login",
        data=payload,
        headers={"Content-Type": "application/json", "X-Forwarded-For": "198.51.100.99"},
        method="POST"
    )

    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req, timeout=5)

    assert exc_info.value.code == 503
    body = json.loads(exc_info.value.read().decode("utf-8"))
    assert body.get("status") == "error"
    assert "ADMIN_EMAIL and ADMIN_PASSWORD must be explicitly configured" in body.get("message", "")


def test_public_auctions_strips_pii_and_internal_fields(api_server, monkeypatch):
    sample_rows = [
        {
            "id": "prop-1",
            "property_title": "Residential Plot in Adyar",
            "bank_name": "State Bank of India",
            "branch_name": "Adyar Branch",
            "district": "Chennai",
            "village_or_locality": "Adyar",
            "reserve_price_inr": 8500000,
            "emd_amount_inr": 850000,
            "auction_date": "2026-12-20T11:00:00Z",
            "review_status": "PUBLISHED",
            "borrower_name": "Secret Borrower Name",
            "contact_phone": "+91 98400 12345",
            "authorized_officer_name": "Officer Secret",
            "raw_extracted_json": {"raw": "secret"},
            "review_notes": "Internal legal note",
            "asset_fingerprint": "fp-123",
            "auction_event_hash": "hash-123",
        }
    ]
    monkeypatch.setattr("backend.app.get_raw_auctions", lambda: (sample_rows, "TEST_MOCK"))

    for route in ("/api/auctions", "/api/v1/auctions"):
        with urllib.request.urlopen(f"{api_server}{route}", timeout=5) as resp:
            assert resp.status == 200
            payload = json.loads(resp.read().decode("utf-8"))
            assert payload["count"] == 1
            item = payload["data"][0]
            assert item["reserve_price_inr"] == 8500000
            assert item["district"] == "Chennai"
            for forbidden in (
                "borrower_name",
                "contact_phone",
                "authorized_officer_name",
                "raw_extracted_json",
                "review_notes",
                "asset_fingerprint",
                "auction_event_hash",
            ):
                assert forbidden not in item


def test_patch_admin_leads_auth_and_persistence(api_server, monkeypatch):
    import backend.app as app_mod
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    lead, code = create_lead_and_agreement(
        user_id="u-stage0",
        body={
            "customerName": "Stage 0 Lead",
            "phone": "9876543211",
            "propertyId": "prop-1",
            "inquiryType": "General Auction Guidance",
        },
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code == 201
    patch_body = json.dumps({"id": lead["leadId"], "status": "CONTACTED", "notes": "Call at 4 PM"}).encode("utf-8")

    # Unauthenticated PATCH must return 401
    unauth_req = urllib.request.Request(
        f"{api_server}/api/admin/leads",
        data=patch_body,
        headers={"Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(unauth_req, timeout=5)
    assert exc_info.value.code == 401

    # Authenticated PATCH with legacy DB-forbidden status ("SCHEDULED") must return 400
    token = generate_admin_token()
    bad_req = urllib.request.Request(
        f"{api_server}/api/admin/leads",
        data=json.dumps({"id": lead["leadId"], "status": "SCHEDULED"}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as bad_exc:
        urllib.request.urlopen(bad_req, timeout=5)
    assert bad_exc.value.code == 400

    # Authenticated PATCH must persist status
    auth_req = urllib.request.Request(
        f"{api_server}/api/admin/leads",
        data=patch_body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="PATCH",
    )
    with urllib.request.urlopen(auth_req, timeout=5) as resp:
        assert resp.status == 200
        res = json.loads(resp.read().decode("utf-8"))
        assert res["leadStatus"] == "CONTACTED"

    leads, _ = load_leads(limit=20)
    matched = [l for l in leads if l["id"] == lead["leadId"]]
    assert matched and matched[0]["status"] == "CONTACTED"


def test_patch_admin_properties_persists_all_editable_fields(api_server, monkeypatch):
    captured = {}

    def fake_persist(prop_id, new_status, updated_fields=None):
        captured["id"] = prop_id
        captured["status"] = new_status
        captured["fields"] = updated_fields

    monkeypatch.setattr("backend.app.persist_property_update", fake_persist)
    token = generate_admin_token()
    body = json.dumps({
        "id": "prop-99",
        "status": "PUBLISHED",
        "title": "Updated Title",
        "reserve": 4200000,
        "district": "Coimbatore",
        "branch": "RS Puram",
        "verification_dimensions": {
            "source_checked": {"status": "COMPLETED"},
            "auction_details_checked": {"status": "COMPLETED"},
        },
    }).encode("utf-8")

    req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="PATCH",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
    assert captured["id"] == "prop-99"
    assert captured["status"] == "PUBLISHED"
    assert captured["fields"]["district"] == "Coimbatore"
    assert captured["fields"]["branch"] == "RS Puram"


def test_ingestion_evaluate_sanity_never_auto_publishes():
    import sys
    ingestion_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "scraper")
    if not os.path.isdir(ingestion_dir):
        pytest.skip("Standalone backend repo: scraper/ not present")
    if ingestion_dir not in sys.path:
        sys.path.insert(0, ingestion_dir)
    from models.auction_schema import ExtractedAuctionProperty, ReviewStatus
    from database.supabase_client import evaluate_sanity

    prop = ExtractedAuctionProperty(
        bank_name="Indian Bank",
        asset_category="LAND_PLOT",
        possession_type="PHYSICAL",
        area_description="1200 sq ft residential plot",
        village_or_locality="Velachery",
        district="Chennai",
        survey_numbers=["123/4A"],
        reserve_price_inr=5000000,
        emd_amount_inr=500000,
        auction_date="2026-12-25T11:00:00Z",
    )
    status, _ = evaluate_sanity(prop)
    assert status == ReviewStatus.NEEDS_MANUAL_REVIEW


def test_phase1_verification_projection_detail_districts_and_sitemap(api_server, monkeypatch):
    sample = [
        {
            "id": "p-101",
            "slug": "adyar-plot-p-101",
            "property_title": "Adyar Plot",
            "bank_name": "Indian Bank",
            "district": "Chennai",
            "village_or_locality": "Adyar",
            "reserve_price_inr": 7500000,
            "emd_amount_inr": 750000,
            "auction_date": "2027-01-15T11:00:00Z",
            "publication_status": "PUBLISHED",
            "verification_dimensions": {
                "source_checked": {
                    "status": "COMPLETED",
                    "reviewed_at": "2026-11-25T10:00:00Z",
                    "review_period": "2026-11",
                    "reviewer": "internal-staff@skandx.com",
                    "notes": "Internal sensitive note",
                    "evidence_ref": "s3://private/doc.pdf",
                }
            },
            "risk_disclosures": ["Physical inspection pending"],
        }
    ]
    monkeypatch.setattr("backend.app.get_raw_auctions", lambda: (sample, "TEST"))

    with urllib.request.urlopen(f"{api_server}/api/v1/auctions/adyar-plot-p-101", timeout=5) as resp:
        assert resp.status == 200
        item = json.loads(resp.read().decode("utf-8"))["data"]
        src_dim = item["verification_dimensions"]["source_checked"]
        assert src_dim["status"] == "COMPLETED"
        assert "reviewer" not in src_dim
        assert "notes" not in src_dim
        assert "evidence_ref" not in src_dim

    with urllib.request.urlopen(f"{api_server}/api/v1/districts", timeout=5) as resp:
        assert resp.status == 200
        districts = json.loads(resp.read().decode("utf-8"))["data"]
        assert districts == [{"district": "Chennai", "count": 1}]

    with urllib.request.urlopen(f"{api_server}/sitemap.xml", timeout=5) as resp:
        assert resp.status == 200
        xml = resp.read().decode("utf-8")
        assert "/properties/adyar-plot-p-101" in xml


def test_phase3_leads_agreement_dedup_and_isolation(api_server, monkeypatch):
    monkeypatch.setattr("backend.app._contact_rate_limits", {})
    monkeypatch.setattr("backend.app.SUPABASE_URL", "")

    # 1. Unauthenticated POST /api/v1/leads -> 401
    unauth_req = urllib.request.Request(
        f"{api_server}/api/v1/leads",
        data=json.dumps({"phone": "9876543210", "propertyId": "p-101"}).encode("utf-8"),
        headers={"Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(unauth_req, timeout=5)
    assert exc.value.code == 401

    monkeypatch.setattr("backend.app.verify_customer_jwt", lambda auth: "user-abc" if "user-abc" in auth else "user-xyz")

    # 2. Paid assistance without agreement -> 400
    no_agr_req = urllib.request.Request(
        f"{api_server}/api/v1/leads",
        data=json.dumps({
            "phone": "9876543210",
            "propertyId": "p-101",
            "inquiryType": "Physical Property Inspection",
            "agreementAccepted": False,
        }).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": "Bearer user-abc", "X-Forwarded-For": "203.0.113.11"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(no_agr_req, timeout=5)
    assert exc.value.code == 400

    # 3. Paid assistance with agreement -> 201
    ok_req = urllib.request.Request(
        f"{api_server}/api/v1/leads",
        data=json.dumps({
            "customerName": "Raj",
            "phone": "9876543210",
            "propertyId": "p-101",
            "inquiryType": "Physical Property Inspection",
            "message": "Internal test note",
            "agreementAccepted": True,
            "acceptedName": "Raj",
        }).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": "Bearer user-abc", "X-Forwarded-For": "203.0.113.12"},
        method="POST",
    )
    with urllib.request.urlopen(ok_req, timeout=5) as resp:
        assert resp.status == 201
        res = json.loads(resp.read().decode("utf-8"))
        assert res["leadStatus"] == "REQUEST_RECEIVED"
        assert res["agreementId"] is not None

    # 4. Duplicate active lead -> 409
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(ok_req, timeout=5)
    assert exc.value.code == 409

    # 5. Cross-user isolation on GET /api/v1/me/leads
    other_req = urllib.request.Request(
        f"{api_server}/api/v1/me/leads",
        headers={"Authorization": "Bearer user-xyz"},
    )
    with urllib.request.urlopen(other_req, timeout=5) as resp:
        assert json.loads(resp.read().decode("utf-8"))["leads"] == []

    own_req = urllib.request.Request(
        f"{api_server}/api/v1/me/leads",
        headers={"Authorization": "Bearer user-abc"},
    )
    with urllib.request.urlopen(own_req, timeout=5) as resp:
        own_leads = json.loads(resp.read().decode("utf-8"))["leads"]
        assert len(own_leads) == 1
        assert "notes" not in own_leads[0] and "message" not in own_leads[0]


def test_is_published_auction_fails_closed_when_status_missing():
    from backend.app import _is_published_auction
    assert _is_published_auction({}) is False
    assert _is_published_auction({"publication_status": None, "review_status": None}) is False
    assert _is_published_auction({"publication_status": "PENDING_REVIEW"}) is False
    assert _is_published_auction({"publication_status": "PUBLISHED"}) is True


def test_get_client_ip_ignores_xff_from_untrusted_peer():
    class DummyHandler:
        def __init__(self, headers, client_address):
            self.headers = headers
            self.client_address = client_address

    h = DummyHandler({"X-Forwarded-For": "1.2.3.4"}, ("203.0.113.5", 12345))
    assert ApiRequestHandler.get_client_ip(h) == "203.0.113.5"


def test_admin_leads_invalid_limit_returns_400(api_server):
    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/admin/leads?limit=abc",
        headers={"Authorization": f"Bearer {token}"},
    )
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req, timeout=5)
    assert exc_info.value.code == 400


def test_create_lead_and_agreement_direct(monkeypatch):
    import backend.app as app_mod
    from backend.app import create_lead_and_agreement, _in_memory_leads
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    with _rate_limit_lock:
        _in_memory_leads.clear()

    # Missing agreement for paid inquiry type -> 400
    body_bad, code_bad = create_lead_and_agreement(
        user_id="u-direct-1",
        body={"propertyId": "p-direct-1", "inquiryType": "Site Inspection", "customerName": "Test", "phone": "9876543210"},
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code_bad == 400

    # Valid submission with agreement -> 201
    body_ok, code_ok = create_lead_and_agreement(
        user_id="u-direct-1",
        body={
            "propertyId": "p-direct-1",
            "inquiryType": "Site Inspection",
            "customerName": "Test",
            "phone": "9876543210",
            "agreementAccepted": True,
            "acceptedName": "Test",
        },
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code_ok == 201
    assert body_ok["leadStatus"] == "REQUEST_RECEIVED"

    # Duplicate active lead -> 409
    _, code_dup = create_lead_and_agreement(
        user_id="u-direct-1",
        body={
            "propertyId": "p-direct-1",
            "inquiryType": "Site Inspection",
            "customerName": "Test",
            "phone": "9876543210",
            "agreementAccepted": True,
            "acceptedName": "Test",
        },
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code_dup == 409


def test_public_stats_endpoint_returns_computed_metrics(api_server, monkeypatch):
    import backend.app as app_mod
    with app_mod._stats_cache_lock:
        app_mod._stats_cache["data"] = None
        app_mod._stats_cache["timestamp"] = 0.0
    sample = [
        {"id": "1", "publication_status": "PUBLISHED", "reserve_price_inr": 5000000},
        {"id": "2", "publication_status": "PUBLISHED", "reserve_price_inr": 2500000},
        {"id": "3", "publication_status": "PENDING_REVIEW", "reserve_price_inr": 1000000},
    ]
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    monkeypatch.setattr("backend.app.get_raw_auctions", lambda: (sample, "TEST"))
    monkeypatch.setattr("backend.app.load_leads", lambda limit=1000, offset=0: ([], 0))

    req = urllib.request.Request(f"{api_server}/api/stats")
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
    assert body["status"] == "success"
    assert body["data"]["assets_listed"] == 2
    assert body["data"]["auctions_tracked"] == 3
    assert body["data"]["auctioned_asset_value"] == 7500000.0
    assert body["data"]["registered_buyers"] is None


def test_scrape_runs_requires_auth_and_returns_no_store(api_server, monkeypatch):
    """GET /api/scrape/runs must require admin authentication and emit Cache-Control: no-store."""
    req_unauth = urllib.request.Request(f"{api_server}/api/scrape/runs")
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(req_unauth, timeout=5)
    assert exc_info.value.code == 401

    monkeypatch.setattr("backend.app._fetch_scrape_runs", lambda limit=20: [{"id": "run-1", "status": "completed"}])
    token = generate_admin_token()
    req_auth = urllib.request.Request(
        f"{api_server}/api/scrape/runs",
        headers={"Authorization": f"Bearer {token}"},
    )
    with urllib.request.urlopen(req_auth, timeout=5) as resp:
        assert resp.status == 200
        assert "no-store" in (resp.headers.get("Cache-Control") or "").lower()
        body = json.loads(resp.read().decode("utf-8"))
        assert body["status"] == "success"
        assert len(body["runs"]) == 1


def test_scrape_trigger_dispatches_github_actions_when_configured(api_server, monkeypatch):
    """POST /api/scrape/trigger dispatches workflow_dispatch in <1s when GitHub env vars are set."""
    monkeypatch.setenv("GITHUB_DISPATCH_TOKEN", "ghp_dummy_test_token")
    monkeypatch.setenv("GITHUB_REPOSITORY", "rajkrish63/real-state-action")
    monkeypatch.setattr("backend.app._create_queued_scrape_run", lambda portal="all", trigger_source="admin_api": "run-xyz")
    monkeypatch.setattr("backend.app._dispatch_github_scrape_workflow", lambda portal="all", run_id="": (True, "HTTP 204"))

    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/scrape/trigger",
        data=json.dumps({"portal": "baanknet"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 202
        body = json.loads(resp.read().decode("utf-8"))
        assert body["status"] == "queued"
        assert body["dispatch_mode"] == "github_actions"
        assert body["portal"] == "baanknet"
        assert body["run_id"] == "run-xyz"


def test_admin_scrape_schedule_get_and_patch(api_server, monkeypatch, tmp_path):
    """GET and PATCH /api/scrape/schedule must require admin auth and validate/persist interval_hours."""
    monkeypatch.setattr("backend.app.DATA_DIR", tmp_path)
    monkeypatch.setattr("backend.app.SUPABASE_URL", "")
    monkeypatch.setattr("backend.app.SUPABASE_KEY", "")

    # Unauthenticated GET must fail
    with pytest.raises(urllib.error.HTTPError) as exc_info:
        urllib.request.urlopen(urllib.request.Request(f"{api_server}/api/scrape/schedule"), timeout=5)
    assert exc_info.value.code == 401

    token = generate_admin_token()
    # PATCH valid schedule
    patch_req = urllib.request.Request(
        f"{api_server}/api/scrape/schedule",
        data=json.dumps({"enabled": False, "interval_hours": 12, "portal": "baanknet"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(patch_req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
        assert body["schedule"]["enabled"] is False
        assert body["schedule"]["interval_hours"] == 12
        assert body["schedule"]["portal"] == "baanknet"

    # GET returns persisted schedule
    get_req = urllib.request.Request(
        f"{api_server}/api/scrape/schedule",
        headers={"Authorization": f"Bearer {token}"},
    )
    with urllib.request.urlopen(get_req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
        assert body["schedule"]["enabled"] is False
        assert body["schedule"]["interval_hours"] == 12

    # Invalid interval_hours returns 400
    bad_req = urllib.request.Request(
        f"{api_server}/api/scrape/schedule",
        data=json.dumps({"interval_hours": 99}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as bad_exc:
        urllib.request.urlopen(bad_req, timeout=5)
    assert bad_exc.value.code == 400


def test_delete_admin_property_auth_validation_and_cors(api_server, monkeypatch, tmp_path):
    """DELETE /api/admin/properties requires auth + id, invalidates cache, and rejects arbitrary *.vercel.app."""
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://skandx.vercel.app")

    snapshot = tmp_path / "auctions_data.json"
    snapshot.write_text(json.dumps([
        {"id": "prop-del-1", "title": "To Delete"},
        {"id": "prop-keep-1", "title": "To Keep"},
    ]), encoding="utf-8")
    app_mod._cache["data"] = [{"id": "prop-del-1"}, {"id": "prop-keep-1"}]

    # Unauthenticated DELETE -> 401
    unauth_req = urllib.request.Request(f"{api_server}/api/admin/properties?id=prop-del-1", method="DELETE")
    with pytest.raises(urllib.error.HTTPError) as unauth_exc:
        urllib.request.urlopen(unauth_req, timeout=5)
    assert unauth_exc.value.code == 401

    token = generate_admin_token()
    # Missing id -> 400
    missing_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        headers={"Authorization": f"Bearer {token}"},
        method="DELETE",
    )
    with pytest.raises(urllib.error.HTTPError) as bad_exc:
        urllib.request.urlopen(missing_req, timeout=5)
    assert bad_exc.value.code == 400

    # Authenticated DELETE with evil.vercel.app Origin -> 200, cache cleared, evil origin not reflected
    del_req = urllib.request.Request(
        f"{api_server}/api/admin/properties?id=prop-del-1",
        headers={"Authorization": f"Bearer {token}", "Origin": "https://evil.vercel.app"},
        method="DELETE",
    )
    with urllib.request.urlopen(del_req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
        assert body["status"] == "success"
        assert body["id"] == "prop-del-1"
        assert "DELETE" in resp.headers.get("Access-Control-Allow-Methods", "")
        assert resp.headers.get("Access-Control-Allow-Origin") != "https://evil.vercel.app"

    assert app_mod._cache["data"] is None
    remaining = json.loads(snapshot.read_text(encoding="utf-8"))
    assert [r["id"] for r in remaining] == ["prop-keep-1"]


def test_filter_and_paginate_auctions_filters_and_pages():
    sample = [
        {"id": "1", "publication_status": "PUBLISHED", "district": "Mumbai", "property_title": "Sea View Flat", "asset_category": "Residential", "reserve_price_inr": 5000000},
        {"id": "2", "publication_status": "PUBLISHED", "district": "Pune", "property_title": "IT Park Office", "asset_category": "Commercial", "reserve_price_inr": 12000000},
        {"id": "3", "publication_status": "PUBLISHED", "district": "Mumbai", "property_title": "Suburban Apartment", "asset_category": "Residential", "reserve_price_inr": 8000000},
    ]
    items, pagination = _filter_and_paginate_auctions(
        sample,
        {"district": ["Mumbai"], "limit": ["1"], "page": ["2"]},
    )
    assert len(items) == 1
    assert items[0]["id"] == "3"
    assert pagination["total"] == 2
    assert pagination["total_pages"] == 2
    assert pagination["page"] == 2


def test_patch_admin_properties_validation_and_publish(api_server, monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    snapshot = tmp_path / "auctions_data.json"
    snapshot.write_text(json.dumps([{"id": "prop-patch-1", "review_status": "PENDING"}]), encoding="utf-8")

    token = generate_admin_token()
    # Incomplete verification_dimensions -> 400
    bad_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({
            "id": "prop-patch-1",
            "publication_status": "PUBLISHED",
            "verification_dimensions": {"source_checked": {"status": "PENDING"}},
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as bad_exc:
        urllib.request.urlopen(bad_req, timeout=5)
    assert bad_exc.value.code == 400

    # Valid publish -> 200
    ok_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({
            "id": "prop-patch-1",
            "publication_status": "PUBLISHED",
            "verification_dimensions": {
                "source_checked": {"status": "COMPLETED"},
                "auction_details_checked": {"status": "COMPLETED"},
            },
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(ok_req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
        assert body["verified"] is True


def test_load_leads_includes_user_id_and_lead_code(monkeypatch):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()

    sample_rows = [
        {
            "id": "lead-sb-1",
            "customer_name": "Alice",
            "phone": "9876543210",
            "email": "alice@example.com",
            "property_id": "prop-1",
            "property_title": "Villa",
            "inquiry_type": "Site Inspection",
            "notes": "Call back",
            "created_at": "2026-12-01T00:00:00Z",
            "status": "NEW",
            "user_id": "user-uuid-123",
            "lead_code": "SKX-001",
        }
    ]

    class FakeResp:
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def read(self):
            return json.dumps(sample_rows).encode("utf-8")

    monkeypatch.setattr(urllib.request, "urlopen", lambda req, timeout=3: FakeResp())
    leads, total = load_leads(limit=10)
    assert total == 1
    assert leads[0]["userId"] == "user-uuid-123"
    assert leads[0]["leadCode"] == "SKX-001"


def test_persist_property_update_strict_matching(monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")

    snapshot = tmp_path / "auctions_data.json"
    snapshot.write_text(json.dumps([
        {"id": "123", "review_status": "PENDING"},
        {"id": "", "review_status": "PENDING"},
    ]), encoding="utf-8")

    # Suffix match "abc-123" and empty id "" must NOT match "123"
    persist_property_update("abc-123", "PUBLISHED")
    items = json.loads(snapshot.read_text(encoding="utf-8"))
    assert items[0]["review_status"] == "PENDING"
    assert items[1]["review_status"] == "PENDING"

    # Exact match "123" MUST update only item 0
    persist_property_update("123", "PUBLISHED")
    items = json.loads(snapshot.read_text(encoding="utf-8"))
    assert items[0]["review_status"] == "PUBLISHED"
    assert items[1]["review_status"] == "PENDING"


def test_do_post_routes_with_query_strings(api_server):
    req = urllib.request.Request(
        f"{api_server}/api/contact?source=web",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 410


def test_persist_and_delete_fail_loud_when_supabase_configured(api_server, monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    token = generate_admin_token()

    # Force circuit breaker OPEN -> 503 for both PATCH and DELETE
    circuit_breaker._state = CircuitBreaker.OPEN
    circuit_breaker._last_failure_time = time.time()
    try:
        patch_req = urllib.request.Request(
            f"{api_server}/api/admin/properties",
            data=json.dumps({
                "id": "prop-1",
                "publication_status": "PUBLISHED",
                "verification_dimensions": {
                    "source_checked": {"status": "COMPLETED"},
                    "auction_details_checked": {"status": "COMPLETED"},
                },
            }).encode("utf-8"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            method="PATCH",
        )
        with pytest.raises(urllib.error.HTTPError) as patch_exc:
            urllib.request.urlopen(patch_req, timeout=5)
        assert patch_exc.value.code == 503

        del_req = urllib.request.Request(
            f"{api_server}/api/admin/properties?id=prop-1",
            headers={"Authorization": f"Bearer {token}"},
            method="DELETE",
        )
        with pytest.raises(urllib.error.HTTPError) as del_exc:
            urllib.request.urlopen(del_req, timeout=5)
        assert del_exc.value.code == 503
    finally:
        circuit_breaker.reset()


def test_publication_gate_rejects_omitted_verification_dimensions(api_server, monkeypatch):
    monkeypatch.setattr("backend.app.persist_property_update", lambda *a, **kw: (True, None))
    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({"id": "prop-no-dims", "publication_status": "PUBLISHED"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 400


def test_create_lead_requires_property_id_and_does_not_fallback_on_4xx(monkeypatch):
    import io
    import backend.app as app_mod

    res, code = create_lead_and_agreement(
        user_id="u-missing-prop",
        body={"customerName": "Buyer", "phone": "9876543210", "propertyId": ""},
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code == 400

    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()

    def raise_400(req, timeout=3):
        raise urllib.error.HTTPError(req.full_url, 400, "Bad Request", {}, io.BytesIO(b'{"code":"23503"}'))

    monkeypatch.setattr(urllib.request, "urlopen", raise_400)
    res2, code2 = create_lead_and_agreement(
        user_id="u-fk-fail",
        body={"customerName": "Buyer", "phone": "9876543210", "propertyId": "nonexistent-prop"},
        client_ip="127.0.0.1",
        user_agent="pytest",
    )
    assert code2 == 400
    assert circuit_breaker._failure_count == 0


def test_load_leads_filters_user_id_and_uses_content_range(monkeypatch):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()
    seen_urls = []

    class FakeResp:
        headers = {"Content-Range": "0-0/42"}
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def read(self):
            return json.dumps([{"id": "l-1", "user_id": "u-99", "status": "REQUEST_RECEIVED"}]).encode("utf-8")

    def fake_urlopen(req, timeout=3):
        seen_urls.append(req.full_url)
        return FakeResp()

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    leads, total = load_leads(limit=10, offset=0, user_id="u-99")
    assert total == 42
    assert len(leads) == 1
    assert "user_id=eq.u-99" in seen_urls[0]


def test_patch_admin_leads_returns_502_on_supabase_failure(api_server, monkeypatch):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()
    real_urlopen = urllib.request.urlopen

    def fake_urlopen(req, timeout=3):
        url = req.full_url if hasattr(req, "full_url") else str(req)
        if "example.supabase.co" in url:
            raise TimeoutError("timeout")
        return real_urlopen(req, timeout=timeout)

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)

    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/admin/leads",
        data=json.dumps({"id": "lead-1", "status": "CONTACTED"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 502
    circuit_breaker.reset()


def test_fallback_auctions_keeps_cache_timestamp_zero(monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    (tmp_path / "auctions_data.json").write_text(json.dumps([{"id": "p1"}]), encoding="utf-8")
    data, source = app_mod._fallback_auctions(time.time(), "CIRCUIT_BREAKER_FALLBACK", "CIRCUIT_BREAKER_FALLBACK", "EMPTY")
    assert source == "CIRCUIT_BREAKER_FALLBACK"
    assert len(data) == 1
    assert app_mod._cache["timestamp"] == 0


def test_scrape_schedule_validates_bool_types_and_fails_loud(api_server, monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    token = generate_admin_token()

    for bad_payload in (
        {"enabled": "false", "interval_hours": 8},
        {"enabled": True, "interval_hours": True},
    ):
        req = urllib.request.Request(
            f"{api_server}/api/scrape/schedule",
            data=json.dumps(bad_payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            method="PATCH",
        )
        with pytest.raises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(req, timeout=5)
        assert exc.value.code == 400

    # When Supabase is configured and breaker is OPEN -> 503
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.trip()
    try:
        req503 = urllib.request.Request(
            f"{api_server}/api/scrape/schedule",
            data=json.dumps({"enabled": True, "interval_hours": 8}).encode("utf-8"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            method="PATCH",
        )
        with pytest.raises(urllib.error.HTTPError) as exc503:
            urllib.request.urlopen(req503, timeout=5)
        assert exc503.value.code == 503
    finally:
        circuit_breaker.reset()


def test_stats_endpoint_caches_30s_and_emits_cache_control(api_server, monkeypatch):
    import backend.app as app_mod

    with app_mod._stats_cache_lock:
        app_mod._stats_cache["data"] = None
        app_mod._stats_cache["timestamp"] = 0.0

    calls = {"n": 0}

    def fake_auctions():
        calls["n"] += 1
        return [{"id": "1", "publication_status": "PUBLISHED", "reserve_price_inr": 1000}], "TEST"

    monkeypatch.setattr(app_mod, "get_raw_auctions", fake_auctions)
    monkeypatch.setattr(app_mod, "load_leads", lambda limit=1000, offset=0: ([], 0))

    with urllib.request.urlopen(f"{api_server}/api/stats", timeout=5) as r1:
        assert r1.status == 200
        assert "max-age=30" in (r1.headers.get("Cache-Control") or "")
    with urllib.request.urlopen(f"{api_server}/api/v1/stats", timeout=5) as r2:
        assert r2.status == 200
    assert calls["n"] == 1


def test_get_raw_auctions_paginates_past_2000(monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()
    with app_mod._cache_lock:
        app_mod._cache["data"] = None
        app_mod._cache["timestamp"] = 0

    offsets = []

    class FakeResp:
        def __init__(self, rows):
            self._rows = rows
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def read(self):
            return json.dumps(self._rows).encode("utf-8")

    all_rows = [{"id": f"p-{i}"} for i in range(2501)]

    def fake_urlopen(req, timeout=3):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(req.full_url).query)
        off = int(qs["offset"][0])
        limit = int(qs["limit"][0])
        offsets.append(off)
        return FakeResp(all_rows[off : off + limit])

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    data, source = get_raw_auctions()
    assert source == "SUPABASE_LIVE"
    assert len(data) == 2501
    assert offsets == [0, 1000, 2000]


def test_persist_property_update_local_uses_editable_fields(monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    snapshot = tmp_path / "auctions_data.json"
    snapshot.write_text(json.dumps([{"id": "p-edit-1", "review_status": "PENDING"}]), encoding="utf-8")

    ok, err = persist_property_update(
        "p-edit-1",
        "PUBLISHED",
        {"title": "New Title", "reserve": 500000, "bogus_field": "should_not_persist"},
    )
    assert ok is True and err is None
    saved = json.loads(snapshot.read_text(encoding="utf-8"))[0]
    assert saved["property_title"] == "New Title"
    assert saved["reserve_price_inr"] == 500000
    assert "bogus_field" not in saved


def test_scrape_trigger_marks_run_failed_on_dispatch_error(api_server, monkeypatch):
    import backend.app as app_mod

    monkeypatch.setenv("GITHUB_DISPATCH_TOKEN", "ghp_dummy")
    monkeypatch.setenv("GITHUB_REPOSITORY", "rajkrish63/real-state-action")
    monkeypatch.setattr(app_mod, "_create_queued_scrape_run", lambda portal="all", trigger_source="admin_api": "run-fail-1")
    monkeypatch.setattr(app_mod, "_dispatch_github_scrape_workflow", lambda portal="all", run_id="": (False, "HTTP 500"))
    updated = []
    monkeypatch.setattr(app_mod, "_update_scrape_run_status", lambda run_id, status, error_summary=None: updated.append((run_id, status, error_summary)))

    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/scrape/trigger",
        data=json.dumps({"portal": "all"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 502
    assert updated == [("run-fail-1", "failed", "HTTP 500")]


def test_get_client_ip_supports_cidr_trusted_proxies(monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_IPS", "127.0.0.1,172.16.0.0/12")

    class DummyHandler:
        def __init__(self, headers, client_address):
            self.headers = headers
            self.client_address = client_address
        _is_trusted_proxy = staticmethod(ApiRequestHandler._is_trusted_proxy)

    h = DummyHandler({"X-Forwarded-For": "203.0.113.50, 172.18.0.5"}, ("172.18.0.2", 12345))
    assert ApiRequestHandler.get_client_ip(h) == "203.0.113.50"


def test_publication_gate_blocks_camel_case_publication_status(api_server, monkeypatch):
    monkeypatch.setattr("backend.app.persist_property_update", lambda *a, **kw: (True, None))
    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({"id": "prop-camel", "publicationStatus": "PUBLISHED"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 400


def test_cors_wildcard_requires_https_and_no_wildcard_without_origin(api_server, monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "*.vercel.app")
    url = f"{api_server}/api/health"

    # https:// subdomain allowed
    with urllib.request.urlopen(urllib.request.Request(url, headers={"Origin": "https://app.vercel.app"}), timeout=5) as r1:
        assert r1.headers.get("Access-Control-Allow-Origin") == "https://app.vercel.app"

    # http:// subdomain rejected
    with urllib.request.urlopen(urllib.request.Request(url, headers={"Origin": "http://app.vercel.app"}), timeout=5) as r2:
        assert r2.headers.get("Access-Control-Allow-Origin") is None

    # No Origin header -> do NOT emit *.vercel.app
    with urllib.request.urlopen(urllib.request.Request(url), timeout=5) as r3:
        assert r3.headers.get("Access-Control-Allow-Origin") is None


def test_persist_property_update_prefetch_failure_fails_loud_and_no_4xx_trip(monkeypatch):
    import io
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "test-key")
    circuit_breaker.reset()

    def raise_404(req, timeout=4):
        raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, io.BytesIO(b"{}"))

    monkeypatch.setattr(urllib.request, "urlopen", raise_404)
    ok, code = persist_property_update("prop-missing", "PUBLISHED", {"images": ["a.jpg"], "desc": "Details"})
    assert ok is False and code == 404
    assert circuit_breaker._failure_count == 0


def test_scrape_schedule_rejects_float_or_string_interval(api_server, monkeypatch, tmp_path):
    import backend.app as app_mod

    monkeypatch.setattr(app_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(app_mod, "SUPABASE_URL", "")
    monkeypatch.setattr(app_mod, "SUPABASE_KEY", "")
    token = generate_admin_token()

    for bad in ({"interval_hours": 4.5}, {"interval_hours": "8"}):
        req = urllib.request.Request(
            f"{api_server}/api/scrape/schedule",
            data=json.dumps(bad).encode("utf-8"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            method="PATCH",
        )
        with pytest.raises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(req, timeout=5)
        assert exc.value.code == 400


def test_pdf_proxy_rejects_non_pdf_payload(api_server):
    class FakeHtmlHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<html>Not a PDF</html>")
        def log_message(self, *args):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeHtmlHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        token = generate_admin_token()
        proxy_url = f"{api_server}/api/admin/pdf-proxy?url=" + urllib.parse.quote(f"http://127.0.0.1:{port}/bad.pdf")
        req = urllib.request.Request(proxy_url, headers={"Authorization": f"Bearer {token}"})
        with pytest.raises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(req, timeout=5)
        assert exc.value.code == 415
    finally:
        srv.shutdown()


def test_pdf_proxy_buffers_chunked_pdf_magic_header(api_server):
    chunks = [b"   \r\n", b"%PD", b"F-1.4 ", b"Chunked body"]

    class ChunkedPDFHandler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
            for part in chunks:
                self.wfile.write(f"{len(part):x}\r\n".encode("ascii") + part + b"\r\n")
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")

        def log_message(self, *args):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), ChunkedPDFHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        token = generate_admin_token()
        proxy_url = f"{api_server}/api/admin/pdf-proxy?url=" + urllib.parse.quote(f"http://127.0.0.1:{port}/chunked.pdf")
        req = urllib.request.Request(proxy_url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status == 200
            assert resp.read() == b"".join(chunks)
    finally:
        srv.shutdown()


def test_admin_property_update_rejects_invalid_publication_status(api_server, monkeypatch):
    monkeypatch.setattr("backend.app.persist_property_update", lambda *a, **kw: (True, None))
    token = generate_admin_token()
    req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({"id": "prop-invalid-status", "publication_status": "BOGUS_STATUS"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(req, timeout=5)
    assert exc.value.code == 400
    body = json.loads(exc.value.read().decode("utf-8"))
    assert "Invalid publication_status" in body.get("message", "")


def test_hybrid_crypto_roundtrip_and_tamper_rejection():
    from backend.hybrid_crypto import decrypt_hybrid_envelope, encrypt_hybrid_envelope, get_public_key_pem

    pem = get_public_key_pem()
    assert pem.startswith("-----BEGIN PUBLIC KEY-----")

    # Exceeds raw RSA-2048 OAEP byte limit (>190 bytes) to prove hybrid AES-GCM works
    large_payload = {"email": "staff@skandx.com", "notes": "x" * 600}
    envelope = encrypt_hybrid_envelope(large_payload, public_key_pem=pem)
    assert envelope["v"] == 1
    assert decrypt_hybrid_envelope(envelope) == large_payload

    tampered = dict(envelope)
    tampered["ct"] = "A" + tampered["ct"][1:]
    with pytest.raises(Exception):
        decrypt_hybrid_envelope(tampered)


def test_admin_login_with_hybrid_rsa_aes_envelope(api_server, monkeypatch):
    from backend.hybrid_crypto import encrypt_hybrid_envelope

    # There are no built-in credentials, so the test configures its own.
    monkeypatch.setenv("ADMIN_EMAIL", "admin@skandx.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "skandx@admin2026")

    with urllib.request.urlopen(f"{api_server}/api/auth/public-key", timeout=5) as resp:
        assert resp.status == 200
        key_data = json.loads(resp.read().decode("utf-8"))
    pem = key_data["publicKey"]
    assert pem.startswith("-----BEGIN PUBLIC KEY-----")

    admin_email = os.environ["ADMIN_EMAIL"]
    admin_password = os.environ["ADMIN_PASSWORD"]
    envelope = encrypt_hybrid_envelope({"email": admin_email, "password": admin_password}, public_key_pem=pem)

    req = urllib.request.Request(
        f"{api_server}/api/admin/login",
        data=json.dumps({"encryptedPayload": envelope}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
        login_res = json.loads(resp.read().decode("utf-8"))
    assert login_res["status"] == "success"
    assert verify_admin_token(login_res["token"])

    bad_env = dict(envelope, v=99)
    bad_req = urllib.request.Request(
        f"{api_server}/api/admin/login",
        data=json.dumps({"encryptedPayload": bad_env}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(bad_req, timeout=5)
    assert exc.value.code == 400


def test_role_scoped_tokens_and_tamper_rejection():
    from backend.app import parse_admin_token

    staff_tok = generate_admin_token(role="VERIFICATION_OFFICER", email="staff@skandx.com")
    assert verify_admin_token(staff_tok) is True
    claims = parse_admin_token(staff_tok)
    assert claims == {"role": "VERIFICATION_OFFICER", "email": "staff@skandx.com"}

    # Tampering with claims hex must fail HMAC verification
    parts = staff_tok.split("-")
    forged_claims = json.dumps({"r": "SUPER_ADMIN", "e": "staff@skandx.com"}).encode("utf-8").hex()
    tampered_tok = f"{parts[0]}-{parts[1]}-{parts[2]}-{forged_claims}-{parts[4]}"
    assert verify_admin_token(tampered_tok) is False
    assert parse_admin_token(tampered_tok) is None


def test_staff_login_hybrid_and_two_stage_workflow_restrictions(api_server, monkeypatch):
    from backend.hybrid_crypto import encrypt_hybrid_envelope
    from backend.app import parse_admin_token

    monkeypatch.setenv("STAFF_EMAIL", "staff@skandx.com")
    monkeypatch.setenv("STAFF_PASSWORD", "skandx@staff2026")
    # The local staff directory is built from env vars, so rebuild it with the test staff account.
    import backend.app as app_module
    monkeypatch.setattr(app_module, "_in_memory_admin_users", app_module._env_admin_users())
    monkeypatch.setattr("backend.app.SUPABASE_URL", "")
    monkeypatch.setattr("backend.app.SUPABASE_KEY", "")
    monkeypatch.setattr("backend.app.persist_property_update", lambda *a, **kw: (True, None))

    with urllib.request.urlopen(f"{api_server}/api/auth/public-key", timeout=5) as resp:
        pem = json.loads(resp.read().decode("utf-8"))["publicKey"]

    envelope = encrypt_hybrid_envelope({"email": "staff@skandx.com", "password": "skandx@staff2026"}, public_key_pem=pem)
    req = urllib.request.Request(
        f"{api_server}/api/admin/login",
        data=json.dumps({"encryptedPayload": envelope}).encode("utf-8"),
        headers={"Content-Type": "application/json", "X-Forwarded-For": "198.51.100.91"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        assert resp.status == 200
        login_res = json.loads(resp.read().decode("utf-8"))

    staff_token = login_res["token"]
    assert login_res["admin"]["role"] == "VERIFICATION_OFFICER"
    assert parse_admin_token(staff_token)["role"] == "VERIFICATION_OFFICER"

    # 1. Staff CAN send property to Admin (PENDING_ADMIN_APPROVAL)
    send_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({
            "id": "prop-staff-1",
            "publication_status": "PENDING_ADMIN_APPROVAL",
            "review_notes": "Legal & EC verified OK.",
            "verification_dimensions": {
                "source_checked": {"status": "COMPLETED"},
                "auction_details_checked": {"status": "COMPLETED"},
                "legal_title_checked": {"status": "COMPLETED"},
            },
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {staff_token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(send_req, timeout=5) as resp:
        assert resp.status == 200
        body = json.loads(resp.read().decode("utf-8"))
        assert body["verified"] is False

    # 2. Staff CANNOT publish directly (403 Forbidden)
    pub_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({
            "id": "prop-staff-1",
            "publication_status": "PUBLISHED",
            "verification_dimensions": {
                "source_checked": {"status": "COMPLETED"},
                "auction_details_checked": {"status": "COMPLETED"},
            },
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {staff_token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with pytest.raises(urllib.error.HTTPError) as exc:
        urllib.request.urlopen(pub_req, timeout=5)
    assert exc.value.code == 403

    # 3. Staff CANNOT delete properties, trigger scrape, view scrape runs/schedule, or manage admin_users (403)
    for url, method, payload in [
        (f"{api_server}/api/admin/properties?id=prop-staff-1", "DELETE", None),
        (f"{api_server}/api/scrape/trigger", "POST", {"portal": "all"}),
        (f"{api_server}/api/scrape/runs", "GET", None),
        (f"{api_server}/api/scrape/schedule", "GET", None),
        (f"{api_server}/api/admin/users", "GET", None),
    ]:
        r = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8") if payload is not None else None,
            headers={"Authorization": f"Bearer {staff_token}", "Content-Type": "application/json"},
            method=method,
        )
        with pytest.raises(urllib.error.HTTPError) as err:
            urllib.request.urlopen(r, timeout=5)
        assert err.value.code == 403

    # 4. SUPER_ADMIN CAN publish PENDING_ADMIN_APPROVAL -> PUBLISHED and manage /api/admin/users
    admin_token = generate_admin_token(role="SUPER_ADMIN", email="admin@skandx.com")
    admin_pub_req = urllib.request.Request(
        f"{api_server}/api/admin/properties",
        data=json.dumps({
            "id": "prop-staff-1",
            "publication_status": "PUBLISHED",
            "verification_dimensions": {
                "source_checked": {"status": "COMPLETED"},
                "auction_details_checked": {"status": "COMPLETED"},
            },
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(admin_pub_req, timeout=5) as resp:
        assert resp.status == 200
        assert json.loads(resp.read().decode("utf-8"))["verified"] is True

    users_req = urllib.request.Request(
        f"{api_server}/api/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        method="GET",
    )
    with urllib.request.urlopen(users_req, timeout=5) as resp:
        assert resp.status == 200
        users_body = json.loads(resp.read().decode("utf-8"))
        assert users_body["status"] == "success"
        assert isinstance(users_body["users"], list)

    # Duplicate email in POST /api/admin/users returns 409
    dup_req = urllib.request.Request(
        f"{api_server}/api/admin/users",
        data=json.dumps({"email": "staff@skandx.com", "full_name": "Dup Staff", "role": "VERIFICATION_OFFICER"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as dup_err:
        urllib.request.urlopen(dup_req, timeout=5)
    assert dup_err.value.code == 409

    # Deactivating staff in /api/admin/users blocks staff login with 403, then re-activating restores 200
    deact_req = urllib.request.Request(
        f"{api_server}/api/admin/users",
        data=json.dumps({"id": "stf-1", "is_active": False}).encode("utf-8"),
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(deact_req, timeout=5) as resp:
        assert resp.status == 200

    blocked_login = urllib.request.Request(
        f"{api_server}/api/admin/login",
        data=json.dumps({"email": "staff@skandx.com", "password": "skandx@staff2026"}).encode("utf-8"),
        headers={"Content-Type": "application/json", "X-Forwarded-For": "198.51.100.92"},
        method="POST",
    )
    with pytest.raises(urllib.error.HTTPError) as blocked_err:
        urllib.request.urlopen(blocked_login, timeout=5)
    assert blocked_err.value.code == 403

    react_req = urllib.request.Request(
        f"{api_server}/api/admin/users",
        data=json.dumps({"id": "stf-1", "is_active": True}).encode("utf-8"),
        headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(react_req, timeout=5) as resp:
        assert resp.status == 200

















def test_admin_login_has_no_builtin_credentials_in_development(api_server, monkeypatch):
    """With ADMIN_EMAIL/ADMIN_PASSWORD unset, the old dev defaults must not log anyone in."""
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    monkeypatch.delenv("STAFF_EMAIL", raising=False)
    monkeypatch.delenv("STAFF_PASSWORD", raising=False)
    for creds in (
        {"email": "admin@skandx.com", "password": "skandx@admin2026"},
        {"email": "staff@skandx.com", "password": "skandx@staff2026"},
    ):
        req = urllib.request.Request(
            f"{api_server}/api/admin/login",
            data=json.dumps(creds).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-Forwarded-For": "198.51.100.140"},
            method="POST",
        )
        with pytest.raises(urllib.error.HTTPError) as err:
            urllib.request.urlopen(req, timeout=5)
        assert err.value.code == 401
