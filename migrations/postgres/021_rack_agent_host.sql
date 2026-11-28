-- Link rack server slot to Monitra agent telemetry host

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS agent_host VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_rack_servers_agent_host ON rack_servers(agent_host);
