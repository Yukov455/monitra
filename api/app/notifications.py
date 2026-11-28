from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification


async def notify_user(
    db: AsyncSession,
    *,
    user_id: UUID,
    type: str,
    title: str,
    body: str | None = None,
    link: str | None = None,
    org_id: UUID | None = None,
) -> Notification:
    n = Notification(
        user_id=user_id,
        org_id=org_id,
        type=type,
        title=title,
        body=body,
        link=link,
    )
    db.add(n)
    return n
