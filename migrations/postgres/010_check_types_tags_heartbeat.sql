-- Extended monitor types, tags, passive heartbeat token
DO $$ BEGIN
    ALTER TYPE check_type ADD VALUE 'keyword';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TYPE check_type ADD VALUE 'ping';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TYPE check_type ADD VALUE 'port';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TYPE check_type ADD VALUE 'heartbeat';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE checks ADD COLUMN IF NOT EXISTS group_name VARCHAR(128);
ALTER TABLE checks ADD COLUMN IF NOT EXISTS heartbeat_token VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS idx_checks_heartbeat_token ON checks (heartbeat_token) WHERE heartbeat_token IS NOT NULL;
