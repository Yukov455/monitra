#!/usr/bin/env bash
# Monitra agent — plug & play (агент + systemd + IPMI/DCIM + проверка связи)
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Запустите одной строкой на сервере:"
  echo "  curl -fsSL <ссылка-установки> | sudo bash"
  exit 1
fi

INSTALL_DIR="${MONITRA_INSTALL_DIR:-/opt/monitra-agent}"
SERVER_URL="${MONITRA_SERVER_URL:-}"
TOKEN="${MONITRA_AGENT_TOKEN:-}"
HOST_LABEL="${MONITRA_HOST:-$(hostname -s 2>/dev/null || hostname -f 2>/dev/null || hostname)}"
HOST_LABEL="${HOST_LABEL%%.*}"
SKIP_DEPS="${MONITRA_SKIP_DEPS:-false}"

if [[ -z "$SERVER_URL" ]]; then
  echo "Ошибка: не задан MONITRA_SERVER_URL (адрес вашей инсталляции Monitra)."
  exit 1
fi

if [[ -z "$TOKEN" ]]; then
  echo "Ошибка: токен не передан. Используйте персональную ссылку из кабинета Monitra (/i/...)."
  exit 1
fi

log() { echo "==> $*"; }
ok() { echo "✓ $*"; }
warn() { echo "⚠ $*"; }

detect_arch() {
  local arch
  arch="$(uname -m)"
  case "$arch" in
    x86_64|amd64) echo amd64 ;;
    aarch64|arm64) echo arm64 ;;
    *) echo "$arch" ;;
  esac
}

ensure_curl() {
  command -v curl >/dev/null 2>&1 && return 0
  log "Устанавливаю curl…"
  if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y curl ca-certificates
  elif command -v yum >/dev/null 2>&1; then
    yum install -y curl ca-certificates
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache curl ca-certificates
  else
    echo "Установите curl вручную и повторите."
    exit 1
  fi
}

install_platform_deps() {
  [[ "$SKIP_DEPS" == "true" ]] && return 0
  log "Зависимости: IPMI/DCIM (ipmitool), сеть…"
  if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
      curl ca-certificates ipmitool openipmi freeipmi-tools 2>/dev/null \
      || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates ipmitool
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y curl ca-certificates ipmitool OpenIPMI freeipmi 2>/dev/null \
      || dnf install -y curl ca-certificates ipmitool
  elif command -v yum >/dev/null 2>&1; then
    yum install -y curl ca-certificates ipmitool OpenIPMI 2>/dev/null \
      || yum install -y curl ca-certificates ipmitool
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache curl ca-certificates ipmitool openipmi 2>/dev/null \
      || apk add --no-cache curl ca-certificates
  fi
}

setup_ipmi_modules() {
  [[ "$SKIP_DEPS" == "true" ]] && return 0
  modprobe ipmi_msghandler 2>/dev/null || true
  modprobe ipmi_si 2>/dev/null || true
  modprobe ipmi_devintf 2>/dev/null || true
  modprobe ipmi_ssif 2>/dev/null || true
  mkdir -p /etc/modules-load.d
  cat > /etc/modules-load.d/monitra-ipmi.conf <<'MOD'
# Monitra: локальный BMC / HP iLO / Dell iDRAC для DCIM
ipmi_msghandler
ipmi_si
ipmi_devintf
ipmi_ssif
MOD
}

download_agent() {
  local arch bin_name bin_url tmp
  arch="$(detect_arch)"
  bin_name="monitra-agent-linux-${arch}"
  bin_url="${MONITRA_AGENT_URL:-${SERVER_URL%/}/agent/${bin_name}}"
  mkdir -p "$INSTALL_DIR" /etc/monitra
  tmp="${INSTALL_DIR}/monitra-agent.new"
  log "Скачиваю агент (${bin_name})…"
  if curl -fsSL "$bin_url" -o "$tmp" 2>/dev/null && head -c 4 "$tmp" | grep -q 'ELF'; then
    mv "$tmp" "${INSTALL_DIR}/monitra-agent"
    chmod +x "${INSTALL_DIR}/monitra-agent"
    return 0
  fi
  rm -f "$tmp"
  if [[ "$arch" == amd64 ]]; then
    bin_url="${SERVER_URL%/}/agent/monitra-agent-linux-amd64"
    if curl -fsSL "$bin_url" -o "$tmp" 2>/dev/null && head -c 4 "$tmp" | grep -q 'ELF'; then
      mv "$tmp" "${INSTALL_DIR}/monitra-agent"
      chmod +x "${INSTALL_DIR}/monitra-agent"
      return 0
    fi
    rm -f "$tmp"
  fi
  warn "Готовый бинарник недоступен, пробую сборку из исходников (Docker)…"
  if ! command -v docker >/dev/null 2>&1; then
    echo "Не удалось скачать агент. Проверьте доступ к ${SERVER_URL} или установите Docker для сборки."
    exit 1
  fi
  local build_dir
  build_dir="$(mktemp -d)"
  if curl -fsSL "${SERVER_URL%/}/agent/source.tar.gz" -o "${build_dir}/src.tgz" 2>/dev/null; then
    tar -xzf "${build_dir}/src.tgz" -C "$build_dir"
    docker run --rm -v "${build_dir}/agent:/app" -w /app golang:1.22-alpine \
      sh -c "go mod tidy && CGO_ENABLED=0 go build -ldflags '-s -w' -o monitra-agent ./cmd/agent"
    install -m755 "${build_dir}/agent/monitra-agent" "${INSTALL_DIR}/monitra-agent"
    rm -rf "$build_dir"
    return 0
  fi
  rm -rf "$build_dir"
  echo "Не удалось установить агент. Обратитесь в поддержку Monitra."
  exit 1
}

