package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"fmt"
	"net/http"
	"testing"
)

func TestAgentTokenFromHeaders(t *testing.T) {
	req, _ := http.NewRequest(http.MethodPost, "/ingest/v1/logs", nil)
	if got := agentToken(req); got != "" {
		t.Fatalf("expected empty token, got %q", got)
	}
	req.Header.Set("X-Agent-Token", "legacy-tok")
	if got := agentToken(req); got != "legacy-tok" {
		t.Fatalf("X-Agent-Token: got %q", got)
	}
	req.Header.Set("X-Monitra-Token", "preferred")
	if got := agentToken(req); got != "preferred" {
		t.Fatalf("X-Monitra-Token should win: got %q", got)
	}
}

func TestAgentTokenHashesLegacyPepper(t *testing.T) {
	token := "mag_test_token"
	legacy := fmt.Sprintf("%x", sha256.Sum256([]byte(token)))

	hashes := agentTokenHashes(token, "")
	if len(hashes) != 1 || hashes[0] != legacy {
		t.Fatalf("empty pepper: got %#v want [%s]", hashes, legacy)
	}

	hashes = agentTokenHashes(token, "monitra-dev-ingest-key-32bytes!!")
	if len(hashes) != 1 || hashes[0] != legacy {
		t.Fatalf("dev pepper should stay legacy-only: got %#v", hashes)
	}
}

func TestAgentTokenHashesPeppered(t *testing.T) {
	token := "mag_prod_token"
	pepper := "prod-pepper-not-dev-default!!!!"
	legacy := fmt.Sprintf("%x", sha256.Sum256([]byte(token)))
	mac := hmac.New(sha256.New, []byte(pepper))
	_, _ = mac.Write([]byte(token))
	peppered := fmt.Sprintf("%x", mac.Sum(nil))

	hashes := agentTokenHashes(token, pepper)
	if len(hashes) != 2 {
		t.Fatalf("expected peppered+legacy, got %#v", hashes)
	}
	if hashes[0] != peppered || hashes[1] != legacy {
		t.Fatalf("order/value mismatch: got %#v want [%s %s]", hashes, peppered, legacy)
	}
}

func TestCoalesceAndNullIfEmpty(t *testing.T) {
	if coalesce("a", "b") != "a" {
		t.Fatal("coalesce preferred empty second")
	}
	if coalesce("", "b") != "b" {
		t.Fatal("coalesce fallback")
	}
	if nullIfEmpty("  ") != nil {
		t.Fatal("blank should be nil")
	}
	if nullIfEmpty("host") != "host" {
		t.Fatal("non-empty should pass through")
	}
}

func TestDecryptAESGCMRoundTrip(t *testing.T) {
	key := []byte("unit-test-ingest-aes-key!!!!!!")
	plain := []byte(`{"message":"hello"}`)

	k := sha256.Sum256(key)
	block, err := aes.NewCipher(k[:])
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		t.Fatal(err)
	}
	ciphertext := append(nonce, gcm.Seal(nil, nonce, plain, nil)...)

	out, err := decryptAESGCM(ciphertext, key)
	if err != nil {
		t.Fatalf("decrypt: %v", err)
	}
	if string(out) != string(plain) {
		t.Fatalf("got %q want %q", out, plain)
	}

	if _, err := decryptAESGCM([]byte("short"), key); err == nil {
		t.Fatal("expected error for short ciphertext")
	}
}
