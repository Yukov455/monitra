package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/redis/go-redis/v9"
)

type logLine struct {
	Timestamp  string                 `json:"timestamp"`
	Host       string                 `json:"host"`
	Service    string                 `json:"service"`
	Level      string                 `json:"level"`
	Message    string                 `json:"message"`
	Attributes map[string]interface{} `json:"attributes"`
}

func main() {
	addr := getenv("INGEST_ADDR", ":8081")
	dbURL := getenv("DATABASE_URL", "postgres://monitra:monitra@localhost:5432/monitra?sslmode=disable")
	redisURL := getenv("REDIS_URL", "redis://localhost:6379/0")
	aesKey := getenv("INGEST_AES_KEY", "monitra-dev-ingest-key-32bytes!!")
	if strings.EqualFold(getenv("ENV", "development"), "production") && aesKey == "monitra-dev-ingest-key-32bytes!!" {
		log.Fatal("INGEST_AES_KEY must be set in production")
	}

	db, err := sql.Open("pgx", dbURL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer db.Close()

	opt, err := redis.ParseURL(redisURL)
	if err != nil {
		log.Fatalf("redis parse: %v", err)
	}
	rdb := redis.NewClient(opt)
	defer rdb.Close()

	mux := http.NewServeMux()
	registerMetrics(mux)
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"status":"ok"}`)
	})
	mux.HandleFunc("/ingest/v1/logs", metricsMiddleware(func(w http.ResponseWriter, r *http.Request) {
		handleLogs(w, r, db, rdb, []byte(aesKey))
	}))
	mux.HandleFunc("/ingest/v1/metrics", metricsMiddleware(func(w http.ResponseWriter, r *http.Request) {
		handleMetrics(w, r, db, rdb)
	}))
	mux.HandleFunc("/ingest/v1/telemetry", metricsMiddleware(func(w http.ResponseWriter, r *http.Request) {
		handleTelemetry(w, r, db, rdb, []byte(aesKey))
	}))

	log.Printf("ingest listening on %s (mtls=%v)", addr, mtlsEnabled())
	log.Fatal(http.ListenAndServe(addr, mtlsMiddleware(mux)))
}

func mtlsEnabled() bool {
	return strings.EqualFold(getenv("INGEST_MTLS_ENABLED", "false"), "true")
}

func mtlsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !mtlsEnabled() {
			next.ServeHTTP(w, r)
			return
		}
		path := r.URL.Path
		if path == "/health" || path == "/ingest/health" {
			next.ServeHTTP(w, r)
			return
		}
		if strings.HasPrefix(path, "/ingest/") {
			verify := strings.ToUpper(strings.TrimSpace(r.Header.Get("X-SSL-Client-Verify")))
			if verify != "SUCCESS" {
				http.Error(w, "client certificate required", http.StatusUnauthorized)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func handleLogs(w http.ResponseWriter, r *http.Request, db *sql.DB, rdb *redis.Client, aesKey []byte) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	orgID, err := authenticateAgent(r, db)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 10<<20))
	if err != nil {
		http.Error(w, "read body", http.StatusBadRequest)
		return
	}
	if r.Header.Get("X-Payload-Encrypted") == "true" {
		decryptKey := aesKey
		if token := agentToken(r); token != "" {
			decryptKey = []byte(token)
		}
		body, err = decryptAESGCM(body, decryptKey)
		if err != nil {
			http.Error(w, "decrypt failed", http.StatusBadRequest)
			return
		}
	}
	lines := strings.Split(string(body), "\n")
	accepted, rejected := 0, 0
	ctx := context.Background()
	host := r.Header.Get("X-Machine-Id")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		var entry logLine
		if err := json.Unmarshal([]byte(line), &entry); err != nil {
			rejected++
			continue
		}
		level := entry.Level
		if level == "" {
			level = "info"
		}
		attrs, _ := json.Marshal(entry.Attributes)
		_, err := db.ExecContext(ctx, `
			INSERT INTO logs (org_id, host, service, level, message, attributes)
			VALUES ($1, $2, $3, $4, $5, $6::jsonb)
		`, orgID, coalesce(entry.Host, host), entry.Service, level, entry.Message, string(attrs))
		if err != nil {
			rejected++
			continue
		}
		_ = rdb.XAdd(ctx, &redis.XAddArgs{
			Stream: "ingest:logs",
			Values: map[string]interface{}{
				"org_id": orgID, "host": host, "level": level, "message": entry.Message,
			},
		})
		accepted++
	}
	w.Header().Set("Content-Type", "application/json")
	fmt.Fprintf(w, `{"accepted":%d,"rejected":%d}`, accepted, rejected)
}

func handleMetrics(w http.ResponseWriter, r *http.Request, db *sql.DB, rdb *redis.Client) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	orgID, err := authenticateAgent(r, db)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}
	var payload struct {
		Host             string   `json:"host"`
		CPUUsagePercent  *float32 `json:"cpu_usage_percent"`
		RAMUsagePercent  *float32 `json:"ram_usage_percent"`
		DiskUsagePercent *float32 `json:"disk_usage_percent"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	host := coalesce(payload.Host, r.Header.Get("X-Machine-Id"))
	_, err = db.Exec(`
		INSERT INTO system_metrics (org_id, host, cpu_usage_percent, ram_usage_percent, disk_usage_percent)
		VALUES ($1, $2, $3, $4, $5)
	`, orgID, host, payload.CPUUsagePercent, payload.RAMUsagePercent, payload.DiskUsagePercent)
	if err != nil {
		http.Error(w, "insert failed", http.StatusInternalServerError)
		return
	}
	ctx := context.Background()
	_ = rdb.XAdd(ctx, &redis.XAddArgs{
		Stream: "ingest:metrics",
		Values: map[string]interface{}{"org_id": orgID, "host": host},
	})
	w.Header().Set("Content-Type", "application/json")
	fmt.Fprint(w, `{"accepted":1,"rejected":0}`)
}

