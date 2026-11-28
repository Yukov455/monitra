#!/usr/bin/env bash
# Generate internal CA + nginx server cert for optional ingest mTLS (port 8443).
# Usage: bash deploy/scripts/init_mtls.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CERT_DIR="$ROOT/deploy/certs"
mkdir -p "$CERT_DIR"

if [ -f "$CERT_DIR/ca.crt" ] && [ -f "$CERT_DIR/server.crt" ] && [ -f "$CERT_DIR/server.key" ]; then
  echo "==> mTLS certs already exist in deploy/certs/"
  exit 0
fi

echo "==> Generating Monitra ingest mTLS CA + server certificate ..."
openssl genrsa -out "$CERT_DIR/ca.key" 4096 2>/dev/null
openssl req -new -x509 -days 3650 -key "$CERT_DIR/ca.key" -out "$CERT_DIR/ca.crt" \
  -subj "/O=Monitra/CN=Monitra Ingest CA"

openssl genrsa -out "$CERT_DIR/server.key" 2048 2>/dev/null
openssl req -new -key "$CERT_DIR/server.key" -out "$CERT_DIR/server.csr" \
  -subj "/O=Monitra/CN=monitra-ingest"

cat >"$CERT_DIR/server.ext" <<EOF
subjectAltName=DNS:localhost,DNS:ingest,DNS:monitra-ingest,IP:127.0.0.1
extendedKeyUsage=serverAuth
EOF

openssl x509 -req -days 825 -in "$CERT_DIR/server.csr" -CA "$CERT_DIR/ca.crt" -CAkey "$CERT_DIR/ca.key" \
  -CAcreateserial -out "$CERT_DIR/server.crt" -extfile "$CERT_DIR/server.ext"

chmod 600 "$CERT_DIR/ca.key" "$CERT_DIR/server.key" 2>/dev/null || true
rm -f "$CERT_DIR/server.csr" "$CERT_DIR/server.ext" "$CERT_DIR/ca.srl"

echo "==> Wrote deploy/certs/{ca.crt,ca.key,server.crt,server.key}"
echo "    Agents need client certs signed by ca.crt (via API POST .../agents/{id}/mtls)"
