package main

import "sync"

// Backpressure reduces due-check batch size when Timescale inserts or Redis lag.
// Failed check_results can be buffered to a Redis stream and flushed later.
type Backpressure struct {
	mu               sync.Mutex
	consecutiveFails int
	streamLen        int64
}

const (
	defaultBatchLimit = 100
	resultsStreamKey  = "monitra:check_results:pending"
	streamLagWarn     = 500
)

func (b *Backpressure) OnInsertOK() {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.consecutiveFails = 0
}

func (b *Backpressure) OnInsertFail() {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.consecutiveFails++
}

func (b *Backpressure) SetStreamLen(n int64) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.streamLen = n
}

// BatchLimit returns how many due checks to fetch this cycle.
func (b *Backpressure) BatchLimit() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	limit := defaultBatchLimit
	switch {
	case b.consecutiveFails >= 5 || b.streamLen >= streamLagWarn*2:
		limit = 10
	case b.consecutiveFails >= 2 || b.streamLen >= streamLagWarn:
		limit = 25
	}
	return limit
}

func (b *Backpressure) ShouldSkipHeavyWork() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.consecutiveFails >= 10
}
