package main

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"time"
)

type CheckResult struct {
	CheckID     string
	OrgID       string
	Status      string
	ResponseMS  *int
	StatusCode  uint16
	Error       string
	CheckedAt   time.Time
}

type Executor struct {
	client *http.Client
}

func NewExecutor(cfg Config) *Executor {
	return &Executor{
		client: &http.Client{
			Timeout: 30 * time.Second,
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if len(via) >= 5 {
					return fmt.Errorf("too many redirects")
				}
				return nil
			},
		},
	}
}

// checkTypeKind maps a check type string to the executor runner name.
func checkTypeKind(checkType string) string {
	switch strings.ToLower(checkType) {
	case "tcp", "port":
		return "tcp"
	case "ping":
		return "ping"
	case "dns":
		return "dns"
	case "ssl":
		return "ssl"
	case "heartbeat":
		return "heartbeat"
	default:
		return "http"
	}
}

func (e *Executor) Run(ctx context.Context, c Check) CheckResult {
	start := time.Now()
	res := CheckResult{
		CheckID:   c.ID.String(),
		OrgID:     c.OrgID.String(),
		CheckedAt: start,
		Status:    "down",
	}

	timeout := time.Duration(c.TimeoutSeconds) * time.Second
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	switch checkTypeKind(c.Type) {
	case "tcp":
		e.runTCP(ctx, c, &res, start)
	case "ping":
		e.runPing(ctx, c, &res, start)
	case "dns":
		e.runDNS(ctx, c, &res, start)
	case "ssl":
		e.runSSL(ctx, c, &res, start)
	case "heartbeat":
		res.Status = "pending"
		res.Error = "passive heartbeat"
	default:
		e.runHTTP(ctx, c, &res, start)
	}
	return res
}

func (e *Executor) runHTTP(ctx context.Context, c Check, res *CheckResult, start time.Time) {
	if c.URL == nil || *c.URL == "" {
		res.Error = "missing url"
		return
	}
	req, err := http.NewRequestWithContext(ctx, c.Method, *c.URL, nil)
	if err != nil {
		res.Error = err.Error()
		return
	}
	resp, err := e.client.Do(req)
	elapsed := int(time.Since(start).Milliseconds())
	res.ResponseMS = &elapsed
	if err != nil {
		res.Error = err.Error()
		return
	}
	defer resp.Body.Close()
	res.StatusCode = uint16(resp.StatusCode)
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))

	ok := false
	for _, code := range c.ExpectedCodes {
		if int(code) == resp.StatusCode {
			ok = true
			break
		}
	}
	if !ok {
		res.Error = fmt.Sprintf("unexpected status %d", resp.StatusCode)
		return
	}
	if c.Keyword != nil && *c.Keyword != "" && !strings.Contains(string(body), *c.Keyword) {
		res.Status = "degraded"
		res.Error = "keyword not found"
		return
	}
	res.Status = "up"
}

func (e *Executor) runTCP(ctx context.Context, c Check, res *CheckResult, start time.Time) {
	host := ""
	if c.Host != nil {
		host = *c.Host
	}
	port := 80
	if c.Port != nil {
		port = *c.Port
	}
	if host == "" {
		res.Error = "missing host"
		return
	}
	d := net.Dialer{Timeout: time.Duration(c.TimeoutSeconds) * time.Second}
	conn, err := d.DialContext(ctx, "tcp", fmt.Sprintf("%s:%d", host, port))
	elapsed := int(time.Since(start).Milliseconds())
	res.ResponseMS = &elapsed
	if err != nil {
		res.Error = err.Error()
		return
	}
	conn.Close()
	res.Status = "up"
}
