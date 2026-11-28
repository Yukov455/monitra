"""Unit tests for JWT verification (SEC-005) and auth error sanitization."""

from __future__ import annotations

import time
from unittest.mock import AsyncMock, patch

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from jose import jwt
from jose.utils import base64url_encode

from app import auth as auth_mod
from app.config import settings


def _rsa_keypair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    priv_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_numbers = public_key.public_numbers()

    def _b64int(val: int) -> str:
        raw = val.to_bytes((val.bit_length() + 7) // 8, "big")
        return base64url_encode(raw).decode("ascii")

    jwk = {
        "kty": "RSA",
        "kid": "test-kid",
        "use": "sig",
        "alg": "RS256",
        "n": _b64int(pub_numbers.n),
        "e": _b64int(pub_numbers.e),
    }
    return priv_pem, {"keys": [jwk]}


def _claims(**overrides):
    now = int(time.time())
    data = {
        "sub": "user-1",
        "email": "user@example.com",
        "aud": settings.keycloak_client_id,
        "iss": settings.issuer,
        "iat": now,
        "exp": now + 3600,
    }
    data.update(overrides)
    return data


@pytest.fixture(autouse=True)
def _reset_jwks_cache():
    auth_mod.invalidate_jwks_cache()
    yield
    auth_mod.invalidate_jwks_cache()


@pytest.mark.asyncio
async def test_verify_token_accepts_rs256_with_audience():
    priv_pem, jwks = _rsa_keypair()
    token = jwt.encode(_claims(), priv_pem, algorithm="RS256", headers={"kid": "test-kid"})
    with patch.object(auth_mod, "fetch_jwks", new=AsyncMock(return_value=jwks)):
        claims = await auth_mod.verify_token(token)
    assert claims["sub"] == "user-1"
    assert claims["aud"] == settings.keycloak_client_id


@pytest.mark.asyncio
async def test_verify_token_rejects_hs256_outside_demo():
    assert settings.env.strip().lower() != "demo"
    assert "HS256" not in auth_mod.jwt_algorithms()
    _, jwks = _rsa_keypair()
    # HS256 token must not be accepted even if JWKS lookup returns a key.
    token = jwt.encode(
        _claims(),
        "hmac-secret-key",
        algorithm="HS256",
        headers={"kid": "test-kid"},
    )
    with patch.object(auth_mod, "fetch_jwks", new=AsyncMock(return_value=jwks)):
        with pytest.raises(Exception):
            await auth_mod.verify_token(token)


@pytest.mark.asyncio
async def test_verify_token_rejects_wrong_audience():
    priv_pem, jwks = _rsa_keypair()
    token = jwt.encode(
        _claims(aud="other-client"),
        priv_pem,
        algorithm="RS256",
        headers={"kid": "test-kid"},
    )
    with patch.object(auth_mod, "fetch_jwks", new=AsyncMock(return_value=jwks)):
        with pytest.raises(Exception):
            await auth_mod.verify_token(token)


@pytest.mark.asyncio
async def test_get_current_user_does_not_leak_jwt_error_text():
    creds = type("C", (), {"credentials": "not.a.jwt"})()
    db = AsyncMock()
    with patch.object(
        auth_mod,
        "verify_token",
        new=AsyncMock(side_effect=auth_mod.JWTError("Signature verification failed: secret-xyz")),
    ):
        with pytest.raises(HTTPException) as ei:
            await auth_mod.get_current_user(creds, db)
    assert ei.value.status_code == 401
    assert ei.value.detail == "Invalid token"
    assert "secret-xyz" not in str(ei.value.detail)
    assert "Signature" not in str(ei.value.detail)


def test_jwt_algorithms_rs256_only_by_default():
    assert auth_mod.jwt_algorithms() == ["RS256"]
    assert auth_mod.jwt_decode_options()["verify_aud"] is True
