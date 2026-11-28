-- Status page components (services shown on public page)
CREATE TABLE status_components (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    status_page_id UUID NOT NULL REFERENCES status_pages(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    group_name VARCHAR(128),
    link_type VARCHAR(32) NOT NULL DEFAULT 'check',
    check_id UUID REFERENCES checks(id) ON DELETE SET NULL,
    rack_server_id UUID REFERENCES rack_servers(id) ON DELETE SET NULL,
    manual_status VARCHAR(32),
    display_order INTEGER NOT NULL DEFAULT 0,
    show_metrics BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT status_components_link_check
        CHECK (link_type != 'check' OR check_id IS NOT NULL),
    CONSTRAINT status_components_link_rack
        CHECK (link_type != 'rack_server' OR rack_server_id IS NOT NULL),
    CONSTRAINT status_components_link_manual
        CHECK (link_type != 'manual' OR manual_status IS NOT NULL)
);

CREATE INDEX idx_status_components_page ON status_components(status_page_id, display_order);

-- Seed demo status page components from existing checks
INSERT INTO status_components (id, status_page_id, name, description, group_name, link_type, check_id, display_order, show_metrics)
SELECT
    uuid_generate_v4(),
    sp.id,
    c.name,
    NULL,
    'Сервисы',
    'check',
    c.id,
    ROW_NUMBER() OVER (ORDER BY c.name) - 1,
    true
FROM status_pages sp
JOIN organizations o ON o.id = sp.org_id AND o.slug = 'demo'
JOIN checks c ON c.org_id = o.id
WHERE sp.slug = 'demo'
  AND NOT EXISTS (SELECT 1 FROM status_components sc WHERE sc.status_page_id = sp.id);
