package main

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type CheckInfo struct {
	ID        uuid.UUID
	Name      string
	Type      string
	URL       string
	Host      string
	Port      *int
	GroupName string
	OrgID     uuid.UUID
	OrgName   string
}

type AlertChannel struct {
	ID     uuid.UUID
	Type   string
	Config []byte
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

func (s *Store) GetCheck(ctx context.Context, id uuid.UUID) (*CheckInfo, error) {
	var c CheckInfo
	err := s.pool.QueryRow(ctx, `
		SELECT c.id, c.name, c.type::text, COALESCE(c.url, ''), COALESCE(c.host, ''), c.port,
		       COALESCE(c.group_name, ''), c.org_id, o.name
		FROM checks c
		JOIN organizations o ON o.id = c.org_id
		WHERE c.id = $1
	`, id).Scan(&c.ID, &c.Name, &c.Type, &c.URL, &c.Host, &c.Port, &c.GroupName, &c.OrgID, &c.OrgName)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (s *Store) OpenIncident(ctx context.Context, checkID, orgID uuid.UUID, msg string) (uuid.UUID, bool, error) {
	var existing uuid.UUID
	err := s.pool.QueryRow(ctx, `
		SELECT id FROM incidents WHERE check_id = $1 AND status IN ('open','acknowledged') LIMIT 1
	`, checkID).Scan(&existing)
	if err == nil {
		return existing, false, nil
	}
	id := uuid.New()
	msg = defaultIncidentMessage(msg)
	_, err = s.pool.Exec(ctx, `
		INSERT INTO incidents (id, check_id, org_id, status, message, started_at)
		VALUES ($1, $2, $3, 'open', $4, $5)
	`, id, checkID, orgID, msg, time.Now().UTC())
	return id, true, err
}

func (s *Store) CreateTaskFromIncident(
	ctx context.Context,
	incidentID, orgID, checkID uuid.UUID,
	checkName, message string,
) error {
	var exists int
	_ = s.pool.QueryRow(ctx, `
		SELECT 1 FROM tasks WHERE related_incident_id = $1 LIMIT 1
	`, incidentID).Scan(&exists)
	if exists == 1 {
		return nil
	}
	var creator uuid.UUID
	_ = s.pool.QueryRow(ctx, `
		SELECT user_id FROM org_members WHERE org_id = $1 ORDER BY created_at LIMIT 1
	`, orgID).Scan(&creator)
	title := "Incident: " + checkName
	_, err := s.pool.Exec(ctx, `
		INSERT INTO tasks (
			org_id, title, description, type, priority, status, creator_id,
			related_incident_id, related_check_id, tags,
			sla_reaction_deadline, sla_resolution_deadline
		)
		SELECT
			$1, $2, $3, 'incident', 'high', 'new', $4,
			$5, $6, ARRAY['auto','incident'],
			NOW() + (COALESCE(sp.reaction_time_minutes, 30) || ' minutes')::interval,
			NOW() + (COALESCE(sp.resolution_time_minutes, 480) || ' minutes')::interval
		FROM sla_policies sp
		WHERE sp.org_id = $1 AND sp.priority = 'high'
		LIMIT 1
	`, orgID, title, message, creator, incidentID, checkID)
	if err != nil {
		_, err = s.pool.Exec(ctx, `
			INSERT INTO tasks (org_id, title, description, type, priority, status, creator_id, related_incident_id, related_check_id, tags)
			VALUES ($1, $2, $3, 'incident', 'high', 'new', $4, $5, $6, ARRAY['auto','incident'])
		`, orgID, title, message, creator, incidentID, checkID)
	}
	return err
}

func (s *Store) ResolveOpenIncidents(ctx context.Context, checkID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE incidents SET status = 'resolved', resolved_at = NOW(), updated_at = NOW()
		WHERE check_id = $1 AND status IN ('open','acknowledged')
	`, checkID)
	return err
}

func (s *Store) AlertChannelsForCheck(ctx context.Context, checkID, orgID uuid.UUID) ([]AlertChannel, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT ac.id, ac.type::text, ac.config
		FROM alert_channels ac
		LEFT JOIN check_alert_rules car ON car.channel_id = ac.id AND car.check_id = $1
		WHERE ac.org_id = $2 AND ac.enabled = true
		  AND (car.id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM check_alert_rules WHERE check_id = $1))
	`, checkID, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AlertChannel
	for rows.Next() {
		var ch AlertChannel
		if err := rows.Scan(&ch.ID, &ch.Type, &ch.Config); err != nil {
			return nil, err
		}
		out = append(out, ch)
	}
	return out, rows.Err()
}

func (s *Store) AckIncident(ctx context.Context, incidentID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE incidents SET status = 'acknowledged', acknowledged_at = NOW() WHERE id = $1
	`, incidentID)
	return err
}
