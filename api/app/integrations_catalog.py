"""Static integrations catalog — no auth/DB imports (honest availability flags)."""

# Real delivery channels backed by alert_channels / alerter workers.
AVAILABLE_IDS = frozenset({"email", "telegram", "webhook"})

CATALOG: list[dict] = [
    {
        "id": "email",
        "name": "Email",
        "description": "Уведомления о сбоях на почту — настраивается в контактах алертов",
        "category": "notifications",
        "configure_path": "/alert-contacts",
    },
    {
        "id": "telegram",
        "name": "Telegram",
        "description": "Мгновенные алерты в чат или бот Monitra",
        "category": "notifications",
        "configure_path": "/alert-contacts",
    },
    {
        "id": "webhook",
        "name": "Свой вебхук",
        "description": "JSON POST на любой HTTPS URL при инциденте",
        "category": "developer",
        "configure_path": "/alert-contacts",
    },
    {
        "id": "slack",
        "name": "Slack",
        "description": "Пока недоступно — используйте webhook или Telegram",
        "category": "notifications",
        "configure_path": None,
    },
    {
        "id": "discord",
        "name": "Discord",
        "description": "Пока недоступно — можно принять алерты через webhook",
        "category": "notifications",
        "configure_path": None,
    },
    {
        "id": "pagerduty",
        "name": "PagerDuty",
        "description": "Пока недоступно",
        "category": "incident",
        "configure_path": None,
    },
    {
        "id": "opsgenie",
        "name": "Opsgenie",
        "description": "Пока недоступно",
        "category": "incident",
        "configure_path": None,
    },
    {
        "id": "grafana",
        "name": "Grafana",
        "description": "Пока недоступно — метрики доступны через API и CSV",
        "category": "developer",
        "configure_path": None,
    },
    {
        "id": "zapier",
        "name": "Zapier",
        "description": "Пока недоступно — используйте webhook",
        "category": "automation",
        "configure_path": None,
    },
]


def integration_dict(item: dict) -> dict:
    available = item["id"] in AVAILABLE_IDS
    return {
        "id": item["id"],
        "name": item["name"],
        "description": item["description"],
        "connected": False,
        "available": available,
        "category": item["category"],
        "configure_path": item.get("configure_path") if available else None,
    }
