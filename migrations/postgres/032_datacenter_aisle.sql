-- Hot/cold aisle layout mode per datacenter hall

ALTER TABLE datacenter_halls
    ADD COLUMN IF NOT EXISTS aisle_layout TEXT NOT NULL DEFAULT 'open'
        CHECK (aisle_layout IN ('open', 'hot_cold'));
