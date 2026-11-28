-- Agent monitor linked to token + install key + check notes

ALTER TABLE agent_tokens
  ADD COLUMN IF NOT EXISTS check_id UUID REFERENCES checks(id) ON DELETE SET NULL;

ALTER TABLE agent_tokens
  ADD COLUMN IF NOT EXISTS install_key VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_tokens_install_key
  ON agent_tokens (install_key) WHERE install_key IS NOT NULL;

ALTER TABLE checks ADD COLUMN IF NOT EXISTS notes TEXT;

-- Backfill agent checks for tokens that have no linked monitor
INSERT INTO checks (
  id, org_id, name, type, host, interval_seconds, timeout_seconds, status, created_at, updated_at
)
SELECT
  gen_random_uuid(),
  at.org_id,
  COALESCE(NULLIF(TRIM(at.host_label), ''), at.name),
  'agent',
  COALESCE(NULLIF(TRIM(at.host_label), ''), at.name),
  60,
  30,
  CASE
    WHEN at.last_seen_at IS NOT NULL AND at.last_seen_at > NOW() - INTERVAL '3 minutes'
      THEN 'up'::check_status
    ELSE 'pending'::check_status
  END,
  at.created_at,
  NOW()
FROM agent_tokens at
WHERE at.enabled = TRUE
  AND at.check_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM checks c
    WHERE c.org_id = at.org_id
      AND c.type = 'agent'
      AND c.host = COALESCE(NULLIF(TRIM(at.host_label), ''), at.name)
  );

UPDATE agent_tokens at
SET check_id = c.id
FROM checks c
WHERE c.org_id = at.org_id
  AND c.type = 'agent'
  AND c.host = COALESCE(NULLIF(TRIM(at.host_label), ''), at.name)
  AND at.check_id IS NULL;

UPDATE agent_tokens
SET install_key = md5(random()::text || id::text || clock_timestamp()::text)
WHERE install_key IS NULL AND enabled = TRUE;
