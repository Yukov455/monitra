-- RBAC extension: custom roles, groups, resource permissions, API key scopes (TZ §7)

CREATE TABLE IF NOT EXISTS custom_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '{}',
    inherits_from VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, name)
);

CREATE TABLE IF NOT EXISTS user_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    role_id UUID REFERENCES custom_roles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, name)
);

CREATE TABLE IF NOT EXISTS group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS resource_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    group_id UUID REFERENCES user_groups(id) ON DELETE CASCADE,
    resource_type VARCHAR(50) NOT NULL,
    resource_id UUID NOT NULL,
    permissions JSONB NOT NULL DEFAULT '{"read": true, "write": false}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (user_id IS NOT NULL OR group_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_resource_permissions_org ON resource_permissions (org_id, resource_type, resource_id);

ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS scopes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

ALTER TABLE org_members ADD COLUMN IF NOT EXISTS custom_role_id UUID REFERENCES custom_roles(id) ON DELETE SET NULL;
ALTER TABLE org_members ADD COLUMN IF NOT EXISTS two_factor_required BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS agent_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    token_prefix VARCHAR(16) NOT NULL,
    host_label VARCHAR(255),
    last_seen_at TIMESTAMPTZ,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_tokens_org ON agent_tokens (org_id);

INSERT INTO custom_roles (org_id, name, description, permissions, inherits_from)
SELECT o.id, preset.name, preset.description, preset.permissions::jsonb, preset.inherits_from
FROM organizations o
CROSS JOIN (
    VALUES
        ('Manager', 'View all, manage tasks and incidents', '{"tasks":{"read":true,"write":true},"incidents":{"read":true,"write":true}}', 'admin'),
        ('DevOps', 'Manage checks, alerts, view logs', '{"monitors":{"read":true,"write":true},"alert_contacts":{"read":true,"write":true}}', 'member'),
        ('Developer', 'View logs, comment on tasks', '{"tasks":{"read":true,"write":false},"monitors":{"read":true,"write":false}}', 'viewer'),
        ('Client', 'Status pages only', '{"status_pages":{"read":true,"write":false}}', 'viewer')
) AS preset(name, description, permissions, inherits_from)
ON CONFLICT (org_id, name) DO NOTHING;
