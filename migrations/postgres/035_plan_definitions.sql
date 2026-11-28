-- Editable plan catalog (marketing + enforcement). Seeded from historic defaults.

CREATE TABLE IF NOT EXISTS plan_definitions (
    id VARCHAR(32) PRIMARY KEY,
    name_ru VARCHAR(128) NOT NULL,
    price_rub_month INTEGER,
    max_checks INTEGER NOT NULL,
    max_agents INTEGER NOT NULL DEFAULT 1,
    max_racks INTEGER NOT NULL,
    max_status_pages INTEGER NOT NULL,
    max_api_keys INTEGER NOT NULL,
    max_members INTEGER NOT NULL,
    log_retention_days INTEGER NOT NULL,
    log_gb INTEGER NOT NULL,
    sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    sms_monthly INTEGER NOT NULL DEFAULT 0,
    webhooks_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    csv_export BOOLEAN NOT NULL DEFAULT FALSE,
    interval_min_seconds INTEGER NOT NULL,
    trial_days INTEGER NOT NULL DEFAULT 0,
    priority_support BOOLEAN NOT NULL DEFAULT FALSE,
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    custom_pricing BOOLEAN NOT NULL DEFAULT FALSE,
    custom_checks_limit BOOLEAN NOT NULL DEFAULT FALSE,
    min_checks_display INTEGER,
    price_label VARCHAR(64) NOT NULL DEFAULT '',
    highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
    show_on_landing BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO plan_definitions (
    id, name_ru, price_rub_month, max_checks, max_agents, max_racks, max_status_pages,
    max_api_keys, max_members, log_retention_days, log_gb,
    sms_enabled, sms_monthly, webhooks_enabled, csv_export,
    interval_min_seconds, trial_days, priority_support,
    featured, custom_pricing, custom_checks_limit, min_checks_display,
    price_label, highlights, show_on_landing, sort_order
) VALUES
(
    'starter', 'Starter (бесплатно)', 0, 25, 1, 2, 1, 2, 5, 30, 1,
    FALSE, 0, FALSE, FALSE, 300, 0, FALSE,
    FALSE, FALSE, FALSE, NULL,
    'Бесплатно',
    '["25 проверок","1 агент","Email и Telegram","Хранение логов 1 месяц","Интервал от 5 мин"]'::jsonb,
    TRUE, 10
),
(
    'pro', 'Pro', 1990, 1000, 20, 10, 3, 10, 15, 365, 10,
    FALSE, 0, FALSE, TRUE, 60, 14, FALSE,
    TRUE, FALSE, FALSE, NULL,
    '1 990 ₽/мес',
    '["1000 проверок","20 агентов","14 дней пробного периода","Экспорт CSV","Интервал от 1 мин","Email и Telegram"]'::jsonb,
    TRUE, 20
),
(
    'business', 'Business', NULL, 999999, 999999, 50, 20, 50, 9999, 730, 50,
    FALSE, 0, TRUE, TRUE, 30, 0, TRUE,
    FALSE, TRUE, TRUE, NULL,
    'По запросу',
    '["Лимиты — индивидуально / по запросу","Агенты — индивидуально","Email, Telegram и вебхуки","Приоритетная поддержка","Экспорт CSV","Интервал от 30 с"]'::jsonb,
    TRUE, 30
),
(
    'trial', 'Пробный Pro', 0, 1000, 20, 10, 3, 10, 15, 365, 10,
    FALSE, 0, FALSE, TRUE, 60, 14, FALSE,
    FALSE, FALSE, FALSE, NULL,
    'Бесплатно',
    '[]'::jsonb,
    FALSE, 40
)
ON CONFLICT (id) DO NOTHING;
