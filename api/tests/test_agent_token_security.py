"""Install store + agent token hash security helpers."""

from app.agent_token_hash import hash_agent_token, verify_agent_token_hash


def test_hash_agent_token_uses_pepper(monkeypatch):
    import app.agent_token_hash as mod

    monkeypatch.setattr(mod.settings, "agent_token_pepper", "pepper-secret-32-bytes!!!!!!!!")
    monkeypatch.setattr(mod.settings, "ingest_aes_key", "other")
    a = hash_agent_token("mag_testtoken")
    b = hash_agent_token("mag_testtoken")
    assert a == b
    assert len(a) == 64
    # Different from plain SHA256
    import hashlib

    assert a != hashlib.sha256(b"mag_testtoken").hexdigest()


def test_verify_accepts_legacy_sha256(monkeypatch):
    import hashlib

    import app.agent_token_hash as mod

    monkeypatch.setattr(mod.settings, "agent_token_pepper", "pepper-secret-32-bytes!!!!!!!!")
    monkeypatch.setattr(mod.settings, "ingest_aes_key", "other")
    raw = "mag_legacy"
    legacy = hashlib.sha256(raw.encode()).hexdigest()
    assert verify_agent_token_hash(raw, legacy)
    assert verify_agent_token_hash(raw, hash_agent_token(raw))
