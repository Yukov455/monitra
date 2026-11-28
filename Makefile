.PHONY: up down migrate logs build seed seed-telemetry lint test demo demo-dev env prod-up prod-npm prod-legacy

COMPOSE := docker compose -f deploy/docker-compose.yml
COMPOSE_DEMO := docker compose -f deploy/docker-compose.demo.yml
COMPOSE_PROD := docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.prod.yml
COMPOSE_NPM := docker compose -f deploy/docker-compose.yml
COMPOSE_LEGACY := docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml

env:
	@test -f .env || cp deploy/env.example .env
	@echo "Created .env — edit passwords and SMTP before prod-up"

prod-up:
	$(COMPOSE_PROD) up -d --build

# SSL terminates on Nginx Proxy Manager; Monitra nginx listens on :80 only
prod-npm:
	$(COMPOSE_NPM) up -d --build

# Xeon E5405 / CPUs without SSE4.2 — no ClickHouse, results in PostgreSQL
prod-legacy:
	$(COMPOSE_LEGACY) up -d --build

up:
	$(COMPOSE) up -d --build

demo:
	$(COMPOSE_DEMO) up -d --build

demo-down:
	$(COMPOSE_DEMO) down

demo-dev:
	cd web && npm run dev:demo

down:
	$(COMPOSE) down -v

migrate:
	$(COMPOSE) run --rm migrate

logs:
	$(COMPOSE) logs -f --tail=200

build:
	$(COMPOSE) build

seed:
	$(COMPOSE) exec api python -m app.seed

seed-telemetry:
	python3 scripts/seed_telemetry.py --org-id $(ORG_ID) --agent-host $(AGENT_HOST) --days $(or $(DAYS),30) --scenario $(or $(SCENARIO),normal)

lint:
	cd api && python -m ruff check .
	cd web && npm run lint
	cd workers/scheduler && go vet ./...
	cd workers/alerter && go vet ./...

test:
	cd api && python -m pytest -q
	cd web && npm run test --if-present || true
	cd workers/scheduler && go test ./...
	cd workers/alerter && go test ./...
