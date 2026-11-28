-- Module 1: Predictive analytics & anomaly detection (PostgreSQL-native, no TimescaleDB required)
-- Rollups replace Continuous Aggregates; refresh via workers/analytics job.

-- ---------------------------------------------------------------------------
-- Incident taxonomy: reactive vs predictive warnings
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'incident_kind') THEN
        CREATE TYPE incident_kind AS ENUM ('reactive', 'predictive', 'maintenance');
    END IF;
END$$;

ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS kind incident_kind NOT NULL DEFAULT 'reactive';

ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS host VARCHAR(255);

ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS metric VARCHAR(32);

ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS forecast_exhaust_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_incidents_kind_open
    ON incidents (org_id, kind, status)
    WHERE status IN ('open', 'acknowledged');

-- ---------------------------------------------------------------------------
-- Raw agent metrics (plain PostgreSQL; skips if Timescale hypertable already exists)
CREATE TABLE IF NOT EXISTS system_metrics (
    timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host        VARCHAR(255) NOT NULL DEFAULT '',
    cpu_usage_percent  REAL,
    ram_usage_percent  REAL,
    disk_usage_percent REAL,
    network_rx_bytes   BIGINT,
    network_tx_bytes   BIGINT
);

-- Extensions for predictive module (safe on existing deployments)
ALTER TABLE system_metrics ADD COLUMN IF NOT EXISTS check_id UUID REFERENCES checks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_system_metrics_org_host_time
    ON system_metrics (org_id, host, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_system_metrics_check_time
    ON system_metrics (check_id, timestamp DESC)
    WHERE check_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Rollup tables (5m / 1h / 24h) — PostgreSQL materialized rollups
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_metrics_rollup_5m (
    bucket          TIMESTAMPTZ NOT NULL,
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    check_id        UUID REFERENCES checks(id) ON DELETE SET NULL,
    cpu_avg         REAL,
    cpu_max         REAL,
    cpu_min         REAL,
    cpu_stddev      REAL,
    ram_avg         REAL,
    ram_max         REAL,
    ram_stddev      REAL,
    disk_avg        REAL,
    disk_max        REAL,
    disk_stddev     REAL,
    sample_count    BIGINT NOT NULL DEFAULT 0,
    refreshed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (org_id, host, bucket)
);

CREATE TABLE IF NOT EXISTS system_metrics_rollup_1h (
    bucket          TIMESTAMPTZ NOT NULL,
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    check_id        UUID REFERENCES checks(id) ON DELETE SET NULL,
    cpu_avg         REAL,
    cpu_max         REAL,
    ram_avg         REAL,
    ram_max         REAL,
    disk_avg        REAL,
    disk_max         REAL,
    sample_count    BIGINT NOT NULL DEFAULT 0,
    refreshed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (org_id, host, bucket)
);

CREATE TABLE IF NOT EXISTS system_metrics_rollup_24h (
    bucket          TIMESTAMPTZ NOT NULL,
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    check_id        UUID REFERENCES checks(id) ON DELETE SET NULL,
    cpu_avg         REAL,
    ram_avg         REAL,
    disk_avg        REAL,
    sample_count    BIGINT NOT NULL DEFAULT 0,
    refreshed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (org_id, host, bucket)
);

CREATE INDEX IF NOT EXISTS idx_metrics_rollup_5m_check
    ON system_metrics_rollup_5m (check_id, bucket DESC)
    WHERE check_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Refresh function: aggregate raw → 5m → 1h → 24h (idempotent upsert)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION refresh_system_metrics_rollups(p_since INTERVAL DEFAULT INTERVAL '2 hours')
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    v_from TIMESTAMPTZ := date_trunc('minute', NOW() - p_since);
BEGIN
    -- 5-minute buckets from raw samples
    INSERT INTO system_metrics_rollup_5m (
        bucket, org_id, host, check_id,
        cpu_avg, cpu_max, cpu_min, cpu_stddev,
        ram_avg, ram_max, ram_stddev,
        disk_avg, disk_max, disk_stddev,
        sample_count, refreshed_at
    )
    SELECT
        date_trunc('hour', timestamp)
            + INTERVAL '5 min' * floor(extract(minute FROM timestamp) / 5),
        org_id,
        host,
        MAX(check_id),
        AVG(cpu_usage_percent),
        MAX(cpu_usage_percent),
        MIN(cpu_usage_percent),
        COALESCE(stddev_samp(cpu_usage_percent), 0),
        AVG(ram_usage_percent),
        MAX(ram_usage_percent),
        COALESCE(stddev_samp(ram_usage_percent), 0),
        AVG(disk_usage_percent),
        MAX(disk_usage_percent),
        COALESCE(stddev_samp(disk_usage_percent), 0),
        COUNT(*),
        NOW()
    FROM system_metrics
    WHERE timestamp >= v_from
    GROUP BY 1, org_id, host
    ON CONFLICT (org_id, host, bucket) DO UPDATE SET
        check_id     = EXCLUDED.check_id,
        cpu_avg      = EXCLUDED.cpu_avg,
        cpu_max      = EXCLUDED.cpu_max,
        cpu_min      = EXCLUDED.cpu_min,
        cpu_stddev   = EXCLUDED.cpu_stddev,
        ram_avg      = EXCLUDED.ram_avg,
        ram_max      = EXCLUDED.ram_max,
        ram_stddev   = EXCLUDED.ram_stddev,
        disk_avg     = EXCLUDED.disk_avg,
        disk_max     = EXCLUDED.disk_max,
        disk_stddev  = EXCLUDED.disk_stddev,
        sample_count = EXCLUDED.sample_count,
        refreshed_at = NOW();

    -- 1-hour from 5m
    INSERT INTO system_metrics_rollup_1h (
        bucket, org_id, host, check_id,
        cpu_avg, cpu_max, ram_avg, ram_max, disk_avg, disk_max,
        sample_count, refreshed_at
    )
    SELECT
        date_trunc('hour', bucket),
        org_id,
        host,
        MAX(check_id),
        AVG(cpu_avg),
        MAX(cpu_max),
        AVG(ram_avg),
        MAX(ram_max),
        AVG(disk_avg),
        MAX(disk_max),
        SUM(sample_count),
        NOW()
    FROM system_metrics_rollup_5m
    WHERE bucket >= date_trunc('hour', v_from)
    GROUP BY 1, org_id, host
    ON CONFLICT (org_id, host, bucket) DO UPDATE SET
        check_id     = EXCLUDED.check_id,
        cpu_avg      = EXCLUDED.cpu_avg,
        cpu_max      = EXCLUDED.cpu_max,
        ram_avg      = EXCLUDED.ram_avg,
        ram_max      = EXCLUDED.ram_max,
        disk_avg     = EXCLUDED.disk_avg,
        disk_max     = EXCLUDED.disk_max,
        sample_count = EXCLUDED.sample_count,
        refreshed_at = NOW();

    -- 24-hour from 1h
    INSERT INTO system_metrics_rollup_24h (
        bucket, org_id, host, check_id,
        cpu_avg, ram_avg, disk_avg, sample_count, refreshed_at
    )
    SELECT
        date_trunc('day', bucket),
        org_id,
        host,
        MAX(check_id),
        AVG(cpu_avg),
        AVG(ram_avg),
        AVG(disk_avg),
        SUM(sample_count),
        NOW()
    FROM system_metrics_rollup_1h
    WHERE bucket >= date_trunc('day', v_from)
    GROUP BY 1, org_id, host
    ON CONFLICT (org_id, host, bucket) DO UPDATE SET
        check_id     = EXCLUDED.check_id,
        cpu_avg      = EXCLUDED.cpu_avg,
        ram_avg      = EXCLUDED.ram_avg,
        disk_avg     = EXCLUDED.disk_avg,
        sample_count = EXCLUDED.sample_count,
        refreshed_at = NOW();
END;
$$;

-- ---------------------------------------------------------------------------
-- Anomaly detections (Z-score / threshold engine output)
-- ---------------------------------------------------------------------------
CREATE TYPE anomaly_severity AS ENUM ('info', 'warning', 'critical');

CREATE TABLE IF NOT EXISTS anomaly_detections (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    check_id        UUID REFERENCES checks(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    metric          VARCHAR(32) NOT NULL,  -- cpu | ram | disk
    detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    bucket_at       TIMESTAMPTZ NOT NULL,
    observed_value  REAL NOT NULL,
    baseline_mean   REAL,
    baseline_stddev REAL,
    z_score         REAL,
    severity        anomaly_severity NOT NULL DEFAULT 'warning',
    algorithm       VARCHAR(32) NOT NULL DEFAULT 'zscore',
    details         JSONB NOT NULL DEFAULT '{}',
    incident_id     UUID REFERENCES incidents(id) ON DELETE SET NULL,
    resolved_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_anomaly_org_time
    ON anomaly_detections (org_id, detected_at DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_check_open
    ON anomaly_detections (check_id, metric)
    WHERE resolved_at IS NULL;

-- ---------------------------------------------------------------------------
-- Predictive forecasts (linear extrapolation / exhaustion ETA)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS predictive_forecasts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    check_id        UUID REFERENCES checks(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    metric          VARCHAR(32) NOT NULL,
    horizon_hours   INTEGER NOT NULL DEFAULT 48,
    algorithm       VARCHAR(32) NOT NULL DEFAULT 'linear_regression',
    slope_per_hour  REAL,
    intercept       REAL,
    r_squared       REAL,
    exhaust_at      TIMESTAMPTZ,          -- predicted 100% threshold crossing
    forecast_points JSONB NOT NULL DEFAULT '[]',  -- [{ "at": "ISO", "value": 87.3 }]
    confidence      REAL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '6 hours')
);

CREATE INDEX IF NOT EXISTS idx_forecast_check_metric
    ON predictive_forecasts (check_id, metric, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_forecast_org_host_metric
    ON predictive_forecasts (org_id, host, metric, created_at DESC);

-- ---------------------------------------------------------------------------
-- Analytics job bookkeeping
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_job_runs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_name    VARCHAR(64) NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    status      VARCHAR(16) NOT NULL DEFAULT 'running',
    stats       JSONB NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_analytics_job_name
    ON analytics_job_runs (job_name, started_at DESC);

COMMENT ON TABLE system_metrics_rollup_5m IS 'Module 1: 5-minute agent metric rollups (PostgreSQL native)';
COMMENT ON TABLE anomaly_detections IS 'Module 1: statistical anomaly events (Z-score, dynamic threshold)';
COMMENT ON TABLE predictive_forecasts IS 'Module 1: resource exhaustion forecasts for Skolokovo predictive monitoring';
