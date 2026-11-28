package main

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	wmetrics "github.com/monitra/workers/pkg/metrics"
)

func metricsAddr() string {
	if v := os.Getenv("METRICS_ADDR"); v != "" {
		return v
	}
	return ":9102"
}

type CheckEvent struct {
	CheckID    string `json:"check_id"`
	OrgID      string `json:"org_id"`
	Status     string `json:"status"`
	ResponseMS *int   `json:"response_ms"`
	Message    string `json:"message"`
}

func main() {
	cfg := LoadConfig()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	store, err := NewStore(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer store.Close()

	opt, _ := redis.ParseURL(cfg.RedisURL)
	rdb := redis.NewClient(opt)
	sub := rdb.Subscribe(ctx, "check:events")

	dispatcher := NewDispatcher(cfg)

	wmetrics.Listen(metricsAddr())

	log.Println("alerter started, listening on check:events")

	go func() {
		ch := sub.Channel()
		for msg := range ch {
			var ev CheckEvent
			if err := json.Unmarshal([]byte(msg.Payload), &ev); err != nil {
				log.Printf("parse event: %v", err)
				continue
			}
			handleEvent(ctx, store, dispatcher, cfg, ev)
		}
	}()

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	log.Println("alerter shutting down")
}

func buildAlertData(check *CheckInfo, ev CheckEvent, status string, incidentID uuid.UUID, appURL string) AlertData {
	msg := ev.Message
	if status == "recovered" {
		if msg == "" || msg == "Monitor is back UP" {
			msg = "Проверка снова отвечает штатно"
		}
	} else if msg == "" {
		msg = "Проверка не отвечает"
	}
	return AlertData{
		CheckName:  check.Name,
		CheckType:  check.Type,
		CheckURL:   check.URL,
		CheckHost:  check.Host,
		CheckPort:  check.Port,
		CheckGroup: check.GroupName,
		OrgName:    check.OrgName,
		Status:     status,
		Message:    msg,
		ResponseMS: ev.ResponseMS,
		OccurredAt: time.Now().UTC(),
		IncidentID: incidentID.String(),
		CheckID:    check.ID.String(),
		OrgID:      check.OrgID.String(),
		AppURL:     appURL,
	}
}

func handleEvent(ctx context.Context, store *Store, d *Dispatcher, cfg Config, ev CheckEvent) {
	checkID, err := uuid.Parse(ev.CheckID)
	if err != nil {
		return
	}
	orgID, _ := uuid.Parse(ev.OrgID)

	check, err := store.GetCheck(ctx, checkID)
	if err != nil {
		log.Printf("get check: %v", err)
		return
	}

	if isDownStatus(ev.Status) {
		inc, isNew, err := store.OpenIncident(ctx, checkID, orgID, ev.Message)
		if err != nil {
			log.Printf("open incident: %v", err)
			return
		}
		if isNew {
			incidentsOpenedTotal.Inc()
			if err := store.CreateTaskFromIncident(ctx, inc, orgID, checkID, check.Name, ev.Message); err != nil {
				log.Printf("auto task: %v", err)
			}
		}
		if !shouldDispatchDownAlert(isNew) {
			return
		}
		alertData := buildAlertData(check, ev, "down", inc, cfg.AppPublicURL)
		channels, _ := store.AlertChannelsForCheck(ctx, checkID, orgID)
		for _, ch := range channels {
			if err := d.Dispatch(ctx, ch, alertData); err != nil {
				log.Printf("dispatch %s: %v", ch.Type, err)
			}
		}
		log.Printf("incident opened %s for %s", inc, check.Name)
	} else if isRecoveryStatus(ev.Status) {
		_ = store.ResolveOpenIncidents(ctx, checkID)
		alertData := buildAlertData(check, ev, "recovered", uuid.Nil, cfg.AppPublicURL)
		channels, _ := store.AlertChannelsForCheck(ctx, checkID, orgID)
		for _, ch := range channels {
			if err := d.Dispatch(ctx, ch, alertData); err != nil {
				log.Printf("dispatch %s: %v", ch.Type, err)
			}
		}
	}
}