write_config() {
  local log_path="/var/log/syslog"
  [[ -f /var/log/messages ]] && log_path="/var/log/messages"
  local proxmox_block=""
  if [[ -n "${MONITRA_PROXMOX_TOKEN_ID:-}" && -n "${MONITRA_PROXMOX_TOKEN_SECRET:-}" ]]; then
    proxmox_block="
proxmox:
  enabled: true
  host: ${MONITRA_PROXMOX_HOST:-127.0.0.1}
  port: ${MONITRA_PROXMOX_PORT:-8006}
  token_id: ${MONITRA_PROXMOX_TOKEN_ID}
  token_secret: ${MONITRA_PROXMOX_TOKEN_SECRET}
  verify_ssl: ${MONITRA_PROXMOX_VERIFY_SSL:-false}"
  fi
  cat > /etc/monitra/agent.yaml <<EOF
server: ${SERVER_URL%/}
token: ${TOKEN}
host: ${HOST_LABEL}
interval: 10s
logs:
  - path: ${log_path}
    service: system${proxmox_block}
EOF
  chmod 600 /etc/monitra/agent.yaml
}

write_systemd_unit() {
  systemctl stop monitra-agent 2>/dev/null || true
  systemctl unmask monitra-agent 2>/dev/null || true
  cat > /etc/systemd/system/monitra-agent.service <<EOF
[Unit]
Description=Monitra monitoring agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
Environment=MONITRA_AGENT_CONFIG=/etc/monitra/agent.yaml
ExecStart=${INSTALL_DIR}/monitra-agent
Restart=always
RestartSec=5
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable monitra-agent
  systemctl restart monitra-agent
}

verify_install() {
  local connected=0 i
  log "Проверка связи с Monitra…"
  for i in 1 2 3 4 5 6; do
    if curl -fsS --connect-timeout 3 "${SERVER_URL%/}/ingest/health" >/dev/null 2>&1 \
      || curl -fsS --connect-timeout 3 "${SERVER_URL%/}/health" >/dev/null 2>&1; then
      connected=1
      break
    fi
    sleep 2
  done
  if [[ "$connected" -eq 1 ]]; then
    ok "Сервер Monitra доступен (${SERVER_URL})"
  else
    warn "Сервер Monitra пока не отвечает — агент будет повторять отправку"
  fi
  sleep 2
  if systemctl is-active --quiet monitra-agent; then
    ok "Служба monitra-agent запущена"
  else
    warn "Служба не активна — проверьте: journalctl -u monitra-agent -n 30"
    return 1
  fi
  if command -v ipmitool >/dev/null 2>&1; then
    if ipmitool -I open sensor 2>/dev/null | head -1 | grep -q .; then
      ok "IPMI/iLO: датчики доступны — DCIM (температура, питание) включён"
    elif ipmitool sensor 2>/dev/null | head -1 | grep -q .; then
      ok "IPMI: датчики доступны — DCIM включён"
    else
      warn "IPMI не ответил (не критично для базового мониторинга)"
    fi
  fi
}

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║  Monitra — установка агента (plug & play)        ║"
echo "╚══════════════════════════════════════════════════╝"
echo "  Хост:   ${HOST_LABEL}"
echo "  Сервер: ${SERVER_URL}"
echo ""

ensure_curl
install_platform_deps
setup_ipmi_modules
download_agent
write_config
write_systemd_unit
verify_install

echo ""
ok "Готово! Агент «${HOST_LABEL}» подключён к Monitra."
if [[ -d /etc/pve ]]; then
  echo "  Proxmox VE: метрики VM и кластера включены автоматически."
fi
echo ""
echo "  Статус:  systemctl status monitra-agent"
echo "  Логи:    journalctl -u monitra-agent -f"
echo "  Кабинет: сервер появится в разделе «Агенты» и DCIM (если привязана стойка)."
echo ""