func handleTelemetry(w http.ResponseWriter, r *http.Request, db *sql.DB, rdb *redis.Client, aesKey []byte) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	orgID, tokenHash, err := authenticateAgentWithHash(r, db)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
	if err != nil {
		http.Error(w, "read body", http.StatusBadRequest)
		return
	}
	decryptKey := aesKey
	if token := agentToken(r); token != "" {
		decryptKey = []byte(token)
	}
	if r.Header.Get("X-Payload-Encrypted") == "true" {
		body, err = decryptAESGCM(body, decryptKey)
		if err != nil {
			http.Error(w, "decrypt failed", http.StatusBadRequest)
			return
		}
	}
	var payload map[string]interface{}
	if err := json.Unmarshal(body, &payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	host := coalesce(strField(payload, "host"), r.Header.Get("X-Machine-Id"))
	if host == "" {
		http.Error(w, "missing host", http.StatusBadRequest)
		return
	}
	storageHost, checkID, err := ensureAgentBound(db, orgID, tokenHash, host)
	if err != nil {
		http.Error(w, "bind agent", http.StatusInternalServerError)
		return
	}
	payload["host"] = storageHost
	payload["reported_host"] = host
	stored, _ := json.Marshal(payload)
	ctx := context.Background()
	telemetryKey := fmt.Sprintf("monitra:telemetry:%s:%s", orgID, storageHost)
	hostsKey := fmt.Sprintf("monitra:telemetry:hosts:%s", orgID)
	_ = rdb.Set(ctx, telemetryKey, stored, 120*time.Second).Err()
	_ = rdb.SAdd(ctx, hostsKey, storageHost).Err()
	_ = rdb.Expire(ctx, hostsKey, 24*time.Hour).Err()
	now := time.Now().UTC()
	if checkID != "" {
		var prevStatus string
		_ = db.QueryRow(`
			SELECT status::text FROM checks WHERE id = $1::uuid AND org_id = $2::uuid
		`, checkID, orgID).Scan(&prevStatus)
		_, _ = db.Exec(`
			UPDATE checks SET status = 'up', last_checked_at = $1, updated_at = $1, name = $4, host = $4
			WHERE id = $2::uuid AND org_id = $3::uuid AND status != 'paused'
		`, now, checkID, orgID, storageHost)
		if prevStatus == "down" {
			_ = publishCheckEvent(ctx, rdb, checkID, orgID, "up", "телеметрия агента восстановлена")
		}
	}
	persistTelemetryMetrics(db, orgID, storageHost, checkID, payload)
	if hw, ok := payload["hardware"].(map[string]interface{}); ok {
		updateRackDCIM(db, orgID, storageHost, hw)
	}
	w.Header().Set("Content-Type", "application/json")
	fmt.Fprint(w, `{"ok":true}`)
}

