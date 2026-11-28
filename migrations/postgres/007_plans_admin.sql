-- Plans, billing fields, platform admin

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS plan VARCHAR(32) NOT NULL DEFAULT 'starter',
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ;

ALTER TABLE subscriptions
    ALTER COLUMN plan TYPE VARCHAR(32) USING plan::text;

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS external_payment_id VARCHAR(255),
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS sms_used INTEGER NOT NULL DEFAULT 0;

-- Align demo org with Pro trial
UPDATE organizations SET plan = 'trial', trial_ends_at = NOW() + INTERVAL '14 days'
WHERE slug = 'demo';

UPDATE subscriptions s
SET status = 'active', trial_ends_at = NOW() + INTERVAL '14 days'
FROM organizations o
WHERE s.org_id = o.id AND o.slug = 'demo';

-- Platform admin for demo operator (dev)
UPDATE users SET is_platform_admin = TRUE WHERE email = 'demo@monitra.local';
