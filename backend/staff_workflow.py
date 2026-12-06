"""Supabase-backed staff identities and auction workflow."""

from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import json
import re
import urllib.parse
import urllib.request
from uuid import uuid4

if __package__:
    from .auction_fingerprint import generate_asset_fingerprint, generate_auction_event_hash
else:
    from auction_fingerprint import generate_asset_fingerprint, generate_auction_event_hash

ROLE_STAGES = {
    "STAFF": ("acquisition", "verification", "legal"),
    "ACQUISITION_TEAM": ("acquisition",),
    "VERIFICATION_OFFICER": ("verification",),
    "LEGAL_REVIEWER": ("legal",),
}
MANAGED_ROLES = ("SUPER_ADMIN", *ROLE_STAGES)
ACCOUNT_FIELDS = "id,email,full_name,role,is_active,created_at"

CHECKLIST_STAGES = {
    "source_checked": "acquisition",
    "auction_details_checked": "verification",
    "documents_reviewed": "legal",
    "ec_reviewed": "legal",
    "revenue_records_reviewed": "legal",
    "physical_inspection_completed": "verification",
    "possession_assessed": "verification",
    "legal_review_completed": "legal",
}


def current_verification_dimensions(row):
    checks = row.get("verification_dimensions") or {}
    revision = row.get("staff_revision", 0)
    return {
        key: item for key, item in checks.items()
        if isinstance(item, dict) and item.get("staff_revision", revision) == revision
    } if isinstance(checks, dict) else {}


CORRECTION_FIELDS = {"property_title", "village_or_locality", "reserve_price_inr", "emd_amount_inr", "source_pdf_url"}


def validate_property_correction(fields, reason):
    if not isinstance(fields, dict) or not fields or fields.keys() - CORRECTION_FIELDS:
        raise ValueError("Choose at least one editable property field.")
    if not isinstance(reason, str) or not reason.strip() or len(reason) > 4000:
        raise ValueError("Enter a correction reason up to 4,000 characters.")
    cleaned = {}
    for field, value in fields.items():
        if field in ("reserve_price_inr", "emd_amount_inr"):
            try:
                amount = Decimal(str(value))
                if not amount.is_finite() or not 0 <= amount < 10**12 or amount.as_tuple().exponent < -2:
                    raise InvalidOperation
                cleaned[field] = str(amount)
            except InvalidOperation:
                raise ValueError("Enter a valid INR amount with at most two decimal places.") from None
            continue
        if not isinstance(value, str) or not value.strip() or len(value) > (2000 if field == "source_pdf_url" else 240):
            raise ValueError(f"Enter a valid {field.replace('_', ' ')}.")
        value = value.strip()
        if field == "source_pdf_url":
            url = urllib.parse.urlsplit(value)
            if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password:
                raise ValueError("Enter an HTTP or HTTPS notice URL.")
        cleaned[field] = value
    return cleaned, reason.strip()


