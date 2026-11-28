-- Convert check_results to hypertable; add logs and system_metrics (TZ §5.3)

ALTER TABLE check_results ADD COLUMN IF NOT EXISTS location VARCHAR(50) NOT NULL DEFAULT 'default';

-- Timescale requires partitioning column in unique/PK constraints
ALTER TABLE check_results DROP CONSTRAINT IF EXISTS check_results_pkey;

SELECT create_hypertable(
    'check_results',
    'checked_at',
    if_not_exists => TRUE,
    migrate_data => TRUE
);

CREATE INDEX IF NOT EXISTS idx_check_results_org_check_time
    ON check_results (org_id, check_id, checked_at DESC);

SELECT add_retention_policy('check_results', INTERVAL '90 days', if_not_exists => TRUE);

CREATE TABLE IF NOT EXISTS logs (
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host VARCHAR(255) NOT NULL DEFAULT '',
    service VARCHAR(100),
    level VARCHAR(20) NOT NULL DEFAULT 'info',
    message TEXT NOT NULL,
    attributes JSONB NOT NULL DEFAULT '{}',
    pattern_hash BIGINT
);

SELECT create_hypertable('logs', 'timestamp', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_logs_org_service ON logs (org_id, service, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_logs_org_level ON logs (org_id, level, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_logs_message_trgm ON logs USING gin (message gin_trgm_ops);

SELECT add_retention_policy('logs', INTERVAL '30 days', if_not_exists => TRUE);

CREATE TABLE IF NOT EXISTS system_metrics (
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host VARCHAR(255) NOT NULL DEFAULT '',
    cpu_usage_percent REAL,
    ram_usage_percent REAL,
    disk_usage_percent REAL,
    network_rx_bytes BIGINT,
    network_tx_bytes BIGINT
);

SELECT create_hypertable('system_metrics', 'timestamp', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_system_metrics_org_host ON system_metrics (org_id, host, timestamp DESC);

SELECT add_retention_policy('system_metrics', INTERVAL '30 days', if_not_exists => TRUE);

CREATE MATERIALIZED VIEW IF NOT EXISTS check_results_hourly
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 hour', checked_at) AS bucket,
    org_id,
    check_id,
    count(*) AS total_checks,
    count(*) FILTER (WHERE status = 'up') AS ok_checks,
    avg(response_ms) AS avg_response_ms,
    percentile_cont(0.95) WITHIN GROUP (ORDER BY response_ms) AS p95_response_ms
FROM check_results
GROUP BY bucket, org_id, check_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy(
    'check_results_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour',
    if_not_exists => TRUE
);
