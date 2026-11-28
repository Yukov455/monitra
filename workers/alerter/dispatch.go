package main

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/smtp"
	"strings"
	"time"
)

type Dispatcher struct {
	cfg Config
}

func NewDispatcher(cfg Config) *Dispatcher {
	return &Dispatcher{cfg: cfg}
}

func (d *Dispatcher) Dispatch(ctx context.Context, ch AlertChannel, data AlertData) error {
	plain := FormatAlertPlain(data)
	var err error
	switch ch.Type {
	case "email":
		var cfg struct {
			Recipients []string `json:"recipients"`
		}
		_ = json.Unmarshal(ch.Config, &cfg)
		if len(cfg.Recipients) == 0 {
			cfg.Recipients = []string{"alerts@demo.local"}
		}
		htmlBody := FormatAlertHTML(data)
		err = sendEmail(d.cfg, cfg.Recipients, AlertSubject(data), plain, htmlBody)
		if err != nil {
			emailsFailedTotal.Inc()
		} else {
			emailsSentTotal.Inc()
			alertsDispatchedTotal.WithLabelValues("email").Inc()
		}
		return err
	case "telegram":
		var cfg struct {
			ChatID string `json:"chat_id"`
		}
		_ = json.Unmarshal(ch.Config, &cfg)
		err = sendTelegram(d.cfg.TelegramBotToken, cfg.ChatID, plain)
		if err == nil {
			alertsDispatchedTotal.WithLabelValues("telegram").Inc()
		}
		return err
	case "webhook":
		var cfg struct {
			URL string `json:"url"`
		}
		_ = json.Unmarshal(ch.Config, &cfg)
		if cfg.URL == "" {
			return nil
		}
		err = postWebhook(ctx, cfg.URL, plain)
		if err == nil {
			alertsDispatchedTotal.WithLabelValues("webhook").Inc()
		}
		return err
	default:
		return nil
	}
}

func buildMIMEMessage(from string, to []string, subject, plain, htmlBody string) []byte {
	boundary := fmt.Sprintf("monitra-%d", time.Now().UnixNano())
	var sb strings.Builder
	sb.WriteString("From: " + from + "\r\n")
	sb.WriteString("To: " + strings.Join(to, ",") + "\r\n")
	sb.WriteString("Subject: " + mime.QEncoding.Encode("utf-8", subject) + "\r\n")
	sb.WriteString("MIME-Version: 1.0\r\n")
	sb.WriteString("Content-Type: multipart/alternative; boundary=" + boundary + "\r\n")
	sb.WriteString("\r\n")
	sb.WriteString("--" + boundary + "\r\n")
	sb.WriteString("Content-Type: text/plain; charset=UTF-8\r\n")
	sb.WriteString("Content-Transfer-Encoding: 8bit\r\n\r\n")
	sb.WriteString(plain + "\r\n")
	sb.WriteString("--" + boundary + "\r\n")
	sb.WriteString("Content-Type: text/html; charset=UTF-8\r\n")
	sb.WriteString("Content-Transfer-Encoding: 8bit\r\n\r\n")
	sb.WriteString(htmlBody + "\r\n")
	sb.WriteString("--" + boundary + "--\r\n")
	return []byte(sb.String())
}

func sendEmail(cfg Config, to []string, subject, plain, htmlBody string) error {
	msg := buildMIMEMessage(cfg.SMTPFrom, to, subject, plain, htmlBody)
	addr := cfg.SMTPHost + ":" + cfg.SMTPPort
	if cfg.SMTPSsl || cfg.SMTPStartTLS {
		return sendEmailClient(cfg, addr, to, msg, cfg.SMTPStartTLS && !cfg.SMTPSsl)
	}

	var auth smtp.Auth
	if cfg.SMTPUser != "" && cfg.SMTPPassword != "" {
		auth = smtp.PlainAuth("", cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPHost)
	}
	return smtp.SendMail(addr, auth, cfg.SMTPFrom, to, msg)
}

func sendEmailClient(cfg Config, addr string, to []string, msg []byte, startTLS bool) error {
	var conn net.Conn
	var err error
	if cfg.SMTPSsl {
		conn, err = tls.Dial("tcp", addr, &tls.Config{ServerName: cfg.SMTPHost})
	} else {
		conn, err = net.Dial("tcp", addr)
	}
	if err != nil {
		return err
	}
	defer conn.Close()

	c, err := smtp.NewClient(conn, cfg.SMTPHost)
	if err != nil {
		return err
	}
	defer c.Close()

	if startTLS {
		if err := c.StartTLS(&tls.Config{ServerName: cfg.SMTPHost}); err != nil {
			return err
		}
	}

	if cfg.SMTPUser != "" && cfg.SMTPPassword != "" {
		if err := c.Auth(smtp.PlainAuth("", cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPHost)); err != nil {
			return err
		}
	}

	if err := c.Mail(cfg.SMTPFrom); err != nil {
		return err
	}
	for _, rcpt := range to {
		if err := c.Rcpt(rcpt); err != nil {
			return err
		}
	}
	w, err := c.Data()
	if err != nil {
		return err
	}
	if _, err := io.Copy(w, strings.NewReader(string(msg))); err != nil {
		_ = w.Close()
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	return c.Quit()
}

func sendEmailTLS(cfg Config, addr string, to []string, msg []byte) error {
	return sendEmailClient(cfg, addr, to, msg, false)
}

func sendTelegram(token, chatID, text string) error {
	if token == "" || chatID == "" {
		return nil
	}
	url := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", token)
	payload := fmt.Sprintf(`{"chat_id":"%s","text":%q}`, chatID, text)
	resp, err := http.Post(url, "application/json", strings.NewReader(payload))
	if err != nil {
		return err
	}
	resp.Body.Close()
	return nil
}

func postWebhook(ctx context.Context, url, body string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, strings.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "text/plain; charset=utf-8")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	resp.Body.Close()
	return nil
}