func ensureAgentBound(db *sql.DB, orgID, tokenHash, reportedHost string) (storageHost, checkID string, err error) {
	reportedHost = strings.TrimSpace(reportedHost)
	if reportedHost == "" {
		return "", "", fmt.Errorf("empty host")
	}

	var tokenID string
	var hostLabel sql.NullString
	var existingCheckID sql.NullString
	err = db.QueryRow(`
		SELECT id::text, host_label, check_id::text FROM agent_tokens
		WHERE token_hash = $1 AND enabled = TRUE AND org_id = $2::uuid
		LIMIT 1
	`, tokenHash, orgID).Scan(&tokenID, &hostLabel, &existingCheckID)
	if err != nil {
		return "", "", err
	}

	if hostLabel.Valid && strings.TrimSpace(hostLabel.String) != "" {
		storageHost = strings.TrimSpace(hostLabel.String)
		if existingCheckID.Valid {
			checkID = existingCheckID.String
		}
		return storageHost, checkID, nil
	}

	storageHost = reportedHost
	err = db.QueryRow(`
		SELECT id::text FROM checks
		WHERE org_id = $1::uuid AND type = 'agent' AND host = $2
		LIMIT 1
	`, orgID, storageHost).Scan(&checkID)
	if err == sql.ErrNoRows {
		err = db.QueryRow(`
			INSERT INTO checks (org_id, name, type, host, interval_seconds, timeout_seconds, status)
			VALUES ($1::uuid, $2, 'agent', $2, 60, 30, 'pending')
			RETURNING id::text
		`, orgID, storageHost).Scan(&checkID)
		if err != nil {
			return "", "", err
		}
	} else if err != nil {
		return "", "", err
	}

	_, err = db.Exec(`
		UPDATE agent_tokens SET host_label = $1, name = $1, check_id = $2::uuid
		WHERE id = $3::uuid
	`, storageHost, checkID, tokenID)
	return storageHost, checkID, err
}

func strField(m map[string]interface{}, key string) string {
	if v, ok := m[key].(string); ok {
		return v
	}
	return ""
}

func authenticateAgent(r *http.Request, db *sql.DB) (string, error) {
	orgID, _, err := authenticateAgentWithHash(r, db)
	return orgID, err
}

func authenticateAgentWithHash(r *http.Request, db *sql.DB) (orgID, tokenHash string, err error) {
	token := agentToken(r)
	if token == "" {
		return "", "", fmt.Errorf("missing agent token")
	}
	pepper := getenv("INGEST_AES_KEY", "monitra-dev-ingest-key-32bytes!!")
	for _, hash := range agentTokenHashes(token, pepper) {
		var foundOrg string
		err := db.QueryRow(`
			SELECT org_id::text FROM agent_tokens
			WHERE token_hash = $1 AND enabled = TRUE
			LIMIT 1
		`, hash).Scan(&foundOrg)
		if err == nil {
			_, _ = db.Exec(`UPDATE agent_tokens SET last_seen_at = $1 WHERE token_hash = $2`, time.Now().UTC(), hash)
			return foundOrg, hash, nil
		}
	}
	return "", "", fmt.Errorf("invalid token")
}

func agentTokenHashes(token, pepper string) []string {
	legacy := fmt.Sprintf("%x", sha256.Sum256([]byte(token)))
	if pepper == "" || pepper == "monitra-dev-ingest-key-32bytes!!" {
		return []string{legacy}
	}
	mac := hmac.New(sha256.New, []byte(pepper))
	_, _ = mac.Write([]byte(token))
	peppered := fmt.Sprintf("%x", mac.Sum(nil))
	if subtle.ConstantTimeCompare([]byte(peppered), []byte(legacy)) == 1 {
		return []string{peppered}
	}
	return []string{peppered, legacy}
}

func publishCheckEvent(ctx context.Context, rdb *redis.Client, checkID, orgID, status, message string) error {
	payload, err := json.Marshal(map[string]interface{}{
		"check_id":    checkID,
		"org_id":      orgID,
		"status":      status,
		"response_ms": nil,
		"message":     message,
	})
	if err != nil {
		return err
	}
	return rdb.Publish(ctx, "check:events", payload).Err()
}

func agentToken(r *http.Request) string {
	token := r.Header.Get("X-Monitra-Token")
	if token == "" {
		token = r.Header.Get("X-Agent-Token")
	}
	return token
}

func decryptAESGCM(ciphertext, key []byte) ([]byte, error) {
	k := sha256.Sum256(key)
	block, err := aes.NewCipher(k[:])
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	if len(ciphertext) < gcm.NonceSize() {
		return nil, fmt.Errorf("ciphertext too short")
	}
	nonce, data := ciphertext[:gcm.NonceSize()], ciphertext[gcm.NonceSize():]
	return gcm.Open(nil, nonce, data, nil)
}

func coalesce(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

func nullIfEmpty(s string) interface{} {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

func getenv(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
