import pytest

from app.config import Settings
from app.mtls_ca import (
    MtlsCaError,
    decrypt_ca_private_key,
    encrypt_ca_private_key,
    require_encryption_key_for_issuance,
)


def test_resolve_key_prefers_ca_master_key(monkeypatch):
    import app.mtls_ca as mtls_mod

    monkeypatch.setattr(mtls_mod.settings, "ca_master_key", "primary-secret")
    monkeypatch.setattr(mtls_mod.settings, "ingest_aes_key", "fallback-secret")
    raw, source = mtls_mod.resolve_ca_master_key_raw()
    assert raw == "primary-secret"
    assert source == "CA_MASTER_KEY"


def test_resolve_key_falls_back_to_ingest(monkeypatch):
    import app.mtls_ca as mtls_mod

    monkeypatch.setattr(mtls_mod.settings, "ca_master_key", "")
    monkeypatch.setattr(mtls_mod.settings, "ingest_aes_key", "ingest-only-key-32bytes!!!!")
    raw, source = mtls_mod.resolve_ca_master_key_raw()
    assert raw == "ingest-only-key-32bytes!!!!"
    assert source == "INGEST_AES_KEY"


def test_encrypt_decrypt_roundtrip():
    pem = b"-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n"
    encrypted = encrypt_ca_private_key(pem)
    assert encrypted.startswith(b"enc:v1:")
    assert decrypt_ca_private_key(encrypted) == pem


def test_legacy_plain_key_fallback():
    pem = b"-----BEGIN PRIVATE KEY-----\nLEGACY\n-----END PRIVATE KEY-----\n"
    assert decrypt_ca_private_key(pem) == pem


def test_production_without_keys_blocks_issuance(monkeypatch):
    # Production requires a non-default INGEST_AES_KEY
    # before CA fallback warnings are evaluated — do not clear ingest here.
    monkeypatch.setenv("ENV", "production")
    monkeypatch.setenv("CA_MASTER_KEY", "")
    monkeypatch.setenv("INGEST_AES_KEY", "test-prod-ingest-key-32bytes!!!!")
    s = Settings()
    warnings = s.validate_secrets_at_startup()
    assert any("CA_MASTER_KEY" in w for w in warnings)

    # Issuance still blocked when neither CA nor ingest key is available at runtime
    import app.mtls_ca as mtls_mod

    monkeypatch.setattr(mtls_mod.settings, "env", "production")
    monkeypatch.setattr(mtls_mod.settings, "ca_master_key", "")
    monkeypatch.setattr(mtls_mod.settings, "ingest_aes_key", "")
    with pytest.raises(MtlsCaError):
        require_encryption_key_for_issuance()


def test_startup_warnings_use_ingest_fallback(monkeypatch):
    monkeypatch.delenv("CA_MASTER_KEY", raising=False)
    s = Settings(ca_master_key="", ingest_aes_key="my-ingest-key-32bytes!!!!!!")
    warnings = s.validate_secrets_at_startup()
    assert len(warnings) == 1
    assert "INGEST_AES_KEY" in warnings[0]
