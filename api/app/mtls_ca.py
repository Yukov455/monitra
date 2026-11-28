"""Internal CA helpers for agent mTLS (Module 5)."""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import logging
import secrets
from uuid import UUID

from cryptography import x509
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

logger = logging.getLogger(__name__)

_DEV_CA_KEY = "monitra-dev-ca-key-change-me!!"
_ENCRYPT_PREFIX = b"enc:v1:"


class MtlsCaError(Exception):
    """Raised when CA material cannot be loaded or certificates cannot be issued."""


def resolve_ca_master_key_raw() -> tuple[str, str]:
    """Return (key_material, source_label)."""
    ca = (settings.ca_master_key or "").strip()
    if ca:
        return ca, "CA_MASTER_KEY"
    ingest = (settings.ingest_aes_key or "").strip()
    if ingest:
        return ingest, "INGEST_AES_KEY"
    return _DEV_CA_KEY, "dev_default"


def ca_master_key_bytes() -> bytes:
    raw, _ = resolve_ca_master_key_raw()
    return hashlib.sha256(raw.encode()).digest()


def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(ca_master_key_bytes())
    return Fernet(key)


def encrypt_ca_private_key(key_pem: bytes) -> bytes:
    return _ENCRYPT_PREFIX + _fernet().encrypt(key_pem)


def decrypt_ca_private_key(blob: bytes) -> bytes:
    if blob.startswith(_ENCRYPT_PREFIX):
        payload = blob[len(_ENCRYPT_PREFIX) :]
        return _fernet().decrypt(payload)
    # Legacy: plain PEM stored before encryption was implemented
    if blob.startswith(b"-----BEGIN"):
        logger.warning("CA private key stored as plain PEM; re-encrypt on next CA rotation")
        return blob
    try:
        return _fernet().decrypt(blob)
    except InvalidToken as exc:
        raise MtlsCaError(
            "Cannot decrypt CA private key; check CA_MASTER_KEY / INGEST_AES_KEY"
        ) from exc


def require_encryption_key_for_issuance() -> None:
    """Fail issuance in production when only dev default is available."""
    _, source = resolve_ca_master_key_raw()
    if settings.env == "production" and source == "dev_default":
        raise MtlsCaError(
            "Set CA_MASTER_KEY or INGEST_AES_KEY before issuing agent mTLS certificates"
        )


def generate_ca_pair() -> tuple[bytes, bytes]:
    key = rsa.generate_private_key(public_exponent=65537, key_size=4096)
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Monitra"),
            x509.NameAttribute(NameOID.COMMON_NAME, "Monitra Internal CA"),
        ]
    )
    now = dt.datetime.now(dt.UTC)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + dt.timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .sign(key, hashes.SHA256())
    )
    cert_pem = cert.public_bytes(serialization.Encoding.PEM)
    key_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    return cert_pem, key_pem


def _cert_pem_bytes(value: str | bytes) -> bytes:
    if isinstance(value, bytes):
        return value
    return value.encode()


def _key_blob_bytes(value: bytes | memoryview) -> bytes:
    if isinstance(value, memoryview):
        return value.tobytes()
    return bytes(value)


async def ensure_active_ca(db: AsyncSession) -> tuple[bytes, bytes]:
    """Load or create active CA. Does not commit (caller owns transaction)."""
    require_encryption_key_for_issuance()
    row = await db.execute(
        text(
            """
            SELECT ca_cert_pem, ca_key_encrypted FROM monitra_ca_keys
            WHERE is_active = TRUE ORDER BY created_at DESC LIMIT 1
            """
        )
    )
    r = row.first()
    if r:
        cert_pem = _cert_pem_bytes(r[0])
        key_pem = decrypt_ca_private_key(_key_blob_bytes(r[1]))
        return cert_pem, key_pem

    cert_pem, key_pem = generate_ca_pair()
    now = dt.datetime.now(dt.UTC)
    encrypted_key = encrypt_ca_private_key(key_pem)
    await db.execute(
        text(
            """
            INSERT INTO monitra_ca_keys (name, ca_cert_pem, ca_key_encrypted, not_before, not_after)
            VALUES ('default', :cert, :key, :nb, :na)
            """
        ),
        {
            "cert": cert_pem.decode(),
            "key": encrypted_key,
            "nb": now,
            "na": now + dt.timedelta(days=3650),
        },
    )
    return cert_pem, key_pem


async def issue_agent_certificate(
    db: AsyncSession,
    *,
    org_id: UUID,
    agent_token_id: UUID,
    common_name: str,
) -> tuple[str, str, str]:
    """Issue client cert. Returns (cert_pem, key_pem, ca_cert_pem). No commit."""
    ca_cert_pem, ca_key_pem = await ensure_active_ca(db)
    ca_cert = x509.load_pem_x509_certificate(ca_cert_pem)
    ca_key = serialization.load_pem_private_key(ca_key_pem, password=None)

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    serial = secrets.token_hex(8)
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, common_name)])
    now = dt.datetime.now(dt.UTC)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(ca_cert.subject)
        .public_key(key.public_key())
        .serial_number(int(serial, 16))
        .not_valid_before(now)
        .not_valid_after(now + dt.timedelta(days=365))
        .add_extension(
            x509.SubjectAlternativeName([x509.DNSName(common_name)]),
            critical=False,
        )
        .sign(ca_key, hashes.SHA256())
    )
    cert_pem = cert.public_bytes(serialization.Encoding.PEM).decode()
    key_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    ca_str = ca_cert_pem.decode() if isinstance(ca_cert_pem, bytes) else str(ca_cert_pem)

    await db.execute(
        text(
            """
            INSERT INTO agent_mtls_certificates (
                org_id, agent_token_id, serial_number, common_name,
                cert_pem, expires_at
            )
            VALUES (:org_id, :token_id, :serial, :cn, :cert, :na)
            """
        ),
        {
            "org_id": org_id,
            "token_id": agent_token_id,
            "serial": serial,
            "cn": common_name,
            "cert": cert_pem,
            "na": now + dt.timedelta(days=365),
        },
    )
    await db.execute(
        text(
            """
            UPDATE agent_tokens SET mtls_required = TRUE
            WHERE id = :id AND org_id = :org_id
            """
        ),
        {"id": agent_token_id, "org_id": org_id},
    )
    return cert_pem, key_pem, ca_str
