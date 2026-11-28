-- Module 2: Self-healing remediation
-- Module 3: Rack DCIM digital twin fields
-- Module 4: Industry compliance packs

-- ---------------------------------------------------------------------------
-- Module 2: Remediation
-- ---------------------------------------------------------------------------
CREATE TYPE remediation_action AS ENUM (
    'restart_service',
    'clear_system_cache',
    'restart_docker_container'
);

CREATE TYPE remediation_trigger AS ENUM ('on_down', 'on_degraded', 'on_predictive');

CREATE TYPE remediation_task_status AS ENUM ('pending', 'running', 'success', 'failed', 'cancelled');

CREATE TABLE IF NOT EXISTS remediation_rules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    monitor_id      UUID NOT NULL REFERENCES checks(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    "trigger"       remediation_trigger NOT NULL DEFAULT 'on_down',
    action          remediation_action NOT NULL,
    action_params   JSONB NOT NULL DEFAULT '{}',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    max_retries     INTEGER NOT NULL DEFAULT 1,
    cooldown_minutes INTEGER NOT NULL DEFAULT 30,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_rules_monitor
    ON remediation_rules (monitor_id) WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS remediation_tasks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rule_id         UUID NOT NULL REFERENCES remediation_rules(id) ON DELETE CASCADE,
    incident_id     UUID REFERENCES incidents(id) ON DELETE SET NULL,
    agent_host      VARCHAR(255) NOT NULL,
    status          remediation_task_status NOT NULL DEFAULT 'pending',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at      TIMESTAMPTZ,
    finished_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_remediation_tasks_pending
    ON remediation_tasks (agent_host, status) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS remediation_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rule_id         UUID NOT NULL REFERENCES remediation_rules(id) ON DELETE CASCADE,
    task_id         UUID REFERENCES remediation_tasks(id) ON DELETE SET NULL,
    agent_host      VARCHAR(255) NOT NULL,
    execution_status remediation_task_status NOT NULL,
    stdout          TEXT,
    stderr          TEXT,
    executed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_logs_org
    ON remediation_logs (org_id, executed_at DESC);

-- ---------------------------------------------------------------------------
-- Module 3: Rack DCIM
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'thermal_status') THEN
        CREATE TYPE thermal_status AS ENUM ('norm', 'warning', 'critical');
    END IF;
END$$;

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS power_draw_watts INTEGER;

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS thermal_status thermal_status NOT NULL DEFAULT 'norm';

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS network_uplink_speed_mbps INTEGER;

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS temperature_celsius REAL;

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS dcim_updated_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- Module 4: Industry compliance packs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS industry_pack_applications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    pack_id     VARCHAR(64) NOT NULL,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    applied_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE (org_id, pack_id)
);

CREATE INDEX IF NOT EXISTS idx_industry_pack_org ON industry_pack_applications (org_id);

COMMENT ON TABLE remediation_rules IS 'Module 2: auto-remediation rules (whitelist actions only)';
COMMENT ON TABLE industry_pack_applications IS 'Module 4: applied industry compliance templates';
