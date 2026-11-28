CREATE TABLE IF NOT EXISTS monitra.check_results_hourly (
    check_id UUID,
    org_id UUID,
    hour DateTime,
    status Enum8('up' = 1, 'down' = 2, 'degraded' = 3),
    avg_response_ms Float64,
    checks_count UInt64,
    up_count UInt64,
    down_count UInt64
) ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(hour)
ORDER BY (check_id, hour);
