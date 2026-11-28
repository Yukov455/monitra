"""Rate limit fail-closed / safe-degrade behavior."""

from app.rate_limit import _memory_incr, _rate_limit_key


class _Req:
    def __init__(self, path: str, host: str = "1.2.3.4"):
        self.url = type("U", (), {"path": path})()
        self.client = type("C", (), {"host": host})()


def test_rate_limit_keys_api_and_install():
    assert _rate_limit_key(_Req("/api/v1/orgs")).startswith("rl:api:")
    assert _rate_limit_key(_Req("/i/abc")).startswith("rl:install:")
    assert _rate_limit_key(_Req("/public/agent/install/x")).startswith("rl:install:")
    assert _rate_limit_key(_Req("/health")) is None


def test_memory_incr_counts():
    n1 = _memory_incr("rl:api:test:unit")
    n2 = _memory_incr("rl:api:test:unit")
    assert n2 == n1 + 1
