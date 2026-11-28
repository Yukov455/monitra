-- Module 10: Chaos Engineering as a Service

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'chaos_experiment_status') THEN
        CREATE TYPE chaos_experiment_status AS ENUM (
            'draft', 'scheduled', 'running', 'completed', 'cancelled', 'failed'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'chaos_action_type') THEN
        CREATE TYPE chaos_action_type AS ENUM ('network_latency', 'packet_loss', 'cpu_stress');
    END IF;
END$$;

CREATE TABLE IF NOT EXISTS chaos_experiments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    target_host VARCHAR(255) NOT NULL,
    action chaos_action_type NOT NULL,
    action_params JSONB NOT NULL DEFAULT '{}'::jsonb,
    duration_seconds INT NOT NULL DEFAULT 300 CHECK (duration_seconds BETWEEN 30 AND 1800),
    status chaos_experiment_status NOT NULL DEFAULT 'draft',
    scheduled_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    resilience_score NUMERIC,
    report_markdown TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chaos_experiment_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID NOT NULL REFERENCES chaos_experiments(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_host VARCHAR(255) NOT NULL,
    status chaos_experiment_status NOT NULL DEFAULT 'scheduled',
    stdout TEXT,
    stderr TEXT,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_chaos_experiments_org_status
    ON chaos_experiments (org_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chaos_runs_experiment
    ON chaos_experiment_runs (experiment_id, started_at DESC);

SELECT enable_org_rls('chaos_experiments'::regclass);
SELECT enable_org_rls('chaos_experiment_runs'::regclass);
