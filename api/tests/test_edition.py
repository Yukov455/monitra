from app.config import settings
from app.edition import edition_payload


def test_edition_is_community():
    assert settings.edition == "community"


def test_edition_payload_shape():
    payload = edition_payload()
    assert payload["edition"] == "community"
    assert payload["upgrade_url"]


def test_plan_route_mounted():
    from app.main import app

    paths = {getattr(r, "path", "") for r in app.routes}
    sub = next(r for r in app.routes if getattr(r, "path", "") == "/api/v1")
    sub_paths = {getattr(r, "path", "") for r in sub.app.routes}
    assert "/orgs/{org_id}/plan" in sub_paths
    assert "/api/v1" in paths


async def test_effective_limits_ignore_overrides():
    from types import SimpleNamespace
    from uuid import uuid4

    from app.plan_service import effective_limits
    from app.plans import PlanId, limits_for

    org = SimpleNamespace(id=uuid4(), plan="business")
    limits = await effective_limits(None, org)
    assert limits == limits_for(PlanId.starter)
