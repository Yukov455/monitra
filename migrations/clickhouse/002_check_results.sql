CREATE TABLE IF NOT EXISTS monitra.check_results (
    check_id UUID,
    org_id UUID,
    checked_at DateTime64(3),
    status Enum8('up' = 1, 'down' = 2, 'degraded' = 3),
    response_ms UInt32,
    status_code UInt16,
    error String,
    region String DEFAULT 'default'
) ENGINE = MergeTree()
PARTITION BY toYYYYMM(checked_at)
ORDER BY (check_id, checked_at)
TTL toDateTime(checked_at) + INTERVAL 90 DAY;
