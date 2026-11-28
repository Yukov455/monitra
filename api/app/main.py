import asyncio
import logging
from contextlib import asynccontextmanager

import sentry_sdk
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

from app.config import settings
from app.database import get_db
from app.edition import edition_payload
from app.metrics import setup_instrumentator
from app.rate_limit import RateLimitMiddleware
from app.routers import (
    access,
    admin,
    agent_public,
    agents,
    alert_contacts,
    alerts,
    api_keys,
    audit_events,
    auth,
    checks,
    devices,
    heartbeat,
    incidents,
    integrations,
    inventory_import,
    invites_public,
    logs,
    maintenance,
    members,
    notifications_router,
    orgs,
    plan,
    racks,
    status_pages,
    support,
    tasks,
    telemetry,
)
from app.routers.agent_public import public_install_script

logger = logging.getLogger(__name__)

_IS_PRODUCTION = settings.env.strip().lower() == "production"

if settings.sentry_dsn.strip():
    sentry_sdk.init(
        dsn=settings.sentry_dsn.strip(),
        environment=settings.env,
        traces_sample_rate=settings.sentry_traces_sample_rate,
        integrations=[
            StarletteIntegration(transaction_style="endpoint"),
            FastApiIntegration(transaction_style="endpoint"),
        ],
        send_default_pii=False,
    )
    logger.info("GlitchTip/Sentry initialized (env=%s)", settings.env)


async def _sla_check_loop() -> None:
    from app.database import async_session
    from app.task_service import check_sla_breaches

    while True:
        try:
            async with async_session() as db:
                count = await check_sla_breaches(db)
                if count:
                    await db.commit()
                    logger.info("SLA breaches logged: %s", count)
        except Exception:
            logger.exception("SLA check loop error")
        await asyncio.sleep(300)


@asynccontextmanager
async def lifespan(app: FastAPI):
    for msg in settings.validate_secrets_at_startup():
        logger.warning(msg)
    try:
        from app.database import async_session
        from app.plan_catalog import ensure_plan_definitions_seeded

        async with async_session() as db:
            await ensure_plan_definitions_seeded(db)
    except Exception:
        logger.exception("Failed to load plan_definitions cache")
    sla_task = asyncio.create_task(_sla_check_loop())
    from app.push_listener import push_listener_loop

    push_task = asyncio.create_task(push_listener_loop())
    yield
    for task in (sla_task, push_task):
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Monitra API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if _IS_PRODUCTION else "/api/docs",
    redoc_url=None if _IS_PRODUCTION else "/api/redoc",
    openapi_url=None if _IS_PRODUCTION else "/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)


@app.exception_handler(Exception)
async def sanitize_unhandled_exceptions(request: Request, exc: Exception):
    """Avoid leaking stack traces / internals to clients in production."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    if _IS_PRODUCTION:
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error"},
        )
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc) or "Internal server error"},
    )


api = FastAPI()
api.include_router(auth.router)
api.include_router(admin.router)
api.include_router(orgs.router)
api.include_router(plan.router)
api.include_router(checks.router)
api.include_router(devices.router)
api.include_router(heartbeat.router)
api.include_router(incidents.router)
api.include_router(alerts.router)
api.include_router(alert_contacts.router)
api.include_router(api_keys.router)
api.include_router(logs.router)
api.include_router(racks.router)
api.include_router(inventory_import.router)
api.include_router(status_pages.router)
api.include_router(status_pages.public_router)
api.include_router(integrations.router)
api.include_router(maintenance.router)
api.include_router(members.router)
api.include_router(invites_public.router)
api.include_router(audit_events.router)
api.include_router(support.router)
api.include_router(notifications_router.router)
api.include_router(tasks.router)
api.include_router(access.router)
api.include_router(agents.router)
api.include_router(agent_public.router)
api.include_router(telemetry.router)


setup_instrumentator(app)
app.mount("/api/v1", api)


@app.get("/i/{install_key}", response_class=PlainTextResponse)
async def short_agent_install(install_key: str, db=Depends(get_db)):
    return await public_install_script(install_key, db)


@app.get("/health")
async def health():
    return {"status": "ok", **edition_payload()}


@app.get("/api/health")
async def api_health():
    return {"status": "ok", "service": "monitra-api", **edition_payload()}