class StaffWorkflow:
    def __init__(self, url, key):
        self.url = url
        self.key = key

    def request(self, path, body=None, token=None, *, method=None, prefer="return=representation", actor=None):
        if not self.url or not self.key:
            raise ValueError("Staff workflow requires Supabase configuration.")
        request = urllib.request.Request(
            self.url + path,
            data=json.dumps(body).encode() if body is not None else None,
            method=method,
            headers={"apikey": self.key, "Authorization": f"Bearer {token or self.key}",
                     "Content-Type": "application/json", "Prefer": prefer},
        )
        if actor:
            request.add_header("X-SKANDX-Actor", actor)
        with urllib.request.urlopen(request, timeout=8) as response:
            if method == "HEAD" and prefer == "count=exact":
                total = response.headers.get("Content-Range", "").rpartition("/")[2]
                if not total.isdecimal():
                    raise ValueError("Could not count pending candidates.")
                return int(total)
            return json.load(response)

    def save_checklist_item(self, property_id, revision, item, status, notes, actor, allow_published):
        if type(revision) is not int or not 0 <= revision < 2**31:
            raise ValueError("Reload the property to get its current revision.")
        if item not in CHECKLIST_STAGES or status not in ("PENDING", "COMPLETED", "FLAGGED"):
            raise ValueError("Choose a checklist item and a valid status.")
        if not isinstance(notes, str) or len(notes) > 4000:
            raise ValueError("Keep evidence notes under 4,000 characters.")
        notes = notes.strip()
        if status != "PENDING" and not notes:
            raise ValueError("Describe the evidence or issue before saving this check.")
        path = "/rest/v1/auction_properties?"
        filters = {
            "id": f"eq.{property_id}", "staff_revision": f"eq.{revision}",
            "publication_status": "in.(PENDING_ADMIN_APPROVAL,PUBLISHED)" if allow_published else "eq.PENDING_ADMIN_APPROVAL",
        }
        rows = self.request(path + urllib.parse.urlencode({
            **filters, "select": "verification_dimensions", "limit": 1,
        }))
        if not rows:
            return None
        previous = rows[0]["verification_dimensions"]
        updated = {**previous, item: {
            "status": status, "notes": notes, "reviewed_by": actor,
            "reviewed_at": datetime.now(timezone.utc).isoformat(), "staff_revision": revision,
        }}
        # Compare the saved JSON and review revision so parallel edits cannot overwrite each other.
        saved = self.request(path + urllib.parse.urlencode({
            **filters, "verification_dimensions": "eq." + json.dumps(previous, separators=(",", ":")),
            "select": "verification_dimensions,staff_revision",
        }), {"verification_dimensions": updated}, method="PATCH", actor=actor)
        return current_verification_dimensions(saved[0]) if saved else None

    def identity(self, token):
        if not token or not self.url or not self.key:
            return None
        try:
            user = self.request("/auth/v1/user", token=token)
            if not user.get("id"):
                return None
            query = urllib.parse.urlencode({
                "auth_user_id": f"eq.{user['id']}", "is_active": "eq.true",
                "select": "id,email,full_name,role", "limit": "1",
            })
            accounts = self.request("/rest/v1/admin_users?" + query)
            if accounts and accounts[0]["role"] in MANAGED_ROLES:
                return accounts[0]
        except (ValueError, OSError):
            return None
        return None

    def list_accounts(self, offset):
        query = urllib.parse.urlencode({
            "auth_user_id": "not.is.null", "role": f"in.({','.join(MANAGED_ROLES)})",
            "select": ACCOUNT_FIELDS, "order": "full_name.asc,id.asc", "limit": 26, "offset": offset,
        })
        rows = self.request("/rest/v1/admin_users?" + query)
        return {"accounts": rows[:25], "has_more": len(rows) > 25}

    def invite_account(self, body, actor, redirect):
        email, name, role = body.get("email"), body.get("name"), body.get("role")
        if not isinstance(email, str) or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email.strip()) or len(email) > 254:
            raise ValueError("Enter a valid staff email address.")
        if not isinstance(name, str) or not name.strip() or len(name) > 120 or role not in MANAGED_ROLES:
            raise ValueError("Enter a staff name and select a supported role.")
        email = email.strip().lower()
        redirect_url = urllib.parse.urlsplit(redirect)
        params = urllib.parse.parse_qs(redirect_url.query)
        if not redirect_url.hostname or redirect_url.username or redirect_url.password or redirect_url.fragment or (
            redirect_url.scheme != "https" and not (
                redirect_url.scheme == "http" and redirect_url.hostname in ("localhost", "127.0.0.1")
            )
        ) or params.get("staff_invite") != ["1"]:
            raise ValueError("Configure the staff invite redirect URL before sending invitations.")
        query = urllib.parse.urlencode({"email": f"eq.{email}", "select": "id", "limit": 1})
        if self.request("/rest/v1/admin_users?" + query):
            raise ValueError("A staff record already exists for that email. Use its existing account or link it in Supabase.")
        query = urllib.parse.urlencode({"redirect_to": redirect})
        invited = self.request("/auth/v1/invite?" + query, {"email": email})
        if not invited.get("id"):
            raise RuntimeError("Supabase did not confirm an invitation.")
        try:
            rows = self.request("/rest/v1/admin_users?select=" + ACCOUNT_FIELDS, {
                "email": email, "full_name": name.strip(), "role": role,
                "auth_user_id": invited["id"], "is_active": True,
            }, actor=actor)
            return rows[0]
        except (ValueError, OSError, IndexError) as error:
            raise RuntimeError("The invitation was sent, but staff access could not be linked. Link the account in Supabase before they sign in.") from error

    def change_access(self, body, actor, caller_id):
        account_id, role, active = body.get("id"), body.get("role"), body.get("active")
        if not isinstance(account_id, str) or not account_id or len(account_id) > 128 or (
            role not in MANAGED_ROLES or type(active) is not bool
        ):
            raise ValueError("Choose a staff account, supported role, and access status.")
        if account_id == caller_id and (role != "SUPER_ADMIN" or not active):
            raise ValueError("You cannot remove your own super-admin access.")
        query = urllib.parse.urlencode({
            "id": f"eq.{account_id}", "auth_user_id": "not.is.null",
            "role": f"in.({','.join(MANAGED_ROLES)})", "select": ACCOUNT_FIELDS,
        })
        rows = self.request("/rest/v1/admin_users?" + query, {
            "role": role, "is_active": active, "updated_at": datetime.now().astimezone().isoformat(),
        }, method="PATCH", actor=actor)
        return rows[0] if rows else None

    def login(self, email, password):
        if not email or not password or not self.url or not self.key:
            return None
        try:
            session = self.request("/auth/v1/token?grant_type=password", {
                "email": email, "password": password,
            })
            token = session.get("access_token")
            account = self.identity(token)
            if account:
                return {"status": "success", "token": token, "admin": {
                    "name": account["full_name"], "email": account["email"], "role": account["role"],
                }}
        except (ValueError, OSError):
            return None
        return None

    def prepare_acquisition(self, body, *, structured=False):
        fields = {}
        for field in ("property_title", "bank_name", "village_or_locality", "district", "state",
                      "asset_reference", "auction_date"):
            value = body.get(field)
            if not isinstance(value, str) or not value.strip() or len(value) > 2000:
                raise ValueError(f"Enter a valid {field.replace('_', ' ')}.")
            fields[field] = value.strip()
        link_fields = ("source_pdf_url", "source_listing_url") if structured else ("source_pdf_url",)
        for field in link_fields:
            value = body.get(field, "")
            if not isinstance(value, str) or len(value) > 2000:
                raise ValueError("Enter a valid source URL.")
            value = value.strip()
            if value:
                url = urllib.parse.urlsplit(value)
                if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password:
                    raise ValueError("Enter an HTTP or HTTPS source URL.")
                fields[field] = value
        if not any(field in fields for field in link_fields):
            raise ValueError("Enter a notice PDF URL or an original listing URL." if structured else "Enter a notice PDF URL.")
        date = datetime.fromisoformat(fields["auction_date"])
        if date.tzinfo is None:
            raise ValueError("Auction date must include its time zone.")
        fields["auction_date"] = date.isoformat()
        for field in ("reserve_price_inr", "emd_amount_inr"):
            try:
                amount = Decimal(str(body.get(field)))
                if not amount.is_finite() or not 0 <= amount < 10**12 or amount.as_tuple().exponent < -2:
                    raise InvalidOperation
            except InvalidOperation:
                raise ValueError(f"Enter a valid {field.replace('_', ' ')}.") from None
            fields[field] = str(amount)
        reference = fields.pop("asset_reference")
        fingerprint = generate_asset_fingerprint(fields["bank_name"], fields["district"], [reference])
        property_id = str(uuid4())
        fields.update(id=property_id, slug=f"auction-{property_id}", source_portal="Manual staff entry",
                      patta_or_door_no=reference, asset_fingerprint=fingerprint,
                      auction_event_hash=generate_auction_event_hash(fingerprint, fields["auction_date"]),
                      review_status="PENDING_REVIEW", publication_status="PENDING_ADMIN_APPROVAL")
        return fields

    def acquire(self, body):
        return self.request("/rest/v1/auction_properties", self.prepare_acquisition(body))[0]
