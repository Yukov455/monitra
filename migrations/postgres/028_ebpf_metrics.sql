-- Module 6: eBPF zero-instrumentation telemetry metrics

CREATE TABLE IF NOT EXISTS ebpf_metrics (
    timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host        VARCHAR(255) NOT NULL,
    metric_name VARCHAR(64) NOT NULL,
    value       DOUBLE PRECISION NOT NULL,
    labels      JSONB NOT NULL DEFAULT '{}'::jsonb,
    source      VARCHAR(32) NOT NULL DEFAULT 'simulated'
);

DO $$
BEGIN
    PERFORM create_hypertable('ebpf_metrics', 'timestamp', if_not_exists => TRUE);
EXCEPTION
    WHEN undefined_function THEN
        NULL;
    WHEN others THEN
        NULL;
END$$;

CREATE INDEX IF NOT EXISTS idx_ebpf_metrics_org_host_time
    ON ebpf_metrics (org_id, host, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_ebpf_metrics_org_metric_time
    ON ebpf_metrics (org_id, metric_name, timestamp DESC);

SELECT enable_org_rls('ebpf_metrics'::regclass);
