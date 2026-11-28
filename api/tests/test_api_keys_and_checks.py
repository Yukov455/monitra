"""Additional tests for new modules."""

from app.api_key_auth import hash_api_key, verify_api_key
from app.models import CheckType


def test_bcrypt_api_key_roundtrip():
    raw = "mnt_test_secret_key_value"
    stored = hash_api_key(raw)
    assert stored.startswith("$2")
    assert verify_api_key(raw, stored)
    assert not verify_api_key("wrong", stored)


def test_legacy_sha256_api_key():
    import hashlib

    raw = "mnt_legacy"
    legacy = hashlib.sha256(raw.encode()).hexdigest()
    assert verify_api_key(raw, legacy)


def test_check_types_dns_ssl():
    assert CheckType.dns.value == "dns"
    assert CheckType.ssl.value == "ssl"
