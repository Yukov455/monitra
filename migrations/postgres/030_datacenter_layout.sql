-- Datacenter 3D map: halls, rows, rack positions

CREATE TABLE IF NOT EXISTS datacenter_halls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS datacenter_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hall_id UUID NOT NULL REFERENCES datacenter_halls(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dc_halls_org ON datacenter_halls(org_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_dc_rows_hall ON datacenter_rows(hall_id, sort_order);

ALTER TABLE racks
    ADD COLUMN IF NOT EXISTS hall_id UUID REFERENCES datacenter_halls(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS row_id UUID REFERENCES datacenter_rows(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS map_x INT,
    ADD COLUMN IF NOT EXISTS map_z INT,
    ADD COLUMN IF NOT EXISTS map_rotation INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_racks_map ON racks(org_id, hall_id, row_id);

SELECT enable_org_rls('datacenter_halls'::regclass);
SELECT enable_org_rls('datacenter_rows'::regclass);
