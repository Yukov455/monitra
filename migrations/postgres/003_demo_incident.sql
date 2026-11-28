INSERT INTO incidents (id, check_id, org_id, status, message, started_at)
SELECT
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000003',
    o.id,
    'open',
    'Connection timeout — host unreachable',
    NOW() - INTERVAL '15 minutes'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO status_pages (id, org_id, slug, title, description, is_public)
SELECT
    '40000000-0000-4000-8000-000000000001',
    o.id,
    'demo',
    'Monitra Demo Status',
    'Public status page for demo organization',
    true
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (slug) DO NOTHING;
