package buffer

import (
	"os"
	"path/filepath"
	"testing"
)

func TestWALAppendDrain(t *testing.T) {
	dir := t.TempDir()
	w, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	if err := w.Append([]byte("hello")); err != nil {
		t.Fatal(err)
	}
	lines, err := w.Drain(10)
	if err != nil {
		t.Fatal(err)
	}
	if len(lines) != 1 || string(lines[0]) != "hello" {
		t.Fatalf("unexpected lines: %q", lines)
	}
	if _, err := os.Stat(filepath.Join(dir, "agent.wal")); !os.IsNotExist(err) {
		t.Fatalf("wal should be drained")
	}
}
