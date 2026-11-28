-- Module 5: InfoSec — audit hardening, mTLS agent PKI, tenant RLS (PostgreSQL)
-- Note: audit_events already exists (012); this migration extends it rather than duplicating.

-- ---------------------------------------------------------------------------
-- Audit trail hardening (audit_events ≡ audit_logs in product terminology)
-- ---------------------------------------------------------------------------
ALTER TABLE audit_events
    ADD COLUMN IF NOT EXISTS user_agent VARCHAR(512);

ALTER TABLE audit_events
    ADD COLUMN IF NOT EXISTS request_id VARCHAR(64);

ALTER TABLE audit_events
    ADD COLUMN IF NOT EXISTS outcome VARCHAR(16) NOT NULL DEFAULT 'success';

ALTER TABLE audit_events
    ADD COLUMN IF NOT EXISTS severity VARCHAR(16) NOT NULL DEFAULT 'info';

CREATE INDEX IF NOT EXISTS idx_audit_events_action
    ON audit_events (action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_resource
    ON audit_events (resource_type, resource_id, created_at DESC);

-- Immutable audit: prevent UPDATE/DELETE on audit_events (append-only)
CREATE OR REPLACE FUNCTION audit_events_deny_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_no_update ON audit_events;
CREATE TRIGGER trg_audit_events_no_update
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE PROCEDURE audit_events_deny_mutation();

-- Convenience view for Skolokovo / compliance documentation
CREATE OR REPLACE VIEW audit_logs AS
SELECT
    id,
    org_id,
    user_id,
    user_email,
    action,
    resource_type AS resource,
    resource_id,
    details,
    ip_address,
    user_agent,
    request_id,
    outcome,
    severity,
    created_at AS timestamp
FROM audit_events;

COMMENT ON VIEW audit_logs IS 'Module 5: compliance-facing alias for audit_events';

-- ---------------------------------------------------------------------------
-- Internal CA & agent mTLS certificates
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS monitra_ca_keys (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(64) NOT NULL UNIQUE,
    ca_cert_pem     TEXT NOT NULL,
    ca_key_encrypted BYTEA NOT NULL,  -- encrypted at rest (API decrypts with CA_MASTER_KEY)
    not_before      TIMESTAMPTZ NOT NULL,
    not_after       TIMESTAMPTZ NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_mtls_certificates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    agent_token_id  UUID NOT NULL REFERENCES agent_tokens(id) ON DELETE CASCADE,
    serial_number   VARCHAR(64) NOT NULL UNIQUE,
    common_name     VARCHAR(255) NOT NULL,
    cert_pem        TEXT NOT NULL,
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,
    revoke_reason   VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_mtls_token
    ON agent_mtls_certificates (agent_token_id)
    WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_agent_mtls_serial
    ON agent_mtls_certificates (serial_number)
    WHERE revoked_at IS NULL;

ALTER TABLE agent_tokens
    ADD COLUMN IF NOT EXISTS mtls_required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE agent_tokens
    ADD COLUMN IF NOT EXISTS mtls_cert_id UUID REFERENCES agent_mtls_certificates(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Row-Level Security (tenant isolation)
-- Application MUST SET app.current_org_id per request/connection.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_current_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_org_id', true), '')::UUID;
$$;

-- Helper: enable RLS with org_id policy on a table
CREATE OR REPLACE FUNCTION enable_org_rls(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    pol_name text := 'org_isolation';
BEGIN
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', p_table);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %s', pol_name, p_table);
    EXECUTE format(
        'CREATE POLICY %I ON %s FOR ALL USING (org_id = app_current_org_id()) WITH CHECK (org_id = app_current_org_id())',
        pol_name, p_table
    );
END;
$$;

-- Core tenant tables
SELECT enable_org_rls('checks'::regclass);
SELECT enable_org_rls('incidents'::regclass);
SELECT enable_org_rls('alert_channels'::regclass);
SELECT enable_org_rls('anomaly_detections'::regclass);
SELECT enable_org_rls('predictive_forecasts'::regclass);
SELECT enable_org_rls('agent_tokens'::regclass);
SELECT enable_org_rls('agent_mtls_certificates'::regclass);

-- system_metrics: org-scoped time-series
ALTER TABLE system_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_metrics FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_isolation ON system_metrics;
CREATE POLICY org_isolation ON system_metrics
    FOR ALL
    USING (org_id = app_current_org_id())
    WITH CHECK (org_id = app_current_org_id());

-- Rollup tables
SELECT enable_org_rls('system_metrics_rollup_5m'::regclass);
SELECT enable_org_rls('system_metrics_rollup_1h'::regclass);
SELECT enable_org_rls('system_metrics_rollup_24h'::regclass);

-- Platform admin bypass role (migrations / admin tooling only)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'monitra_platform') THEN
        CREATE ROLE monitra_platform;
    END IF;
END$$;

GRANT USAGE ON SCHEMA public TO monitra_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO monitra_platform;
ALTER ROLE monitra_platform BYPASSRLS;

COMMENT ON FUNCTION app_current_org_id IS 'Module 5: RLS tenant context — set via SET LOCAL app.current_org_id = ''<uuid>''';
COMMENT ON TABLE agent_mtls_certificates IS 'Module 5: client certs for agent↔ingest mTLS channel';
