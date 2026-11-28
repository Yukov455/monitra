import smtplib
from email.message import EmailMessage

from app.config import settings
from app.metrics import record_email_failed, record_email_sent


def send_org_invite_email(*, to: str, org_name: str, invite_url: str, inviter_email: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = f"Приглашение в организацию «{org_name}» — Monitra"
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg.set_content(
        f"Здравствуйте!\n\n"
        f"{inviter_email} приглашает вас в организацию «{org_name}» в Monitra.\n\n"
        f"Перейдите по ссылке для регистрации или входа:\n{invite_url}\n\n"
        f"Ссылка действует 7 дней.\n\n"
        f"— Monitra"
    )
    try:
        smtp_cls = smtplib.SMTP_SSL if settings.smtp_ssl else smtplib.SMTP
        with smtp_cls(settings.smtp_host, int(settings.smtp_port)) as smtp:
            if settings.smtp_user and settings.smtp_password:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg, from_addr=settings.smtp_from, to_addrs=[to])
        record_email_sent("invite")
    except Exception:
        record_email_failed("invite")
        raise
