"""
Hybrid RSA-OAEP (SHA-256) + AES-256-GCM encryption utilities.
Used to encrypt sensitive payloads (e.g. admin/staff credentials, PII envelopes)
with a per-message AES-256-GCM key wrapped by the server's RSA-2048 public key.
"""

import base64
import json
import os
import threading
from typing import Any, Optional

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

HYBRID_ALG = "RSA-OAEP-256+AES-256-GCM"

_key_lock = threading.Lock()
_cached_private_key = None


def _get_private_key():
    """Return configured RSA private key or generate an ephemeral dev keypair."""
    global _cached_private_key
    with _key_lock:
        if _cached_private_key is not None:
            return _cached_private_key

        pem_raw = os.getenv("RSA_PRIVATE_KEY_PEM", "").strip()
        env_name = os.getenv("ENVIRONMENT", "development").lower()

        if pem_raw:
            pem_bytes = pem_raw.replace("\\n", "\n").encode("utf-8")
            _cached_private_key = serialization.load_pem_private_key(pem_bytes, password=None)
            return _cached_private_key

        if env_name in ("staging", "production"):
            raise RuntimeError("RSA_PRIVATE_KEY_PEM must be configured in staging and production.")

        _cached_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        return _cached_private_key


def get_public_key_pem() -> str:
    """Return the server's RSA public key in SPKI PEM format."""
    pub = _get_private_key().public_key()
    return pub.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")


def encrypt_hybrid_envelope(payload: Any, public_key_pem: Optional[str] = None) -> dict:
    """Encrypt a JSON-serializable payload using Hybrid RSA-OAEP-256 + AES-256-GCM."""
    pub_key = (
        serialization.load_pem_public_key(public_key_pem.encode("utf-8"))
        if public_key_pem
        else _get_private_key().public_key()
    )
    aes_key = AESGCM.generate_key(bit_length=256)
    iv = os.urandom(12)
    plaintext = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ciphertext = AESGCM(aes_key).encrypt(iv, plaintext, None)
    encrypted_key = pub_key.encrypt(
        aes_key,
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA256()),
            algorithm=hashes.SHA256(),
            label=None,
        ),
    )
    return {
        "v": 1,
        "alg": HYBRID_ALG,
        "ek": base64.b64encode(encrypted_key).decode("ascii"),
        "iv": base64.b64encode(iv).decode("ascii"),
        "ct": base64.b64encode(ciphertext).decode("ascii"),
    }


def decrypt_hybrid_envelope(envelope: dict) -> Any:
    """Decrypt a v1 Hybrid RSA-OAEP-256 + AES-256-GCM envelope and parse JSON."""
    if not isinstance(envelope, dict) or envelope.get("v") != 1:
        raise ValueError("Invalid hybrid encryption envelope version.")

    try:
        encrypted_key = base64.b64decode(str(envelope["ek"]), validate=True)
        iv = base64.b64decode(str(envelope["iv"]), validate=True)
        ciphertext = base64.b64decode(str(envelope["ct"]), validate=True)
    except Exception as exc:
        raise ValueError("Invalid base64 encoding in hybrid envelope.") from exc

    if len(iv) != 12:
        raise ValueError("Invalid AES-GCM nonce length.")

    aes_key = _get_private_key().decrypt(
        encrypted_key,
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA256()),
            algorithm=hashes.SHA256(),
            label=None,
        ),
    )
    plaintext = AESGCM(aes_key).decrypt(iv, ciphertext, None)
    return json.loads(plaintext.decode("utf-8"))
