package buffer

import (
	"os"
	"path/filepath"
	"sync"
)

// WAL is a minimal append-only offline buffer (TZ §8.6).
type WAL struct {
	path string
	mu   sync.Mutex
}

func Open(dir string) (*WAL, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	return &WAL{path: filepath.Join(dir, "agent.wal")}, nil
}

func (w *WAL) Append(line []byte) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	f, err := os.OpenFile(w.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = f.Write(append(line, '\n'))
	return err
}

func (w *WAL) Drain(max int) ([][]byte, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	data, err := os.ReadFile(w.path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	_ = os.Remove(w.path)
	var out [][]byte
	for i, line := range splitLines(data) {
		if i >= max {
			break
		}
		if len(line) > 0 {
			out = append(out, line)
		}
	}
	return out, nil
}

func splitLines(b []byte) [][]byte {
	var lines [][]byte
	start := 0
	for i, c := range b {
		if c == '\n' {
			lines = append(lines, b[start:i])
			start = i + 1
		}
	}
	if start < len(b) {
		lines = append(lines, b[start:])
	}
	return lines
}
