from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://monitra:monitra@localhost:5432/monitra"
    redis_url: str = "redis://localhost:6379/0"
    keycloak_url: str = "http://localhost:8080/auth"
    keycloak_public_url: str = ""
    keycloak_realm: str = "monitra"
    keycloak_client_id: str = "monitra-api"
    keycloak_api_client_secret: str = "monitra-api-secret-change-me"
    keycloak_admin: str = "admin"
    keycloak_admin_password: str = "admin"
    cors_origins: str = "http://localhost,http://localhost:5173"
    env: str = "development"
    # Shown in Account as the link to the hosted Pro version
    pro_upgrade_url: str = "https://monitra.ru"
    smtp_host: str = "localhost"
    smtp_port: str = "1025"
    smtp_from: str = "noreply@localhost"
    smtp_user: str = ""
    smtp_password: str = ""
    # Port 465 with implicit SSL/TLS, or port 587 with SMTP_STARTTLS=true.
    smtp_ssl: bool = False
    smtp_starttls: bool = False
    admin_emails: str = ""
    app_public_url: str = "http://localhost"
    firebase_credentials_path: str = ""
    ingest_aes_key: str = "monitra-dev-ingest-key-32bytes!!"
    agent_token_pepper: str = ""
    ca_master_key: str = ""
    mtls_ingest_enabled: bool = False
    # GlitchTip / Sentry-compatible DSN (optional)
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    keycloak_web_client_id: str = "monitra-web"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def edition(self) -> str:
        return "community"

    @property
    def jwks_url(self) -> str:
        return f"{self.keycloak_url}/realms/{self.keycloak_realm}" "/protocol/openid-connect/certs"

    @property
    def issuer(self) -> str:
        base = (self.keycloak_public_url or self.keycloak_url).rstrip("/")
        return f"{base}/realms/{self.keycloak_realm}"

    def validate_secrets_at_startup(self) -> list[str]:
        """Return warnings; critical misconfig raises in production."""
        warnings: list[str] = []
        dev_ingest = "monitra-dev-ingest-key-32bytes!!"
        ingest = self.ingest_aes_key.strip()
        ca = self.ca_master_key.strip()

        if self.env == "production":
            if ingest == dev_ingest or not ingest:
                raise RuntimeError(
                    "INGEST_AES_KEY must be set to a strong random value in production"
                )
            if self.keycloak_api_client_secret == "monitra-api-secret-change-me":
                warnings.append(
                    "KEYCLOAK_API_CLIENT_SECRET is default; rotate in Keycloak and .env"
                )
            if self.smtp_password.strip() in (
                "",
                "CHANGE_ME",
                "CHANGE_ME_MAILRU",
                "CHANGE_ME_NOREPLY",
            ):
                warnings.append("SMTP_PASSWORD not configured; email alerts disabled")

        if ca:
            return warnings
        if ingest and ingest != dev_ingest:
            warnings.append(
                "CA_MASTER_KEY not set; using INGEST_AES_KEY for internal CA encryption"
            )
            return warnings
        if self.env == "production":
            warnings.append(
                "Neither CA_MASTER_KEY nor INGEST_AES_KEY is set; "
                "agent mTLS issuance will return 503 until configured"
            )
        else:
            warnings.append(
                "Using insecure dev ingest encryption key; set INGEST_AES_KEY for production"
            )
        return warnings


settings = Settings()
