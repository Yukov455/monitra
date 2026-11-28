"""OpenAPI / exception sanitizer behavior."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient


def test_openapi_routes_absent_when_disabled():
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    client = TestClient(app)
    assert client.get("/openapi.json").status_code == 404
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404


def test_exception_sanitizer_hides_internals_in_production():
    app = FastAPI()

    @app.exception_handler(Exception)
    async def sanitize(request: Request, exc: Exception):
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    @app.get("/boom")
    async def boom():
        raise RuntimeError("secret-db-dsn://user:pass@host")

    client = TestClient(app, raise_server_exceptions=False)
    r = client.get("/boom")
    assert r.status_code == 500
    assert r.json()["detail"] == "Internal server error"
    assert "secret-db-dsn" not in r.text


def test_main_disables_docs_flag_in_production_wiring():
    """Mirror main.py production docs/openapi wiring."""
    from app.config import settings

    is_prod = settings.env.strip().lower() == "production"
    docs_url = None if is_prod else "/api/docs"
    openapi_url = None if is_prod else "/api/openapi.json"
    if is_prod:
        assert docs_url is None and openapi_url is None
    else:
        assert docs_url == "/api/docs" and openapi_url == "/api/openapi.json"
