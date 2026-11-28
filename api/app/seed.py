"""Link demo Keycloak user to demo org after first login."""

import asyncio
import uuid

from sqlalchemy import select

from app.database import async_session
from app.models import Organization, OrgMember, User

DEMO_ORG_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")


async def seed_demo_membership():
    async with async_session() as db:
        org = await db.get(Organization, DEMO_ORG_ID)
        if not org:
            return
        result = await db.execute(select(User).where(User.email == "demo@monitra.local"))
        user = result.scalar_one_or_none()
        if not user:
            return
        existing = await db.execute(
            select(OrgMember).where(OrgMember.org_id == DEMO_ORG_ID, OrgMember.user_id == user.id)
        )
        if existing.scalar_one_or_none():
            return
        from app.models import OrgRole

        db.add(OrgMember(org_id=DEMO_ORG_ID, user_id=user.id, role=OrgRole.admin))
        await db.commit()
        print(f"Added {user.email} to demo org")


if __name__ == "__main__":
    asyncio.run(seed_demo_membership())
