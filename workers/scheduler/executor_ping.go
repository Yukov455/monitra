package main

import (
	"context"
	"net/url"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

func pingHost(c Check) string {
	if c.Host != nil {
		if h := strings.TrimSpace(*c.Host); h != "" {
			return h
		}
	}
	if c.URL != nil {
		raw := strings.TrimSpace(*c.URL)
		if raw == "" {
			return ""
		}
		if strings.Contains(raw, "://") {
			u, err := url.Parse(raw)
			if err == nil && u.Hostname() != "" {
				return u.Hostname()
			}
		}
		return strings.TrimSuffix(raw, "/")
	}
	return ""
}

func (e *Executor) runPing(ctx context.Context, c Check, res *CheckResult, start time.Time) {
	host := pingHost(c)
	if host == "" {
		res.Error = "missing host"
		return
	}
	wait := c.TimeoutSeconds
	if wait < 1 {
		wait = 3
	}
	if wait > 30 {
		wait = 30
	}
	cmd := exec.CommandContext(ctx, "ping", "-c", "1", "-W", strconv.Itoa(wait), host)
	out, err := cmd.CombinedOutput()
	elapsed := int(time.Since(start).Milliseconds())
	res.ResponseMS = &elapsed
	if err != nil {
		msg := strings.TrimSpace(string(out))
		if msg == "" {
			msg = err.Error()
		}
		res.Error = msg
		return
	}
	res.Status = "up"
}
