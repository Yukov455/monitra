-- Software vulnerability source tracking

ALTER TABLE software_vulnerability_findings
    ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'agent';

CREATE INDEX IF NOT EXISTS idx_software_vuln_org_host_status
    ON software_vulnerability_findings(org_id, host, status);
