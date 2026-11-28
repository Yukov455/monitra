package main

import "os"

type Config struct {
	DatabaseURL  string
	RedisURL     string
	ScanInterval string
}

func LoadConfig() Config {
	return Config{
		DatabaseURL:  getenv("DATABASE_URL", "postgres://monitra:monitra@localhost:5432/monitra?sslmode=disable"),
		RedisURL:     getenv("REDIS_URL", "redis://localhost:6379/0"),
		ScanInterval: getenv("SCAN_INTERVAL", "10s"),
	}
}

func getenv(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
