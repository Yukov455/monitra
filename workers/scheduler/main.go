package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	wmetrics "github.com/monitra/workers/pkg/metrics"
)

func metricsAddr() string {
	if v := os.Getenv("METRICS_ADDR"); v != "" {
		return v
	}
	return ":9101"
}

func main() {
	cfg := LoadConfig()
	wmetrics.Listen(metricsAddr())
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	store, err := NewStore(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer store.Close()

	rdb := NewRedis(cfg.RedisURL)
	exec := NewExecutor(cfg)
	bp := &Backpressure{}

	interval, _ := time.ParseDuration(cfg.ScanInterval)
	if interval < time.Second {
		interval = 10 * time.Second
	}

	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	log.Printf("scheduler started, interval=%s (TimescaleDB check_results + backpressure)", interval)

	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				runCycle(ctx, store, rdb, exec, bp)
			}
		}
	}()

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	log.Println("scheduler shutting down")
}

func runCycle(ctx context.Context, store *Store, rdb *RedisClient, exec *Executor, bp *Backpressure) {
	start := time.Now()
	defer func() {
		cycleDuration.Observe(time.Since(start).Seconds())
	}()

	if n, err := rdb.PendingResultsLen(ctx); err == nil {
		bp.SetStreamLen(n)
	}
	if flushed, err := rdb.FlushPendingResults(ctx, store.InsertCheckResults); err != nil {
		log.Printf("flush pending check_results: %v", err)
		bp.OnInsertFail()
	} else if flushed > 0 {
		log.Printf("flushed %d pending check_results", flushed)
		bp.OnInsertOK()
	}

	if bp.ShouldSkipHeavyWork() {
		log.Printf("backpressure: skipping due checks (DB/Redis lag)")
		schedulerErrorsTotal.Inc()
		return
	}

	limit := bp.BatchLimit()
	checks, err := store.FetchDueChecks(ctx, limit)
	if err != nil {
		log.Printf("fetch checks: %v", err)
		schedulerErrorsTotal.Inc()
	} else if len(checks) > 0 {
		var results []CheckResult
		for _, c := range checks {
			res := exec.Run(ctx, c)
			results = append(results, res)
			if err := store.UpdateCheckStatus(ctx, c.ID, res.Status, res.ResponseMS, res.Error); err != nil {
				log.Printf("update check %s: %v", c.ID, err)
			}
			event := map[string]interface{}{
				"check_id":    c.ID.String(),
				"org_id":      c.OrgID.String(),
				"status":      res.Status,
				"response_ms": res.ResponseMS,
				"message":     res.Error,
			}
			_ = rdb.Publish(ctx, "check:events", event)
		}
		if err := store.InsertCheckResults(ctx, results); err != nil {
			log.Printf("check_results insert: %v — buffering to Redis stream", err)
			schedulerErrorsTotal.Inc()
			bp.OnInsertFail()
			if qerr := rdb.EnqueueResults(ctx, results); qerr != nil {
				log.Printf("enqueue check_results: %v", qerr)
			}
		} else {
			bp.OnInsertOK()
		}
		checksRunTotal.Add(float64(len(checks)))
		log.Printf("cycle complete: %d checks (batch limit %d)", len(checks), limit)
	}

	heartbeats, err := store.FetchHeartbeatsDue(ctx)
	if err != nil {
		log.Printf("fetch heartbeats: %v", err)
	} else {
		for _, hb := range heartbeats {
			grace := time.Duration(hb.IntervalSeconds*2) * time.Second
			stale := hb.LastPingAt == nil || time.Since(*hb.LastPingAt) > grace
			status := "up"
			if stale {
				status = "down"
			}
			if err := store.UpdateHeartbeatStatus(ctx, hb.ID, status); err != nil {
				log.Printf("heartbeat %s: %v", hb.ID, err)
			}
			event := map[string]interface{}{
				"check_id":    hb.ID.String(),
				"org_id":      hb.OrgID.String(),
				"status":      status,
				"response_ms": nil,
				"message":     "heartbeat stale",
			}
			if status == "up" {
				event["message"] = "heartbeat ok"
			}
			_ = rdb.Publish(ctx, "check:events", event)
		}
		if len(heartbeats) > 0 {
			log.Printf("heartbeat eval: %d checks", len(heartbeats))
		}
	}

	agents, err := store.FetchAgentChecksDue(ctx)
	if err != nil {
		log.Printf("fetch agents: %v", err)
	} else {
		for _, ag := range agents {
			grace := time.Duration(ag.IntervalSeconds*2) * time.Second
			if grace < 45*time.Second {
				grace = 45 * time.Second
			}
			if grace > 90*time.Second {
				grace = 90 * time.Second
			}
			stale := ag.LastSeenAt == nil || time.Since(*ag.LastSeenAt) > grace
			status := "up"
			msg := "agent telemetry ok"
			if stale {
				status = "down"
				if ag.LastSeenAt == nil {
					msg = "телеметрия агента не поступала"
				} else {
					msg = "телеметрия агента пропала"
				}
			}
			if status == ag.Status {
				continue
			}
			if err := store.UpdateAgentCheckStatus(ctx, ag.ID, status); err != nil {
				log.Printf("agent check %s: %v", ag.ID, err)
				continue
			}
			event := map[string]interface{}{
				"check_id":    ag.ID.String(),
				"org_id":      ag.OrgID.String(),
				"status":      status,
				"response_ms": nil,
				"message":     msg,
			}
			if status == "up" {
				event["message"] = "телеметрия агента восстановлена"
			}
			_ = rdb.Publish(ctx, "check:events", event)
		}
		if len(agents) > 0 {
			log.Printf("agent eval: %d checks", len(agents))
		}
	}
}
