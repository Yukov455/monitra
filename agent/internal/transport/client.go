package transport

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"monitra/agent/internal/config"
)

type Client struct {
	cfg    *config.Config
	client *http.Client
}

func New(cfg *config.Config, client *http.Client) *Client {
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	return &Client{
		cfg:    cfg,
		client: client,
	}
}

func (c *Client) SendTelemetry(ctx context.Context, payload interface{}) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	encrypted, err := encryptAESGCM(body, []byte(c.cfg.Token))
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.Server+"/ingest/v1/telemetry", bytes.NewReader(encrypted))
	if err != nil {
		return err
	}
	c.setHeaders(req)
	req.Header.Set("X-Payload-Encrypted", "true")
	req.Header.Set("Content-Type", "application/octet-stream")
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("telemetry: %s %s", resp.Status, string(b))
	}
	return nil
}

func (c *Client) SendMetrics(ctx context.Context, metrics interface{}) error {
	body, _ := json.Marshal(metrics)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.Server+"/ingest/v1/metrics", bytes.NewReader(body))
	if err != nil {
		return err
	}
	c.setHeaders(req)
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("metrics: %s %s", resp.Status, string(b))
	}
	return nil
}

func (c *Client) SendLogs(ctx context.Context, service string, lines []string) error {
	if len(lines) == 0 {
		return nil
	}
	var buf bytes.Buffer
	for _, line := range lines {
		entry := map[string]interface{}{
			"timestamp": time.Now().UTC().Format(time.RFC3339),
			"host":      c.cfg.Host,
			"service":   service,
			"level":     "info",
			"message":   line,
		}
		b, _ := json.Marshal(entry)
		buf.Write(b)
		buf.WriteByte('\n')
	}
	payload := buf.Bytes()
	encrypted, err := encryptAESGCM(payload, []byte(c.cfg.Token))
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.Server+"/ingest/v1/logs", bytes.NewReader(encrypted))
	if err != nil {
		return err
	}
	c.setHeaders(req)
	req.Header.Set("X-Payload-Encrypted", "true")
	req.Header.Set("Content-Type", "application/octet-stream")
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("logs: %s %s", resp.Status, string(b))
	}
	return nil
}

func (c *Client) SendRawLogs(ctx context.Context, raw []byte) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.Server+"/ingest/v1/logs", bytes.NewReader(raw))
	if err != nil {
		return err
	}
	c.setHeaders(req)
	req.Header.Set("Content-Type", "application/octet-stream")
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	resp.Body.Close()
	return nil
}

func (c *Client) setHeaders(req *http.Request) {
	req.Header.Set("X-Monitra-Token", c.cfg.Token)
	req.Header.Set("X-Machine-Id", c.cfg.Host)
	req.Header.Set("X-Agent-Version", "1.0.0")
	if strings.HasPrefix(c.cfg.Server, "https") {
		// TLS handled by http.Client default transport
	}
}

func encryptAESGCM(plaintext, key []byte) ([]byte, error) {
	k := sha256.Sum256(key)
	block, err := aes.NewCipher(k[:])
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return gcm.Seal(nonce, nonce, plaintext, nil), nil
}
