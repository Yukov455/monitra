-- Demo seed (runs after Keycloak user exists; API seed also populates)
INSERT INTO organizations (id, name, slug)
VALUES ('00000000-0000-4000-8000-000000000001', 'Demo Org', 'demo')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO subscriptions (org_id, plan, checks_limit)
SELECT id, 'pro', 100 FROM organizations WHERE slug = 'demo'
ON CONFLICT (org_id) DO NOTHING;

INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-000000000001',
    o.id,
    'Monitra API',
    'http',
    'http://api:8000/health',
    60,
    'up',
    42,
    99.95,
    NOW() - INTERVAL '30 seconds'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-000000000002',
    o.id,
    'Keycloak',
    'http',
    'http://keycloak:8080/auth/health/ready',
    120,
    'up',
    88,
    99.80,
    NOW() - INTERVAL '1 minute'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-000000000003',
    o.id,
    'Example Down Site',
    'http',
    'http://example.invalid/',
    60,
    'down',
    NULL,
    87.50,
    NOW() - INTERVAL '2 minutes'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;

INSERT INTO alert_channels (id, org_id, name, type, config)
SELECT
    '20000000-0000-4000-8000-000000000001',
    o.id,
    'Team Email',
    'email',
    '{"recipients": ["alerts@demo.local"], "value": "alerts@demo.local", "verified": true}'::jsonb
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO NOTHING;
