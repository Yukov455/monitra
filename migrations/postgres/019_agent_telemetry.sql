-- Agent monitor type + logs retention 7 days + host index

ALTER TYPE check_type ADD VALUE IF NOT EXISTS 'agent';

SELECT remove_retention_policy('logs', if_exists => TRUE);
SELECT add_retention_policy('logs', INTERVAL '7 days', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_logs_org_host ON logs (org_id, host, timestamp DESC);
