# ADR 0001: SQL migrations under `migrations/postgres`

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

Monitra needs ordered schema changes for PostgreSQL/TimescaleDB across local compose, staging, and production. The API uses SQLAlchemy models, and an Alembic tree exists under `api/alembic/` with `api/alembic.ini`.

## Decision

**Canonical migrations are numbered SQL files in [`migrations/postgres/`](../../migrations/postgres/).** They are applied by the compose `migrate` service / `make migrate`.

The Alembic config and stub (`env.py`, `script.py.mako`) are **non-canonical** helpers for optional local experimentation. Deploy and CI must not assume `alembic upgrade head` has been run. Comments in `alembic.ini` state that SQL under `/migrations/postgres` is the source of truth.

## Consequences

- New schema changes: add the next numbered `NNN_*.sql` file; keep SQLAlchemy models in sync manually.
- Do not introduce a second parallel history in Alembic without an explicit follow-up ADR to switch tooling.
- Rollback/drill scripts should target the SQL migration path used in production.
