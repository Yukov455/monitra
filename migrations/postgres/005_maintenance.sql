-- Planned maintenance windows (suppress alerts during work)

CREATE TABLE maintenance_windows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT maintenance_windows_range CHECK (ends_at > starts_at)
);

CREATE INDEX idx_maintenance_windows_org ON maintenance_windows(org_id);
CREATE INDEX idx_maintenance_windows_starts ON maintenance_windows(starts_at);

CREATE TABLE maintenance_window_checks (
    maintenance_window_id UUID NOT NULL REFERENCES maintenance_windows(id) ON DELETE CASCADE,
    check_id UUID NOT NULL REFERENCES checks(id) ON DELETE CASCADE,
    PRIMARY KEY (maintenance_window_id, check_id)
);

CREATE INDEX idx_maintenance_window_checks_check ON maintenance_window_checks(check_id);

-- Demo org seed (matches UI demo data)
INSERT INTO maintenance_windows (id, org_id, name, description, starts_at, ends_at)
SELECT
    '60000000-0000-4000-8000-000000000001',
    o.id,
    'Миграция базы данных',
    'Плановое обновление PostgreSQL',
    NOW() + INTERVAL '2 days',
    NOW() + INTERVAL '2 days 2 hours'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO maintenance_windows (id, org_id, name, description, starts_at, ends_at)
SELECT
    '60000000-0000-4000-8000-000000000002',
    o.id,
    'Деплой маркетингового сайта',
    NULL,
    NOW() - INTERVAL '5 days',
    NOW() - INTERVAL '5 days' + INTERVAL '1 hour'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO maintenance_window_checks (maintenance_window_id, check_id)
SELECT '60000000-0000-4000-8000-000000000001', c.id
FROM checks c
JOIN organizations o ON o.id = c.org_id
WHERE o.slug = 'demo' AND c.name IN ('Monitra API', 'Keycloak')
ON CONFLICT DO NOTHING;

INSERT INTO maintenance_window_checks (maintenance_window_id, check_id)
SELECT '60000000-0000-4000-8000-000000000002', c.id
FROM checks c
JOIN organizations o ON o.id = c.org_id
WHERE o.slug = 'demo' AND c.name = 'Example Down Site'
ON CONFLICT DO NOTHING;
