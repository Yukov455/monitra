package main

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Check struct {
	ID              uuid.UUID
	OrgID           uuid.UUID
	Name            string
	Type            string
	URL             *string
	Host            *string
	Port            *int
	Method          string
	TimeoutSeconds  int
	ExpectedCodes   []int32
	Keyword         *string
	IntervalSeconds int
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(url string) (*Store, error) {
	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		return nil, err
	}
	if _, err := pool.Exec(context.Background(), `SELECT set_config('app.worker_mode', '1', false)`); err != nil {
		pool.Close()
		return nil, err
	}
	return &Store{pool: pool}, nil
}

func (s *Store) Close() { s.pool.Close() }

func (s *Store) FetchDueChecks(ctx context.Context, limit int) ([]Check, error) {
	if limit <= 0 {
		limit = defaultBatchLimit
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, org_id, name, type::text, url, host, port, method,
		       timeout_seconds, expected_status_codes, keyword, interval_seconds
		FROM checks
		WHERE status != 'paused'
		  AND type::text NOT IN ('heartbeat', 'agent')
		  AND (last_checked_at IS NULL OR last_checked_at < NOW() - (interval_seconds || ' seconds')::interval)
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Check
	for rows.Next() {
		var c Check
		if err := rows.Scan(
			&c.ID, &c.OrgID, &c.Name, &c.Type, &c.URL, &c.Host, &c.Port, &c.Method,
			&c.TimeoutSeconds, &c.ExpectedCodes, &c.Keyword, &c.IntervalSeconds,
		); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

type HeartbeatCheck struct {
	ID              uuid.UUID
	OrgID           uuid.UUID
	IntervalSeconds int
	LastPingAt      *time.Time
}

func (s *Store) FetchHeartbeatsDue(ctx context.Context) ([]HeartbeatCheck, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, org_id, interval_seconds, last_checked_at
		FROM checks
		WHERE status != 'paused' AND type::text = 'heartbeat'
		  AND (updated_at IS NULL OR updated_at < NOW() - (interval_seconds || ' seconds')::interval)
		LIMIT 100
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []HeartbeatCheck
	for rows.Next() {
		var c HeartbeatCheck
		if err := rows.Scan(&c.ID, &c.OrgID, &c.IntervalSeconds, &c.LastPingAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

type AgentCheck struct {
	ID              uuid.UUID
	OrgID           uuid.UUID
	Host            string
	Name            string
	IntervalSeconds int
	LastSeenAt      *time.Time
	Status          string
}

func (s *Store) FetchAgentChecksDue(ctx context.Context) ([]AgentCheck, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT c.id, c.org_id, COALESCE(c.host, ''), c.name, c.interval_seconds, t.last_seen_at, c.status::text
		FROM checks c
		LEFT JOIN agent_tokens t ON t.check_id = c.id AND t.enabled = TRUE
		WHERE c.status != 'paused' AND c.type::text = 'agent'
		  AND (c.updated_at IS NULL OR c.updated_at < NOW() - (c.interval_seconds || ' seconds')::interval)
		LIMIT 100
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AgentCheck
	for rows.Next() {
		var c AgentCheck
		if err := rows.Scan(&c.ID, &c.OrgID, &c.Host, &c.Name, &c.IntervalSeconds, &c.LastSeenAt, &c.Status); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *Store) UpdateAgentCheckStatus(ctx context.Context, id uuid.UUID, status string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE checks SET status = $2::check_status, updated_at = $3
		WHERE id = $1
	`, id, status, time.Now().UTC())
	return err
}

func (s *Store) UpdateHeartbeatStatus(ctx context.Context, id uuid.UUID, status string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE checks SET status = $2::check_status, updated_at = $3
		WHERE id = $1
	`, id, status, time.Now().UTC())
	return err
}

func (s *Store) UpdateCheckStatus(ctx context.Context, id uuid.UUID, status string, ms *int, errMsg string) error {
	var degraded bool
	if status == "degraded" {
		degraded = true
		status = "up"
	}
	_, err := s.pool.Exec(ctx, `
		UPDATE checks SET
			status = $2::check_status,
			last_checked_at = $3,
			last_response_ms = $4,
			updated_at = $3
		WHERE id = $1
	`, id, status, time.Now().UTC(), ms)
	_ = degraded
	_ = errMsg
	return err
}

func (s *Store) InsertCheckResults(ctx context.Context, results []CheckResult) error {
	if len(results) == 0 {
		return nil
	}
	for _, r := range results {
		ms := (*int)(nil)
		if r.ResponseMS != nil {
			ms = r.ResponseMS
		}
		_, err := s.pool.Exec(ctx, `
			INSERT INTO check_results (check_id, org_id, checked_at, status, response_ms, status_code, error)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
		`, r.CheckID, r.OrgID, r.CheckedAt.UTC(), r.Status, ms, r.StatusCode, r.Error)
		if err != nil {
			return err
		}
	}
	return nil
}
