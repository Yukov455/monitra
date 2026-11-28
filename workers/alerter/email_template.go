package main

import (
	"fmt"
	"html"
	"strings"
	"time"
)

type AlertData struct {
	CheckName  string
	CheckType  string
	CheckURL   string
	CheckHost  string
	CheckPort  *int
	CheckGroup string
	OrgName    string
	Status     string
	Message    string
	ResponseMS *int
	OccurredAt time.Time
	IncidentID string
	CheckID    string
	OrgID      string
	AppURL     string
}

func checkTypeLabelRu(t string) string {
	switch strings.ToLower(t) {
	case "http":
		return "HTTP"
	case "tcp":
		return "TCP"
	case "keyword":
		return "Ключевое слово"
	case "ping":
		return "Ping"
	case "port":
		return "Порт"
	case "heartbeat":
		return "Heartbeat"
	case "dns":
		return "DNS"
	case "ssl":
		return "SSL-сертификат"
	case "agent":
		return "Агент"
	default:
		if t == "" {
			return "—"
		}
		return strings.ToUpper(t)
	}
}

func statusMeta(status string) (label, headline, timeLabel, badgeBg, badgeColor string) {
	switch strings.ToLower(status) {
	case "up", "recovered":
		return "Восстановлен", "Проверка снова доступна", "Время восстановления", "#ecfdf5", "#059669"
	default:
		return "Недоступен", "Проверка перестала отвечать", "Время пропажи из сети", "#fef2f2", "#dc2626"
	}
}

func formatDateTimeRu(t time.Time) string {
	if t.IsZero() {
		t = time.Now().UTC()
	}
	loc, err := time.LoadLocation("Europe/Moscow")
	if err != nil {
		loc = time.FixedZone("MSK", 3*3600)
	}
	return t.In(loc).Format("02.01.2006 15:04:05") + " (МСК)"
}

func checkTarget(data AlertData) string {
	if data.CheckURL != "" {
		return data.CheckURL
	}
	if data.CheckHost != "" {
		if data.CheckPort != nil {
			return fmt.Sprintf("%s:%d", data.CheckHost, *data.CheckPort)
		}
		return data.CheckHost
	}
	return "—"
}

func dashboardURL(data AlertData) string {
	base := strings.TrimRight(data.AppURL, "/")
	if base == "" {
		base = "http://localhost"
	}
	if data.CheckID != "" {
		return fmt.Sprintf("%s/monitors/%s", base, data.CheckID)
	}
	return fmt.Sprintf("%s/dashboard", base)
}

func incidentsURL(data AlertData) string {
	base := strings.TrimRight(data.AppURL, "/")
	if base == "" {
		base = "http://localhost"
	}
	return base + "/incidents"
}

func AlertSubject(data AlertData) string {
	name := data.CheckName
	if name == "" {
		name = "Проверка"
	}
	switch strings.ToLower(data.Status) {
	case "up", "recovered":
		return fmt.Sprintf("Monitra: «%s» снова работает", name)
	default:
		return fmt.Sprintf("Monitra: «%s» недоступен", name)
	}
}

func FormatAlertPlain(data AlertData) string {
	statusLabel, headline, timeLabel, _, _ := statusMeta(data.Status)
	lines := []string{
		"Monitra — уведомление о мониторинге",
		"",
		headline,
		"",
		fmt.Sprintf("Статус: %s", statusLabel),
		fmt.Sprintf("Проверка: %s", data.CheckName),
		fmt.Sprintf("Тип: %s", checkTypeLabelRu(data.CheckType)),
		fmt.Sprintf("Адрес: %s", checkTarget(data)),
	}
	if data.OrgName != "" {
		lines = append(lines, fmt.Sprintf("Организация: %s", data.OrgName))
	}
	if data.CheckGroup != "" {
		lines = append(lines, fmt.Sprintf("Группа: %s", data.CheckGroup))
	}
	lines = append(lines, fmt.Sprintf("%s: %s", timeLabel, formatDateTimeRu(data.OccurredAt)))
	if data.Message != "" {
		lines = append(lines, fmt.Sprintf("Причина: %s", data.Message))
	}
	if data.ResponseMS != nil {
		lines = append(lines, fmt.Sprintf("Время отклика: %d мс", *data.ResponseMS))
	}
	lines = append(lines,
		"",
		fmt.Sprintf("Открыть проверку: %s", dashboardURL(data)),
		fmt.Sprintf("Инциденты: %s", incidentsURL(data)),
		"",
		"— Monitra",
	)
	return strings.Join(lines, "\n")
}

