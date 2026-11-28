-- YooKassa subscriptions, saved payment methods, payment history

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS yookassa_payment_method_id VARCHAR(128),
    ADD COLUMN IF NOT EXISTS card_last4 VARCHAR(4),
    ADD COLUMN IF NOT EXISTS card_type VARCHAR(32),
    ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS grace_until TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
    yookassa_payment_id VARCHAR(64) UNIQUE,
    amount_rub INTEGER NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'RUB',
    plan VARCHAR(32),
    kind VARCHAR(32) NOT NULL DEFAULT 'initial',
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    description TEXT,
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_org ON payment_transactions(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscriptions_renewal ON subscriptions(status, auto_renew, current_period_end);
