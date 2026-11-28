-- Agent limits on plan catalog + per-org overrides on subscriptions.
-- Refresh Starter/Pro/Business marketing defaults (no SMS bullets; Pro=1000 checks / 20 agents).

ALTER TABLE plan_definitions
    ADD COLUMN IF NOT EXISTS max_agents INTEGER NOT NULL DEFAULT 1;

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS agents_limit INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS limits_override BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill agent caps from plan defaults when column was just added
UPDATE plan_definitions SET max_agents = 1 WHERE id = 'starter' AND max_agents = 1;
UPDATE plan_definitions SET max_agents = 20 WHERE id IN ('pro', 'trial');
UPDATE plan_definitions SET max_agents = 999999 WHERE id = 'business';

-- Sync public catalog numbers + highlights (idempotent for already-seeded rows)
UPDATE plan_definitions SET
    max_checks = 25,
    max_agents = 1,
    sms_enabled = FALSE,
    sms_monthly = 0,
    min_checks_display = NULL,
    highlights = '["25 проверок","1 агент","Email и Telegram","Хранение логов 1 месяц","Интервал от 5 мин"]'::jsonb,
    updated_at = NOW()
WHERE id = 'starter';

UPDATE plan_definitions SET
    max_checks = 1000,
    max_agents = 20,
    sms_enabled = FALSE,
    sms_monthly = 0,
    min_checks_display = NULL,
    highlights = '["1000 проверок","20 агентов","14 дней пробного периода","Экспорт CSV","Интервал от 1 мин","Email и Telegram"]'::jsonb,
    updated_at = NOW()
WHERE id = 'pro';

UPDATE plan_definitions SET
    max_checks = 999999,
    max_agents = 999999,
    sms_enabled = FALSE,
    sms_monthly = 0,
    custom_checks_limit = TRUE,
    custom_pricing = TRUE,
    min_checks_display = NULL,
    price_label = 'По запросу',
    highlights = '["Лимиты — индивидуально / по запросу","Агенты — индивидуально","Email, Telegram и вебхуки","Приоритетная поддержка","Экспорт CSV","Интервал от 30 с"]'::jsonb,
    updated_at = NOW()
WHERE id = 'business';

UPDATE plan_definitions SET
    max_checks = 1000,
    max_agents = 20,
    sms_enabled = FALSE,
    sms_monthly = 0,
    min_checks_display = NULL,
    updated_at = NOW()
WHERE id = 'trial';

-- Align subscription limits for non-overridden orgs with new plan defaults
UPDATE subscriptions s
SET
    checks_limit = pd.max_checks,
    agents_limit = pd.max_agents
FROM plan_definitions pd
WHERE s.plan = pd.id
  AND s.limits_override IS NOT TRUE;
