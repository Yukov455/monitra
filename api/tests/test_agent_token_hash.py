from app.agent_token_hash import DEV_DEFAULT_INGEST_KEY, hash_agent_token, verify_agent_token_hash


def test_hash_legacy_without_pepper(monkeypatch):
    monkeypatch.setattr("app.agent_token_hash.settings.ingest_aes_key", DEV_DEFAULT_INGEST_KEY)
    monkeypatch.setattr("app.agent_token_hash.settings.agent_token_pepper", "")
    raw = "mag_test_token_value"
    h = hash_agent_token(raw)
    assert verify_agent_token_hash(raw, h)


def test_hash_peppered(monkeypatch):
    monkeypatch.setattr(
        "app.agent_token_hash.settings.ingest_aes_key", "production-pepper-key-32bytes!!"
    )
    monkeypatch.setattr("app.agent_token_hash.settings.agent_token_pepper", "")
    raw = "mag_peppered_token"
    h = hash_agent_token(raw)
    assert len(h) == 64
    assert verify_agent_token_hash(raw, h)


def test_verify_legacy_fallback(monkeypatch):
    import hashlib

    monkeypatch.setattr(
        "app.agent_token_hash.settings.ingest_aes_key", "production-pepper-key-32bytes!!"
    )
    raw = "mag_legacy"
    legacy = hashlib.sha256(raw.encode()).hexdigest()
    assert verify_agent_token_hash(raw, legacy)
