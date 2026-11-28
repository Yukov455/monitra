package service

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"monitra/agent/internal/buffer"
	"monitra/agent/internal/collectors"
	"monitra/agent/internal/config"
	"monitra/agent/internal/transport"
)

type Service struct {
	cfg   *config.Config
	stop  context.CancelFunc
	trans *transport.Client
	wal   *buffer.WAL
}

func New(cfg *config.Config) *Service {
	wal, _ := buffer.Open(filepath.Join(os.TempDir(), "monitra-agent-wal"))
	return &Service{
		cfg:   cfg,
		trans: transport.New(cfg, buildHTTPClient(cfg)),
		wal:   wal,
	}
}

func buildHTTPClient(cfg *config.Config) *http.Client {
	timeout := 15 * time.Second
	if cfg.TLSCert == "" || cfg.TLSKey == "" {
		return &http.Client{Timeout: timeout}
	}
	cert, err := tls.LoadX509KeyPair(cfg.TLSCert, cfg.TLSKey)
	if err != nil {
		log.Printf("mTLS cert load failed: %v", err)
		return &http.Client{Timeout: timeout}
	}
	tlsCfg := &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	if cfg.TLSCA != "" {
		caPEM, err := os.ReadFile(cfg.TLSCA)
		if err == nil {
			pool := x509.NewCertPool()
			pool.AppendCertsFromPEM(caPEM)
			tlsCfg.RootCAs = pool
		}
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: &http.Transport{TLSClientConfig: tlsCfg},
	}
}

func (s *Service) Run() error {
	ctx, cancel := context.WithCancel(context.Background())
	s.stop = cancel
	ticker := time.NewTicker(s.cfg.Interval)
	defer ticker.Stop()
	log.Printf("Monitra agent started (host=%s, interval=%s)", s.cfg.Host, s.cfg.Interval)
	s.flushWAL(ctx)
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			s.collectAndSend(ctx)
		}
	}
}

func (s *Service) flushWAL(ctx context.Context) {
	if s.wal == nil {
		return
	}
	lines, err := s.wal.Drain(500)
	if err != nil {
		return
	}
	for _, line := range lines {
		_ = s.trans.SendRawLogs(ctx, line)
	}
}

func (s *Service) Stop() {
	if s.stop != nil {
		s.stop()
	}
}

func (s *Service) collectAndSend(ctx context.Context) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("agent panic recovered: %v", r)
		}
	}()
	tel, err := collectors.CollectTelemetry(s.cfg.Host, s.cfg.Proxmox)
	if err == nil {
		if err := s.trans.SendTelemetry(ctx, tel); err != nil {
			log.Printf("telemetry send: %v", err)
		}
	}
	for _, src := range s.cfg.Logs {
		lines, err := collectors.TailFile(src.Path, 50)
		if err != nil {
			continue
		}
		if err := s.trans.SendLogs(ctx, src.Service, lines); err != nil {
			log.Printf("logs send (%s): %v", src.Path, err)
			if s.wal != nil {
				for _, line := range lines {
					_ = s.wal.Append([]byte(line))
				}
			}
		}
	}
}
