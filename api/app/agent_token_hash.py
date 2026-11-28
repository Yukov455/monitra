"""Agent token hashing (peppered HMAC-SHA256 with legacy SHA256 fallback)."""

from __future__ import annotations

import hashlib
import hmac

from app.config import settings

DEV_DEFAULT_INGEST_KEY = "monitra-dev-ingest-key-32bytes!!"


def agent_token_pepper() -> str:
    pepper = (settings.agent_token_pepper or settings.ingest_aes_key or "").strip()
    return pepper


def hash_agent_token(raw: str) -> str:
    pepper = agent_token_pepper()
    if pepper and pepper != DEV_DEFAULT_INGEST_KEY:
        return hmac.new(pepper.encode(), raw.encode(), hashlib.sha256).hexdigest()
    return hashlib.sha256(raw.encode()).hexdigest()


def verify_agent_token_hash(raw: str, stored_hash: str) -> bool:
    if hmac.compare_digest(hash_agent_token(raw), stored_hash):
        return True
    legacy = hashlib.sha256(raw.encode()).hexdigest()
    return hmac.compare_digest(legacy, stored_hash)
