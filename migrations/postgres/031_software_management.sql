-- Module: Software Management (Preview) — inventory, vulnerabilities, update jobs

CREATE TABLE IF NOT EXISTS host_software_inventory (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host                VARCHAR(255) NOT NULL,
    os_id               VARCHAR(128),
    os_version          VARCHAR(128),
    package_manager     VARCHAR(32),
    password_policy_score INTEGER NOT NULL DEFAULT 0,
    password_policy_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
    package_count       INTEGER NOT NULL DEFAULT 0,
    vuln_critical       INTEGER NOT NULL DEFAULT 0,
    vuln_high           INTEGER NOT NULL DEFAULT 0,
    vuln_medium         INTEGER NOT NULL DEFAULT 0,
    scanned_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, host)
);

CREATE INDEX IF NOT EXISTS idx_host_software_inventory_org ON host_software_inventory(org_id);
CREATE INDEX IF NOT EXISTS idx_host_software_inventory_host ON host_software_inventory(org_id, host);

CREATE TABLE IF NOT EXISTS host_software_packages (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host        VARCHAR(255) NOT NULL,
    name        VARCHAR(255) NOT NULL,
    version     VARCHAR(128) NOT NULL DEFAULT '',
    source      VARCHAR(64) NOT NULL DEFAULT 'system',
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, host, name)
);

CREATE INDEX IF NOT EXISTS idx_host_software_packages_org_host ON host_software_packages(org_id, host);

CREATE TABLE IF NOT EXISTS software_vulnerability_findings (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host                VARCHAR(255) NOT NULL,
    package_name        VARCHAR(255) NOT NULL,
    installed_version   VARCHAR(128),
    cve_id              VARCHAR(32) NOT NULL,
    severity            VARCHAR(16) NOT NULL,
    title               TEXT NOT NULL,
    fixed_version       VARCHAR(128),
    status              VARCHAR(16) NOT NULL DEFAULT 'open',
    detected_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, host, cve_id, package_name)
);

CREATE INDEX IF NOT EXISTS idx_software_vuln_org ON software_vulnerability_findings(org_id, status);

CREATE TABLE IF NOT EXISTS software_update_jobs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    host            VARCHAR(255) NOT NULL,
    package_name    VARCHAR(255) NOT NULL,
    target_version  VARCHAR(128),
    status          VARCHAR(16) NOT NULL DEFAULT 'queued',
    created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    result_message  TEXT
);

CREATE INDEX IF NOT EXISTS idx_software_update_jobs_org ON software_update_jobs(org_id, status);
