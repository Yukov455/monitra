-- Racks & servers (datacenter inventory)

CREATE TYPE server_health_status AS ENUM ('up', 'down', 'degraded', 'unknown');

CREATE TABLE racks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL DEFAULT '',
    height_u INTEGER NOT NULL DEFAULT 42 CHECK (height_u > 0 AND height_u <= 60),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_racks_org ON racks(org_id);

CREATE TABLE rack_servers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rack_id UUID NOT NULL REFERENCES racks(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    hostname VARCHAR(255) NOT NULL,
    u_position INTEGER NOT NULL CHECK (u_position > 0),
    u_height INTEGER NOT NULL DEFAULT 1 CHECK (u_height IN (1, 2, 4)),
    ping_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ping_target VARCHAR(255) NOT NULL DEFAULT '',
    ping_status server_health_status NOT NULL DEFAULT 'unknown',
    ports JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rack_servers_rack ON rack_servers(rack_id);
