package main

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

func TestLoadConfig(t *testing.T) {
	cfg := LoadConfig()
	if cfg.ScanInterval == "" {
		t.Fatal("expected scan interval")
	}
}

func TestPingHost(t *testing.T) {
	host := "example.com"
	url := "https://example.org/health"
	bare := "10.0.0.5"

	if got := pingHost(Check{Host: &host}); got != "example.com" {
		t.Fatalf("host field: got %q", got)
	}
	if got := pingHost(Check{URL: &url}); got != "example.org" {
		t.Fatalf("url hostname: got %q", got)
	}
	if got := pingHost(Check{URL: &bare}); got != "10.0.0.5" {
		t.Fatalf("bare url: got %q", got)
	}
	if got := pingHost(Check{}); got != "" {
		t.Fatalf("empty: got %q", got)
	}
	// Host wins over URL
	if got := pingHost(Check{Host: &host, URL: &url}); got != "example.com" {
		t.Fatalf("host should win: got %q", got)
	}
}

func TestCheckTypeKind(t *testing.T) {
	cases := []struct {
		typ  string
		want string
	}{
		{"http", "http"},
		{"HTTPS", "http"},
		{"tcp", "tcp"},
		{"port", "tcp"},
		{"ping", "ping"},
		{"dns", "dns"},
		{"ssl", "ssl"},
		{"heartbeat", "heartbeat"},
		{"keyword", "http"},
		{"", "http"},
	}
	for _, tc := range cases {
		if got := checkTypeKind(tc.typ); got != tc.want {
			t.Fatalf("checkTypeKind(%q)=%q want %q", tc.typ, got, tc.want)
		}
	}
}

func TestExecutorHeartbeatNoNetwork(t *testing.T) {
	e := NewExecutor(LoadConfig())
	res := e.Run(context.Background(), Check{
		ID:             uuid.New(),
		OrgID:          uuid.New(),
		Name:           "hb",
		Type:           "heartbeat",
		TimeoutSeconds: 5,
		Method:         "GET",
	})
	if res.Status != "pending" {
		t.Fatalf("status=%q want pending", res.Status)
	}
	if res.Error != "passive heartbeat" {
		t.Fatalf("error=%q", res.Error)
	}
}

func TestExecutorMissingHTTPURL(t *testing.T) {
	e := NewExecutor(LoadConfig())
	res := e.Run(context.Background(), Check{
		ID:             uuid.New(),
		OrgID:          uuid.New(),
		Type:           "http",
		TimeoutSeconds: 2,
		Method:         "GET",
		ExpectedCodes:  []int32{200},
	})
	if res.Status != "down" {
		t.Fatalf("status=%q want down", res.Status)
	}
	if res.Error != "missing url" {
		t.Fatalf("error=%q want missing url", res.Error)
	}
}

func TestExecutorMissingTCPHost(t *testing.T) {
	e := NewExecutor(LoadConfig())
	res := e.Run(context.Background(), Check{
		ID:             uuid.New(),
		OrgID:          uuid.New(),
		Type:           "tcp",
		TimeoutSeconds: 2,
	})
	if res.Error != "missing host" {
		t.Fatalf("error=%q want missing host", res.Error)
	}
}
