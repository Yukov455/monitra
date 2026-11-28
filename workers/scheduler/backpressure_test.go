package main

import "testing"

func TestBackpressureBatchLimit(t *testing.T) {
	var b Backpressure
	if b.BatchLimit() != defaultBatchLimit {
		t.Fatalf("default limit=%d", b.BatchLimit())
	}
	b.OnInsertFail()
	b.OnInsertFail()
	if b.BatchLimit() != 25 {
		t.Fatalf("after 2 fails want 25 got %d", b.BatchLimit())
	}
	for i := 0; i < 3; i++ {
		b.OnInsertFail()
	}
	if b.BatchLimit() != 10 {
		t.Fatalf("after 5 fails want 10 got %d", b.BatchLimit())
	}
	b.OnInsertOK()
	if b.BatchLimit() != defaultBatchLimit {
		t.Fatalf("reset want %d got %d", defaultBatchLimit, b.BatchLimit())
	}
}

func TestBackpressureStreamLag(t *testing.T) {
	var b Backpressure
	b.SetStreamLen(streamLagWarn)
	if b.BatchLimit() != 25 {
		t.Fatalf("stream lag want 25 got %d", b.BatchLimit())
	}
	b.SetStreamLen(streamLagWarn * 2)
	if b.BatchLimit() != 10 {
		t.Fatalf("high stream lag want 10 got %d", b.BatchLimit())
	}
}

func TestBackpressureShouldSkip(t *testing.T) {
	var b Backpressure
	if b.ShouldSkipHeavyWork() {
		t.Fatal("should not skip initially")
	}
	for i := 0; i < 10; i++ {
		b.OnInsertFail()
	}
	if !b.ShouldSkipHeavyWork() {
		t.Fatal("expected skip after repeated DB failures")
	}
}
