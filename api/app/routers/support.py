from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user, require_platform_admin
from app.database import get_db
from app.models import Organization, SupportTicket, SupportTicketMessage, User
from app.notifications import notify_user
from app.permissions import require_permission
from app.schemas import (
    SupportMessageCreate,
    SupportMessageOut,
    SupportStaffReply,
    SupportTicketCreate,
    SupportTicketOut,
)

router = APIRouter(tags=["support"])


@router.get("/orgs/{org_id}/support/tickets", response_model=list[SupportTicketOut])
async def list_org_tickets(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    org_member=Depends(require_permission("support", "read")),
    status: str | None = None,
):
    org, member = org_member
    stmt = (
        select(SupportTicket)
        .where(SupportTicket.org_id == org.id)
        .options(selectinload(SupportTicket.messages))
        .order_by(SupportTicket.updated_at.desc())
    )
    if member.role.value not in ("owner", "admin"):
        stmt = stmt.where(SupportTicket.user_id == current.user.id)
    if status and status != "all":
        stmt = stmt.where(SupportTicket.status == status)
    result = await db.execute(stmt)
    return [_ticket_out(t) for t in result.scalars().all()]


@router.post("/orgs/{org_id}/support/tickets", response_model=SupportTicketOut, status_code=201)
async def create_ticket(
    org_id: UUID,
    body: SupportTicketCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    org_member=Depends(require_permission("support", "write")),
):
    org, _member = org_member
    ticket = SupportTicket(
        org_id=org.id,
        user_id=current.user.id,
        subject=body.subject.strip(),
        priority=body.priority or "normal",
    )
    db.add(ticket)
    await db.flush()
    msg = SupportTicketMessage(
        ticket_id=ticket.id,
        user_id=current.user.id,
        is_staff=False,
        body=body.message.strip(),
    )
    db.add(msg)
    await log_audit(
        db,
        action="support.ticket_create",
        org_id=org.id,
        user_id=current.user.id,
        user_email=current.user.email,
        resource_type="support_ticket",
        resource_id=str(ticket.id),
    )
    await db.commit()
    await db.refresh(ticket)
    result = await db.execute(
        select(SupportTicket)
        .where(SupportTicket.id == ticket.id)
        .options(selectinload(SupportTicket.messages))
    )
    return _ticket_out(result.scalar_one())


@router.get("/orgs/{org_id}/support/tickets/{ticket_id}", response_model=SupportTicketOut)
async def get_ticket(
    org_id: UUID,
    ticket_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    org_member=Depends(require_permission("support", "read")),
):
    org, member = org_member
    ticket = await _get_org_ticket(db, org.id, ticket_id)
    if member.role.value not in ("owner", "admin") and ticket.user_id != current.user.id:
        raise HTTPException(403, "Нет доступа к тикету")
    return _ticket_out(ticket)


@router.post(
    "/orgs/{org_id}/support/tickets/{ticket_id}/messages",
    response_model=SupportMessageOut,
    status_code=201,
)
async def add_message(
    org_id: UUID,
    ticket_id: UUID,
    body: SupportMessageCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    org_member=Depends(require_permission("support", "write")),
):
    org, member = org_member
    ticket = await _get_org_ticket(db, org.id, ticket_id)
    if member.role.value not in ("owner", "admin") and ticket.user_id != current.user.id:
        raise HTTPException(403, "Нет доступа к тикету")
    msg = SupportTicketMessage(
        ticket_id=ticket.id,
        user_id=current.user.id,
        is_staff=False,
        body=body.body.strip(),
    )
    db.add(msg)
    ticket.updated_at = datetime.now(UTC)
    if ticket.status == "resolved":
        ticket.status = "open"
    await db.commit()
    await db.refresh(msg)
    return SupportMessageOut.model_validate(msg)


@router.get("/admin/support/tickets", response_model=list[SupportTicketOut])
async def admin_list_tickets(
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status: str | None = None,
):
    stmt = (
        select(SupportTicket)
        .options(selectinload(SupportTicket.messages))
        .order_by(SupportTicket.updated_at.desc())
        .limit(200)
    )
    if status and status != "all":
        stmt = stmt.where(SupportTicket.status == status)
    result = await db.execute(stmt)
    tickets = result.scalars().all()
    out = []
    for t in tickets:
        item = _ticket_out(t)
        org = await db.get(Organization, t.org_id)
        user = await db.get(User, t.user_id)
        out.append(
            item.model_copy(
                update={
                    "org_name": org.name if org else None,
                    "user_email": user.email if user else None,
                }
            )
        )
    return out


@router.post(
    "/admin/support/tickets/{ticket_id}/messages",
    response_model=SupportMessageOut,
    status_code=201,
)
async def admin_reply(
    ticket_id: UUID,
    body: SupportStaffReply,
    admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    ticket = await db.get(SupportTicket, ticket_id)
    if not ticket:
        raise HTTPException(404, "Тикет не найден")
    msg = SupportTicketMessage(
        ticket_id=ticket.id,
        user_id=admin.user.id,
        is_staff=True,
        body=body.body.strip(),
    )
    db.add(msg)
    ticket.status = body.status or "in_progress"
    ticket.updated_at = datetime.now(UTC)
    await notify_user(
        db,
        user_id=ticket.user_id,
        org_id=ticket.org_id,
        type="support_reply",
        title="Ответ поддержки Monitra",
        body=body.body[:200],
        link=f"/support/{ticket.id}",
    )
    await db.commit()
    await db.refresh(msg)
    return SupportMessageOut.model_validate(msg)


async def _get_org_ticket(db: AsyncSession, org_id: UUID, ticket_id: UUID) -> SupportTicket:
    result = await db.execute(
        select(SupportTicket)
        .where(SupportTicket.id == ticket_id, SupportTicket.org_id == org_id)
        .options(selectinload(SupportTicket.messages))
    )
    ticket = result.scalar_one_or_none()
    if not ticket:
        raise HTTPException(404, "Тикет не найден")
    return ticket


def _ticket_out(t: SupportTicket) -> SupportTicketOut:
    messages = sorted(t.messages, key=lambda m: m.created_at) if t.messages else []
    return SupportTicketOut(
        id=t.id,
        org_id=t.org_id,
        user_id=t.user_id,
        subject=t.subject,
        status=t.status,
        priority=t.priority,
        created_at=t.created_at,
        updated_at=t.updated_at,
        messages=[SupportMessageOut.model_validate(m) for m in messages],
    )
