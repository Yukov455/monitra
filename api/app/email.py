import smtplib
from email.message import EmailMessage

from app.config import settings
from app.email_templates import alert_html, alert_plain_text, alert_subject, test_alert_email_data
from app.metrics import record_email_failed, record_email_sent


def send_test_email(to: str, contact_name: str) -> None:
    data = test_alert_email_data(contact_name)
    msg = EmailMessage()
    msg["Subject"] = alert_subject(data)
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg.set_content(alert_plain_text(data), charset="utf-8")
    msg.add_alternative(alert_html(data), subtype="html", charset="utf-8")
    try:
        smtp_cls = smtplib.SMTP_SSL if settings.smtp_ssl else smtplib.SMTP
        with smtp_cls(settings.smtp_host, int(settings.smtp_port)) as smtp:
            if settings.smtp_starttls and not settings.smtp_ssl:
                smtp.starttls()
            if settings.smtp_user and settings.smtp_password:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg, from_addr=settings.smtp_from, to_addrs=[to])
        record_email_sent("test")
    except Exception:
        record_email_failed("test")
        raise
