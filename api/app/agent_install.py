"""One-line agent install script generation."""

from pathlib import Path

from app.config import settings

_INSTALL_SCRIPT = Path(__file__).resolve().parent / "static" / "agent-install.sh"


def install_url(install_key: str) -> str:
    base = settings.app_public_url.rstrip("/")
    return f"{base}/i/{install_key}"


def install_command(install_key: str) -> str:
    return f"curl -fsSL {install_url(install_key)} | sudo bash"


def render_install_script(*, token: str, server_url: str, hostname: str | None = None) -> str:
    server_url = server_url.rstrip("/")
    body = _INSTALL_SCRIPT.read_text(encoding="utf-8")
    if body.startswith("#!"):
        body = body.split("\n", 1)[1]
    exports = (
        f'export MONITRA_AGENT_TOKEN="{token}"\n' f'export MONITRA_SERVER_URL="{server_url}"\n'
    )
    if hostname:
        exports += f'export MONITRA_HOST="{hostname}"\n'
    return (
        "#!/usr/bin/env bash\n"
        f"# Monitra plug & play — curl -fsSL {install_url('KEY')} | sudo bash\n"
        "set -euo pipefail\n" + exports + body.lstrip()
    )
