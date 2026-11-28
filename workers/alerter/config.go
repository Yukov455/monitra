package main

import "os"

type Config struct {
	DatabaseURL      string
	RedisURL         string
	SMTPHost         string
	SMTPPort         string
	SMTPFrom         string
	SMTPUser         string
	SMTPPassword     string
	SMTPSsl          bool
	SMTPStartTLS     bool
	TelegramBotToken string
	AppPublicURL     string
}

func LoadConfig() Config {
	return Config{
		DatabaseURL:      getenv("DATABASE_URL", "postgres://monitra:monitra@localhost:5432/monitra?sslmode=disable"),
		RedisURL:         getenv("REDIS_URL", "redis://localhost:6379/0"),
		SMTPHost:         getenv("SMTP_HOST", "localhost"),
		SMTPPort:         getenv("SMTP_PORT", "1025"),
		SMTPFrom:         getenv("SMTP_FROM", "noreply@localhost"),
		SMTPUser:         getenv("SMTP_USER", ""),
		SMTPPassword:     getenv("SMTP_PASSWORD", ""),
		SMTPSsl:          getenv("SMTP_SSL", "") == "true",
		SMTPStartTLS:     getenv("SMTP_STARTTLS", "") == "true",
		TelegramBotToken: getenv("TELEGRAM_BOT_TOKEN", ""),
		AppPublicURL:     getenv("APP_PUBLIC_URL", "http://localhost"),
	}
}

func getenv(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
