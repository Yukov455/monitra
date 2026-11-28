CREATE TABLE IF NOT EXISTS monitra.logs (
    org_id UUID,
    service String,
    level Enum8('debug' = 1, 'info' = 2, 'warn' = 3, 'error' = 4),
    message String,
    attributes String,
    timestamp DateTime64(3)
) ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (org_id, service, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY;
