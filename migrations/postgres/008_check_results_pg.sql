-- Check result time series in PostgreSQL (legacy CPUs without SSE4.2 / ClickHouse)

CREATE TABLE IF NOT EXISTS check_results (
    id BIGSERIAL PRIMARY KEY,
    check_id UUID NOT NULL REFERENCES checks(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL,
    response_ms INTEGER,
    status_code INTEGER DEFAULT 0,
    error TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_check_results_check_time
    ON check_results (check_id, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_check_results_org_time
    ON check_results (org_id, checked_at DESC);
