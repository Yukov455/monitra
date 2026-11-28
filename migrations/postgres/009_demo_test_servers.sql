-- Extra demo monitors for testing (public URLs + local stack)
INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-000000000009',
    o.id,
    'Сайт example.com',
    'http',
    'https://example.com/',
    120,
    'up',
    210,
    99.90,
    NOW() - INTERVAL '45 seconds'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    url = EXCLUDED.url,
    status = EXCLUDED.status;

INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-00000000000a',
    o.id,
    'API example.org',
    'http',
    'https://example.org/',
    60,
    'up',
    95,
    99.85,
    NOW() - INTERVAL '20 seconds'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    url = EXCLUDED.url,
    status = EXCLUDED.status;

INSERT INTO checks (id, org_id, name, type, url, interval_seconds, status, last_response_ms, uptime_percent, last_checked_at)
SELECT
    '10000000-0000-4000-8000-00000000000b',
    o.id,
    'Nginx /health',
    'http',
    'http://127.0.0.1/health',
    60,
    'up',
    12,
    100.00,
    NOW() - INTERVAL '10 seconds'
FROM organizations o WHERE o.slug = 'demo'
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    url = EXCLUDED.url,
    status = EXCLUDED.status;
