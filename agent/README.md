# Monitra Agent

Production Go agent for log and metrics collection.

## Features

- File log tailing with configurable sources
- System metrics (CPU/RAM/disk via gopsutil)
- AES-GCM encrypted payloads to ingest service
- WAL offline buffer (`internal/buffer`)
- Cross-compile: `make -C agent agent-linux agent-windows`

## Scope

The agent monitors the **host it runs on** (metrics, logs, Docker, VM, Proxmox, IPMI sensors).
It does **not** monitor **Kubernetes** or **SNMP** yet.

## Install

**Plug & play (рекомендуется)** — персональная ссылка из кабинета Monitra:

```bash
curl -fsSL https://monitra.example.com/i/INSTALL_KEY | sudo bash
```

Скрипт автоматически: скачает агент, установит `ipmitool` (IPMI/iLO/DCIM), настроит systemd и проверит связь с сервером.

**Вручную** (если есть только токен):

```bash
curl -fsSL https://monitra.example.com/agent/install.sh | sudo MONITRA_AGENT_TOKEN=mag_xxx MONITRA_SERVER_URL=https://monitra.example.com bash
```

Windows (PowerShell as Administrator):

```powershell
$env:MONITRA_AGENT_TOKEN = "mag_xxx"
$env:MONITRA_SERVER_URL = "https://monitra.example.com"
irm .../install.ps1 | iex
```

## Config

See `config.example.yaml`. Environment:

- `MONITRA_AGENT_CONFIG` — path to YAML
- `MONITRA_AGENT_TOKEN` — agent token from `/orgs/{id}/agents` API

## Build

```bash
make -C agent agent-build
```
