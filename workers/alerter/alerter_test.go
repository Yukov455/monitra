package main

import (
	"strings"
	"testing"
	"time"
)

func TestFormatAlertPlain(t *testing.T) {
	data := AlertData{
		CheckName:  "API Gateway",
		CheckType:  "http",
		CheckURL:   "https://api.example.com/health",
		OrgName:    "Acme",
		Status:     "down",
		Message:    "timeout",
		OccurredAt: time.Date(2026, 5, 28, 12, 0, 0, 0, time.UTC),
		AppURL:     "https://monitra.example.com",
	}
	s := FormatAlertPlain(data)
	if s == "" {
		t.Fatal("empty alert")
	}
	for _, want := range []string{
		"Проверка перестала отвечать",
		"API Gateway",
		"Время пропажи из сети",
		"timeout",
		"https://monitra.example.com",
	} {
		if !strings.Contains(s, want) {
			t.Fatalf("plain text missing %q: %s", want, s)
		}
	}
}

func TestFormatAlertHTML(t *testing.T) {
	data := AlertData{
		CheckName:  "VIRT1",
		CheckType:  "agent",
		CheckHost:  "10.0.0.10",
		OrgName:    "Acme",
		Status:     "down",
		Message:    "телеметрия агента пропала",
		OccurredAt: time.Date(2026, 5, 28, 12, 0, 0, 0, time.UTC),
		CheckID:    "00000000-0000-4000-8000-000000000001",
		AppURL:     "https://monitra.example.com",
	}
	html := FormatAlertHTML(data)
	for _, want := range []string{
		"lang=\"ru\"",
		"Monitra",
		"Недоступен",
		"телеметрия агента пропала",
		"10.0.0.10",
		"Открыть в Monitra",
	} {
		if !strings.Contains(html, want) {
			t.Fatalf("html missing %q", want)
		}
	}
}

func TestAlertSubject(t *testing.T) {
	down := AlertSubject(AlertData{CheckName: "DB", Status: "down"})
	if !strings.Contains(down, "недоступен") {
		t.Fatalf("unexpected subject: %s", down)
	}
	up := AlertSubject(AlertData{CheckName: "DB", Status: "recovered"})
	if !strings.Contains(up, "снова работает") {
		t.Fatalf("unexpected subject: %s", up)
	}
}

func TestFormatAlertLegacy(t *testing.T) {
	s := FormatAlert("API", "down", "timeout")
	if s == "" {
		t.Fatal("empty alert")
	}
}

func TestDefaultIncidentMessage(t *testing.T) {
	if got := defaultIncidentMessage(""); got != "Monitor is DOWN" {
		t.Fatalf("empty: %q", got)
	}
	if got := defaultIncidentMessage("   "); got != "Monitor is DOWN" {
		t.Fatalf("blank: %q", got)
	}
	if got := defaultIncidentMessage("timeout"); got != "timeout" {
		t.Fatalf("custom: %q", got)
	}
}

func TestIncidentStatusHelpers(t *testing.T) {
	if !isDownStatus("down") || !isDownStatus("DOWN") {
		t.Fatal("isDownStatus")
	}
	if isDownStatus("up") {
		t.Fatal("up is not down")
	}
	if !isRecoveryStatus("up") || !isRecoveryStatus("UP") {
		t.Fatal("isRecoveryStatus")
	}
	if isRecoveryStatus("down") {
		t.Fatal("down is not recovery")
	}
	if !shouldDispatchDownAlert(true) {
		t.Fatal("new incident should alert")
	}
	if shouldDispatchDownAlert(false) {
		t.Fatal("duplicate open should not re-alert")
	}
}

func TestCheckTypeLabelAndStatusMeta(t *testing.T) {
	if checkTypeLabelRu("http") != "HTTP" {
		t.Fatal("http label")
	}
	if checkTypeLabelRu("agent") != "Агент" {
		t.Fatal("agent label")
	}
	label, headline, _, _, _ := statusMeta("down")
	if label != "Недоступен" || !strings.Contains(headline, "перестала") {
		t.Fatalf("down meta: %s / %s", label, headline)
	}
	label, headline, _, _, _ = statusMeta("recovered")
	if label != "Восстановлен" || !strings.Contains(headline, "доступна") {
		t.Fatalf("recovered meta: %s / %s", label, headline)
	}
}

func TestDashboardAndIncidentsURL(t *testing.T) {
	data := AlertData{AppURL: "https://monitra.example.com/", CheckID: "abc"}
	if got := dashboardURL(data); got != "https://monitra.example.com/monitors/abc" {
		t.Fatalf("dashboardURL: %s", got)
	}
	if got := incidentsURL(data); got != "https://monitra.example.com/incidents" {
		t.Fatalf("incidentsURL: %s", got)
	}
}
