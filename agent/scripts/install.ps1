#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"

$InstallDir = if ($env:MONITRA_INSTALL_DIR) { $env:MONITRA_INSTALL_DIR } else { "C:\Program Files\Monitra" }
$BinUrl = if ($env:MONITRA_AGENT_URL) { $env:MONITRA_AGENT_URL } else { "https://github.com/Yukov455/monitra/releases/latest/download/monitra-agent-windows-amd64.exe" }
$Token = $env:MONITRA_AGENT_TOKEN
$ServerUrl = $env:MONITRA_SERVER_URL
if (-not $ServerUrl) { throw "Set MONITRA_SERVER_URL to your Monitra instance URL" }

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
New-Item -ItemType Directory -Force -Path "C:\ProgramData\Monitra" | Out-Null

Invoke-WebRequest -Uri $BinUrl -OutFile "$InstallDir\monitra-agent.exe"

$hostName = $env:COMPUTERNAME
@"
server: $ServerUrl
token: $Token
host: $hostName
interval: 10s
logs:
  - path: C:\Windows\System32\winevt\Logs\Application.evtx
    service: windows-events
"@ | Set-Content -Path "C:\ProgramData\Monitra\agent.yaml" -Encoding UTF8

sc.exe create MonitraAgent binPath= "`"$InstallDir\monitra-agent.exe`"" start= auto DisplayName= "Monitra Agent"
sc.exe description MonitraAgent "Monitra monitoring agent"
sc.exe start MonitraAgent
Write-Host "Monitra agent installed as Windows service MonitraAgent"
