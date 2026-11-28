package main

import (
	"log"
	"os"
	"os/signal"
	"syscall"

	"monitra/agent/internal/config"
	"monitra/agent/internal/service"
)

func main() {
	cfgPath := os.Getenv("MONITRA_AGENT_CONFIG")
	if cfgPath == "" {
		cfgPath = "/etc/monitra/agent.yaml"
	}
	cfg, err := config.Load(cfgPath)
	if err != nil {
		log.Fatalf("config: %v", err)
	}
	svc := service.New(cfg)
	go func() {
		if err := svc.Run(); err != nil {
			log.Fatalf("agent: %v", err)
		}
	}()
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	svc.Stop()
}
