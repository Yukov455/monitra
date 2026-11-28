package main

import (
	"context"
	"encoding/json"

	"github.com/redis/go-redis/v9"
)

type RedisClient struct {
	rdb *redis.Client
}

func NewRedis(url string) *RedisClient {
	opt, err := redis.ParseURL(url)
	if err != nil {
		opt = &redis.Options{Addr: "localhost:6379"}
	}
	return &RedisClient{rdb: redis.NewClient(opt)}
}

func (r *RedisClient) Ping(ctx context.Context) error {
	return r.rdb.Ping(ctx).Err()
}

func (r *RedisClient) Publish(ctx context.Context, channel string, payload interface{}) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	return r.rdb.Publish(ctx, channel, b).Err()
}

// EnqueueResults buffers check_results JSON when Timescale insert fails.
func (r *RedisClient) EnqueueResults(ctx context.Context, results []CheckResult) error {
	if len(results) == 0 {
		return nil
	}
	pipe := r.rdb.Pipeline()
	for _, res := range results {
		b, err := json.Marshal(res)
		if err != nil {
			return err
		}
		pipe.XAdd(ctx, &redis.XAddArgs{
			Stream: resultsStreamKey,
			MaxLen: 10_000,
			Approx: true,
			Values: map[string]interface{}{"payload": string(b)},
		})
	}
	_, err := pipe.Exec(ctx)
	return err
}

func (r *RedisClient) PendingResultsLen(ctx context.Context) (int64, error) {
	return r.rdb.XLen(ctx, resultsStreamKey).Result()
}

// FlushPendingResults tries to drain the backlog into Timescale.
func (r *RedisClient) FlushPendingResults(ctx context.Context, insert func(context.Context, []CheckResult) error) (int, error) {
	msgs, err := r.rdb.XRangeN(ctx, resultsStreamKey, "-", "+", 50).Result()
	if err != nil {
		return 0, err
	}
	if len(msgs) == 0 {
		return 0, nil
	}
	var batch []CheckResult
	var ids []string
	for _, m := range msgs {
		raw, _ := m.Values["payload"].(string)
		var res CheckResult
		if err := json.Unmarshal([]byte(raw), &res); err != nil {
			ids = append(ids, m.ID)
			continue
		}
		batch = append(batch, res)
		ids = append(ids, m.ID)
	}
	if len(batch) == 0 {
		if len(ids) > 0 {
			_ = r.rdb.XDel(ctx, resultsStreamKey, ids...)
		}
		return 0, nil
	}
	if err := insert(ctx, batch); err != nil {
		return 0, err
	}
	_ = r.rdb.XDel(ctx, resultsStreamKey, ids...)
	return len(batch), nil
}
