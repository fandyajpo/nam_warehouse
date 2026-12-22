#!/usr/bin/env bash
# Local SMTP capture server for QCMS development.
# Runs Mailpit on 127.0.0.1:1025 with required STARTTLS and any SMTP credentials.
# Inbox: http://127.0.0.1:8025
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/data/mailpit"
BIN="$DIR/bin/mailpit"
CERTS="$DIR/certs"
VERSION="v1.35.1"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "dev-mailpit.sh supports macOS only." >&2
  exit 1
fi
case "$(uname -m)" in
  arm64) MP_ARCH=arm64 ;;
  x86_64) MP_ARCH=amd64 ;;
  *) echo "Unsupported CPU: $(uname -m)" >&2; exit 1 ;;
esac

if [ ! -x "$BIN" ]; then
  mkdir -p "$DIR/bin"
  echo "Downloading Mailpit $VERSION..."
  curl -fsSL "https://github.com/axllent/mailpit/releases/download/$VERSION/mailpit-darwin-$MP_ARCH.tar.gz" \
    | tar -xz -C "$DIR/bin"
fi

if [ ! -f "$CERTS/ca.pem" ] || [ ! -f "$CERTS/server.pem" ] || [ ! -f "$CERTS/server.key" ]; then
  mkdir -p "$CERTS"
  (
    cd "$CERTS"
    openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -days 365 \
      -subj "/CN=QCMS Local Dev CA/O=QCMS" \
      -addext "basicConstraints=critical,CA:TRUE" \
      -addext "keyUsage=critical,keyCertSign,cRLSign" >/dev/null 2>&1
    openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr \
      -subj "/CN=localhost/O=QCMS" >/dev/null 2>&1
    printf "subjectAltName=DNS:localhost,IP:127.0.0.1\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\n" > san.ext
    openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial \
      -out server.pem -days 365 -extfile san.ext >/dev/null 2>&1
    rm -f server.csr san.ext ca.srl
  )
fi

cat <<EOF
Mailpit SMTP: 127.0.0.1:1025 (STARTTLS required; any username/password accepted)
Mailpit inbox: http://127.0.0.1:8025
Local CA: $CERTS/ca.pem

Set this in .env.local so Sendust trusts the local CA:
  SMTP_TLS_ROOT_CERT="$CERTS/ca.pem"
EOF

exec "$BIN" \
  --smtp 127.0.0.1:1025 \
  --listen 127.0.0.1:8025 \
  --database "$DIR/mailpit.db" \
  --smtp-tls-cert "$CERTS/server.pem" \
  --smtp-tls-key "$CERTS/server.key" \
  --smtp-require-starttls \
  --smtp-auth-accept-any