func FormatAlertHTML(data AlertData) string {
	statusLabel, headline, timeLabel, badgeBg, badgeColor := statusMeta(data.Status)
	occurred := formatDateTimeRu(data.OccurredAt)
	target := html.EscapeString(checkTarget(data))
	checkName := html.EscapeString(data.CheckName)
	orgName := html.EscapeString(data.OrgName)
	group := html.EscapeString(data.CheckGroup)
	message := html.EscapeString(data.Message)
	checkType := html.EscapeString(checkTypeLabelRu(data.CheckType))
	dashboardLink := html.EscapeString(dashboardURL(data))
	incidentsLink := html.EscapeString(incidentsURL(data))

	responseRow := ""
	if data.ResponseMS != nil {
		responseRow = fmt.Sprintf(`
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Время отклика</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">%d мс</td>
              </tr>`, *data.ResponseMS)
	}

	orgRow := ""
	if data.OrgName != "" {
		orgRow = fmt.Sprintf(`
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Организация</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">%s</td>
              </tr>`, orgName)
	}

	groupRow := ""
	if data.CheckGroup != "" {
		groupRow = fmt.Sprintf(`
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Группа</td>
                <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">%s</td>
              </tr>`, group)
	}

	messageBlock := ""
	if data.Message != "" {
		messageBlock = fmt.Sprintf(`
            <tr>
              <td colspan="2" style="padding:16px 18px;background:#f8fafc;border-radius:14px;">
                <div style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">Что произошло</div>
                <div style="font-size:15px;line-height:1.55;color:#0f172a;">%s</div>
              </td>
            </tr>`, message)
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>%s</title>
</head>
<body style="margin:0;padding:0;background:#eef2f8;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background:#eef2f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:600px;">
          <tr>
            <td style="padding-bottom:18px;">
              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#0f1729 0%%,#151f35 100%%);border-radius:18px 18px 0 0;overflow:hidden;">
                <tr>
                  <td style="padding:22px 24px 18px;">
                    <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">Monitra</div>
                    <div style="margin-top:4px;font-size:13px;color:#94a3b8;">Мониторинг инфраструктуры</div>
                  </td>
                  <td align="right" style="padding:22px 24px 18px;vertical-align:top;">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:%s;color:%s;font-size:12px;font-weight:700;">%s</span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="height:4px;background:linear-gradient(90deg,#06b6d4 0%%,#22d3ee 50%%,#0891b2 100%%);"></td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;border-radius:0 0 18px 18px;box-shadow:0 1px 3px rgba(15,23,41,0.06);border:1px solid rgba(15,23,41,0.05);">
              <table role="presentation" width="100%%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:28px 24px 8px;">
                    <div style="font-size:24px;line-height:1.25;font-weight:800;color:#0f1729;">%s</div>
                    <div style="margin-top:8px;font-size:15px;line-height:1.5;color:#64748b;">Уведомление отправлено автоматически при изменении статуса проверки.</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 24px 0;">
                    <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                      %s
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:160px;vertical-align:top;">Проверка</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:700;">%s</td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">Тип проверки</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;">%s</td>
                      </tr>
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">Адрес</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;word-break:break-all;">%s</td>
                      </tr>
                      %s
                      %s
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;vertical-align:top;">%s</td>
                        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:700;">%s</td>
                      </tr>
                      %s
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:24px 24px 8px;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="border-radius:12px;background:linear-gradient(135deg,#06b6d4 0%%,#0891b2 100%%);">
                          <a href="%s" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Открыть в Monitra</a>
                        </td>
                        <td style="padding-left:12px;">
                          <a href="%s" style="display:inline-block;padding:12px 16px;font-size:14px;font-weight:600;color:#0891b2;text-decoration:none;">Инциденты</a>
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
</html>`,
		html.EscapeString(headline),
		badgeBg, badgeColor, html.EscapeString(statusLabel),
		html.EscapeString(headline),
		messageBlock,
		checkName,
		checkType,
		target,
		orgRow,
		groupRow,
		html.EscapeString(timeLabel),
		html.EscapeString(occurred),
		responseRow,
		dashboardLink,
		incidentsLink,
	)
}

// Backward-compatible helper for telegram/webhook plain alerts.
func FormatAlert(name, status, msg string) string {
	data := AlertData{
		CheckName:  name,
		Status:     status,
		Message:    msg,
		OccurredAt: time.Now().UTC(),
	}
	return FormatAlertPlain(data)
}
