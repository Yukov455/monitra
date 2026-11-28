package main

import (
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"strings"
	"time"
)

func (e *Executor) runDNS(ctx context.Context, c Check, res *CheckResult, start time.Time) {
	host := ""
	if c.Host != nil && *c.Host != "" {
		host = *c.Host
	} else if c.URL != nil {
		host = strings.TrimPrefix(strings.TrimPrefix(*c.URL, "https://"), "http://")
		host = strings.Split(host, "/")[0]
	}
	if host == "" {
		res.Error = "missing host for dns check"
		return
	}
	r := net.Resolver{}
	_, err := r.LookupHost(ctx, host)
	elapsed := int(time.Since(start).Milliseconds())
	res.ResponseMS = &elapsed
	if err != nil {
		res.Error = err.Error()
		return
	}
	res.Status = "up"
}

func (e *Executor) runSSL(ctx context.Context, c Check, res *CheckResult, start time.Time) {
	host := ""
	port := 443
	if c.Host != nil && *c.Host != "" {
		host = *c.Host
	}
	if c.Port != nil {
		port = *c.Port
	}
	if host == "" && c.URL != nil {
		host = strings.TrimPrefix(strings.TrimPrefix(*c.URL, "https://"), "http://")
		host = strings.Split(host, ":")[0]
		host = strings.Split(host, "/")[0]
	}
	if host == "" {
		res.Error = "missing host for ssl check"
		return
	}
	dialer := net.Dialer{Timeout: time.Duration(c.TimeoutSeconds) * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", fmt.Sprintf("%s:%d", host, port))
	if err != nil {
		res.Error = err.Error()
		return
	}
	defer conn.Close()
	tlsConn := tls.Client(conn, &tls.Config{ServerName: host})
	if err := tlsConn.HandshakeContext(ctx); err != nil {
		res.Error = err.Error()
		return
	}
	certs := tlsConn.ConnectionState().PeerCertificates
	elapsed := int(time.Since(start).Milliseconds())
	res.ResponseMS = &elapsed
	if len(certs) == 0 {
		res.Error = "no certificate"
		return
	}
	if time.Now().After(certs[0].NotAfter) {
		res.Error = "certificate expired"
		return
	}
	if time.Until(certs[0].NotAfter) < 7*24*time.Hour {
		res.Status = "degraded"
		res.Error = fmt.Sprintf("expires %s", certs[0].NotAfter.Format(time.RFC3339))
		return
	}
	res.Status = "up"
}
