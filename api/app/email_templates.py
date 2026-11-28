"""HTML-шаблоны писем Monitra в фирменном стиле."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from html import escape
from zoneinfo import ZoneInfo

from app.config import settings

MSK = ZoneInfo("Europe/Moscow")

CHECK_TYPE_LABELS = {
    "http": "HTTP",
    "tcp": "TCP",
    "keyword": "Ключевое слово",
    "ping": "Ping",
    "port": "Порт",
    "heartbeat": "Heartbeat",
    "dns": "DNS",
    "ssl": "SSL-сертификат",
    "agent": "Агент",
}


@dataclass
class AlertEmailData:
    check_name: str
    status: str = "down"
    message: str = ""
    check_type: str = "http"
    check_url: str = ""
    check_host: str = ""
    check_port: int | None = None
    check_group: str = ""
    org_name: str = ""
    occurred_at: datetime | None = None
    response_ms: int | None = None
    check_id: str = ""
    app_url: str = "http://localhost"


def _format_dt(value: datetime | None) -> str:
    dt = value or datetime.now(tz=MSK)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=ZoneInfo("UTC"))
    return dt.astimezone(MSK).strftime("%d.%m.%Y %H:%M:%S") + " (МСК)"


def _check_target(data: AlertEmailData) -> str:
    if data.check_url:
        return data.check_url
    if data.check_host:
        if data.check_port:
            return f"{data.check_host}:{data.check_port}"
        return data.check_host
    return "—"


def _status_meta(status: str) -> tuple[str, str, str, str, str]:
    if status in {"up", "recovered"}:
        return (
            "Восстановлен",
            "Проверка снова доступна",
            "Время восстановления",
            "#ecfdf5",
            "#059669",
        )
    return (
        "Недоступен",
        "Проверка перестала отвечать",
        "Время пропажи из сети",
        "#fef2f2",
        "#dc2626",
    )


def alert_subject(data: AlertEmailData) -> str:
    name = data.check_name or "Проверка"
    if data.status in {"up", "recovered"}:
        return f"Monitra: «{name}» снова работает"
    return f"Monitra: «{name}» недоступен"


def alert_plain_text(data: AlertEmailData) -> str:
    status_label, headline, time_label, _, _ = _status_meta(data.status)
    lines = [
        "Monitra — уведомление о мониторинге",
        "",
        headline,
        "",
        f"Статус: {status_label}",
        f"Проверка: {data.check_name}",
        f"Тип: {CHECK_TYPE_LABELS.get(data.check_type, data.check_type or '—')}",
        f"Адрес: {_check_target(data)}",
    ]
    if data.org_name:
        lines.append(f"Организация: {data.org_name}")
    if data.check_group:
        lines.append(f"Группа: {data.check_group}")
    lines.append(f"{time_label}: {_format_dt(data.occurred_at)}")
    if data.message:
        lines.append(f"Причина: {data.message}")
    if data.response_ms is not None:
        lines.append(f"Время отклика: {data.response_ms} мс")
    base = data.app_url.rstrip("/")
    check_link = f"{base}/monitors/{data.check_id}" if data.check_id else f"{base}/dashboard"
    lines.extend(
        [
            "",
            f"Открыть проверку: {check_link}",
            f"Инциденты: {base}/incidents",
            "",
            "— Monitra",
        ]
    )
    return "\n".join(lines)


def alert_html(data: AlertEmailData) -> str:
    status_label, headline, time_label, badge_bg, badge_color = _status_meta(data.status)
    target = escape(_check_target(data))
    check_name = escape(data.check_name)
    org_name = escape(data.org_name)
    group = escape(data.check_group)
    message = escape(data.message)
    check_type = escape(CHECK_TYPE_LABELS.get(data.check_type, data.check_type or "—"))
    occurred = escape(_format_dt(data.occurred_at))
    base = data.app_url.rstrip("/")
    dashboard_link = escape(
        f"{base}/monitors/{data.check_id}" if data.check_id else f"{base}/dashboard"
    )
    incidents_link = escape(f"{base}/incidents")

    org_row = ""
    if data.org_name:
        org_row = f"""
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Организация</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">{org_name}</td>
              </tr>"""

    group_row = ""
    if data.check_group:
        group_row = f"""
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Группа</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">{group}</td>
              </tr>"""

    response_row = ""
    if data.response_ms is not None:
        response_row = f"""
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Время отклика</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">{data.response_ms} мс</td>
              </tr>"""

    message_block = ""
    if data.message:
        message_block = f"""
            <tr>
              <td colspan="2" style="padding:16px 18px;background:#f8fafc;border-radius:14px;">
                <div style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">Что произошло</div>
                <div style="font-size:15px;line-height:1.55;color:#0f172a;">{message}</div>
              </td>
            </tr>"""

    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{escape(headline)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f8;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;">
          <tr>
            <td style="padding-bottom:18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#0f1729 0%,#151f35 100%);border-radius:18px 18px 0 0;overflow:hidden;">
                <tr>
                  <td style="padding:22px 24px 18px;">
                    <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">Monitra</div>
                    <div style="margin-top:4px;font-size:13px;color:#94a3b8;">Мониторинг инфраструктуры</div>
                  </td>
                  <td align="right" style="padding:22px 24px 18px;vertical-align:top;">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:{badge_bg};color:{badge_color};font-size:12px;font-weight:700;">{escape(status_label)}</span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="height:4px;background:linear-gradient(90deg,#06b6d4 0%,#22d3ee 50%,#0891b2 100%);"></td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;border-radius:0 0 18px 18px;box-shadow:0 1px 3px rgba(15,23,41,0.06);border:1px solid rgba(15,23,41,0.05);">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:28px 24px 8px;">
                    <div style="font-size:24px;line-height:1.25;font-weight:800;color:#0f1729;">{escape(headline)}</div>
                    <div style="margin-top:8px;font-size:15px;line-height:1.5;color:#64748b;">Уведомление отправлено автоматически при изменении статуса проверки.</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 24px 0;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                      {message_block}
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Проверка</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:700;">{check_name}</td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">Тип проверки</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">{check_type}</td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">Адрес</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;word-break:break-all;">{target}</td>
                      </tr>
                      {org_row}
                      {group_row}
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">{escape(time_label)}</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:700;">{occurred}</td>
                      </tr>
                      {response_row}
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:24px 24px 8px;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="border-radius:12px;background:linear-gradient(135deg,#06b6d4 0%,#0891b2 100%);">
                          <a href="{dashboard_link}" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Открыть в Monitra</a>
                        </td>
                        <td style="padding-left:12px;">
                          <a href="{incidents_link}" style="display:inline-block;padding:12px 16px;font-size:14px;font-weight:600;color:#0891b2;text-decoration:none;">Инциденты</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 24px 28px;">
                    <div style="font-size:12px;line-height:1.6;color:#94a3b8;">
                      Если вы не ожидали это письмо, проверьте настройки контактов для алертов в личном кабинете Monitra.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 8px 0;text-align:center;font-size:12px;line-height:1.6;color:#94a3b8;">
              Monitra Community Edition
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def test_alert_email_data(contact_name: str) -> AlertEmailData:
    return AlertEmailData(
        check_name=f"Тестовая проверка ({contact_name})",
        status="down",
        message="Это тестовое уведомление. Если вы получили это письмо, SMTP настроен верно.",
        check_type="http",
        check_url="https://example.com/health",
        org_name="Демо-организация",
        check_group="production",
        occurred_at=datetime.now(tz=MSK),
        response_ms=842,
        app_url=settings.app_public_url,
    )
