-- Observe-only rack polish: device labels, reserved U, check↔ rack_server link

DO $$ BEGIN
    CREATE TYPE rack_device_type AS ENUM ('server', 'switch', 'pdu', 'other');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE rack_servers
    ADD COLUMN IF NOT EXISTS device_type rack_device_type NOT NULL DEFAULT 'server',
    ADD COLUMN IF NOT EXISTS reserved BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN rack_servers.device_type IS 'Inventory label only (server/switch/pdu/other) — no control surface';
COMMENT ON COLUMN rack_servers.reserved IS 'Reserved U placeholder for inventory planning (observe-only)';

ALTER TABLE checks
    ADD COLUMN IF NOT EXISTS rack_server_id UUID REFERENCES rack_servers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_checks_rack_server ON checks(rack_server_id)
    WHERE rack_server_id IS NOT NULL;
