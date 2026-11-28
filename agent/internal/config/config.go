package config

import (
	"os"
	"time"

	"gopkg.in/yaml.v3"
)

type Config struct {
	Server   string         `yaml:"server"`
	Token    string         `yaml:"token"`
	Interval time.Duration  `yaml:"interval"`
	Host     string         `yaml:"host"`
	Logs     []LogSource    `yaml:"logs"`
	Proxmox  *ProxmoxConfig `yaml:"proxmox"`
	TLSCert  string         `yaml:"tls_cert"`
	TLSKey   string         `yaml:"tls_key"`
	TLSCA    string         `yaml:"tls_ca"`
}

type ProxmoxConfig struct {
	Enabled     bool   `yaml:"enabled"`
	Host        string `yaml:"host"`
	Port        int    `yaml:"port"`
	TokenID     string `yaml:"token_id"`
	TokenSecret string `yaml:"token_secret"`
	VerifySSL   bool   `yaml:"verify_ssl"`
}

type LogSource struct {
	Path    string `yaml:"path"`
	Service string `yaml:"service"`
}

func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return defaultConfig(), nil
	}
	var cfg Config
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return nil, err
	}
	if cfg.Interval == 0 {
		cfg.Interval = 10 * time.Second
	}
	if cfg.Server == "" {
		cfg.Server = "http://localhost"
	}
	if cfg.Host == "" {
		cfg.Host, _ = os.Hostname()
	}
	if cfg.Token == "" {
		cfg.Token = os.Getenv("MONITRA_AGENT_TOKEN")
	}
	cfg.applyProxmoxEnv()
	if cfg.Proxmox != nil {
		cfg.Proxmox.normalize()
	}
	return &cfg, nil
}

func (p *ProxmoxConfig) normalize() {
	if p.Host == "" {
		p.Host = "127.0.0.1"
	}
	if p.Port == 0 {
		p.Port = 8006
	}
}

func (c *Config) applyProxmoxEnv() {
	if c.Proxmox == nil && os.Getenv("MONITRA_PROXMOX_TOKEN_ID") == "" {
		return
	}
	if c.Proxmox == nil {
		c.Proxmox = &ProxmoxConfig{}
	}
	if v := os.Getenv("MONITRA_PROXMOX_ENABLED"); v == "1" || v == "true" {
		c.Proxmox.Enabled = true
	}
	if v := os.Getenv("MONITRA_PROXMOX_HOST"); v != "" {
		c.Proxmox.Host = v
	}
	if v := os.Getenv("MONITRA_PROXMOX_TOKEN_ID"); v != "" {
		c.Proxmox.TokenID = v
	}
	if v := os.Getenv("MONITRA_PROXMOX_TOKEN_SECRET"); v != "" {
		c.Proxmox.TokenSecret = v
	}
	if c.Proxmox.TokenID != "" && c.Proxmox.TokenSecret != "" {
		c.Proxmox.Enabled = true
	}
	c.Proxmox.normalize()
}

func defaultConfig() *Config {
	cfg := &Config{
		Server:   "http://localhost:8081",
		Interval: 10 * time.Second,
		Host:     "localhost",
		Token:    os.Getenv("MONITRA_AGENT_TOKEN"),
	}
	cfg.applyProxmoxEnv()
	return cfg
}
