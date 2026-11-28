"""Firebase Cloud Messaging push notifications."""

from __future__ import annotations

import logging
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

_firebase_app = None
_firebase_init_attempted = False


def _ensure_firebase():
    global _firebase_app, _firebase_init_attempted
    if _firebase_app is not None:
        return _firebase_app
    if _firebase_init_attempted:
        return None
    _firebase_init_attempted = True

    cred_path = settings.firebase_credentials_path.strip()
    if not cred_path:
        logger.info("FCM disabled: FIREBASE_CREDENTIALS_PATH not set")
        return None
    path = Path(cred_path)
    if not path.is_file():
        logger.warning("FCM credentials file not found: %s", cred_path)
        return None

    try:
        import firebase_admin
        from firebase_admin import credentials

        cred = credentials.Certificate(str(path))
        _firebase_app = firebase_admin.initialize_app(cred)
        logger.info("Firebase Admin SDK initialized")
        return _firebase_app
    except Exception:
        logger.exception("Failed to initialize Firebase Admin SDK")
        return None


def send_push(
    tokens: list[str],
    *,
    title: str,
    body: str,
    data: dict[str, str] | None = None,
) -> int:
    """Send FCM notification to tokens. Returns count of successful sends."""
    if not tokens:
        return 0
    if _ensure_firebase() is None:
        return 0

    from firebase_admin import messaging

    payload_data = {k: str(v) for k, v in (data or {}).items()}
    sent = 0
    for token in tokens:
        try:
            message = messaging.Message(
                notification=messaging.Notification(title=title, body=body),
                data=payload_data,
                token=token,
                android=messaging.AndroidConfig(
                    priority="high",
                    notification=messaging.AndroidNotification(
                        channel_id="monitra_alerts",
                        sound="default",
                    ),
                ),
            )
            messaging.send(message)
            sent += 1
        except Exception:
            logger.exception("FCM send failed for token %s…", token[:12])
    return sent
