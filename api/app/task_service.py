"""Task helpers: SLA deadlines, history, incident automation."""

from __future__ import annotations

from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Incident, IncidentStatus, SlaPolicy, Task, TaskHistory
from app.notifications import notify_user


async def get_sla_policy(db: AsyncSession, org_id: UUID, priority: str) -> SlaPolicy | None:
    result = await db.execute(
        select(SlaPolicy).where(SlaPolicy.org_id == org_id, SlaPolicy.priority == priority)
    )
    return result.scalar_one_or_none()


async def apply_sla_deadlines(
    db: AsyncSession, org_id: UUID, priority: str, now: datetime | None = None
) -> tuple[datetime | None, datetime | None]:
    policy = await get_sla_policy(db, org_id, priority)
    if not policy:
        return None, None
    now = now or datetime.utcnow()
    reaction = now + timedelta(minutes=policy.reaction_time_minutes)
    resolution = now + timedelta(minutes=policy.resolution_time_minutes)
    return reaction, resolution


async def log_task_history(
    db: AsyncSession,
    *,
    task_id: UUID,
    user_id: UUID | None,
    action: str,
    field_changed: str | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
) -> None:
    db.add(
        TaskHistory(
            task_id=task_id,
            user_id=user_id,
            action=action,
            field_changed=field_changed,
            old_value=old_value,
            new_value=new_value,
        )
    )


async def create_task_from_incident(
    db: AsyncSession,
    *,
    org_id: UUID,
    incident: Incident,
    creator_id: UUID,
    check_name: str | None = None,
    priority: str = "high",
) -> Task:
    reaction, resolution = await apply_sla_deadlines(db, org_id, priority)
    title = f"Incident: {check_name or incident.check_id}"
    task = Task(
        org_id=org_id,
        title=title,
        description=incident.message,
        type="incident",
        priority=priority,
        status="new",
        creator_id=creator_id,
        related_incident_id=incident.id,
        related_check_id=incident.check_id,
        sla_reaction_deadline=reaction,
        sla_resolution_deadline=resolution,
        tags=["auto", "incident"],
    )
    db.add(task)
    await db.flush()
    await log_task_history(db, task_id=task.id, user_id=creator_id, action="created")
    return task


async def maybe_close_incident_for_task(db: AsyncSession, task: Task) -> None:
    if task.status != "done" or not task.related_incident_id:
        return
    result = await db.execute(
        select(Incident).where(
            Incident.id == task.related_incident_id,
            Incident.org_id == task.org_id,
        )
    )
    inc = result.scalar_one_or_none()
    if not inc or inc.status == IncidentStatus.resolved:
        return
    inc.status = IncidentStatus.resolved
    inc.resolved_at = datetime.utcnow()


async def check_sla_breaches(db: AsyncSession) -> int:
    now = datetime.utcnow()
    result = await db.execute(
        select(Task).where(
            Task.status.notin_(["done", "cancelled"]),
            Task.sla_resolution_deadline.isnot(None),
            Task.sla_resolution_deadline < now,
            Task.resolved_at.is_(None),
        )
    )
    count = 0
    for task in result.scalars().all():
        await log_task_history(
            db,
            task_id=task.id,
            user_id=None,
            action="sla_breach",
            field_changed="sla_resolution_deadline",
            new_value=task.sla_resolution_deadline.isoformat()
            if task.sla_resolution_deadline
            else None,
        )
        target = task.assignee_id or task.creator_id
        if target:
            await notify_user(
                db,
                user_id=target,
                org_id=task.org_id,
                type="sla_breach",
                title=f"SLA нарушен: {task.title}",
                body=f"Дедлайн решения: {task.sla_resolution_deadline}",
                link=f"/tasks/{task.id}",
            )
        count += 1
    return count


async def task_stats(db: AsyncSession, org_id: UUID, since: datetime) -> dict:
    by_priority = {}
    result = await db.execute(
        select(Task.priority, func.count())
        .where(Task.org_id == org_id, Task.created_at >= since)
        .group_by(Task.priority)
    )
    for priority, cnt in result.all():
        by_priority[str(priority)] = int(cnt)

    reaction = await db.execute(
        select(
            func.avg(func.extract("epoch", Task.first_response_at - Task.created_at) * 1000)
        ).where(
            Task.org_id == org_id,
            Task.created_at >= since,
            Task.first_response_at.isnot(None),
        )
    )
    avg_reaction_ms = reaction.scalar()
    resolved = await db.execute(
        select(func.avg(func.extract("epoch", Task.resolved_at - Task.created_at) * 1000)).where(
            Task.org_id == org_id,
            Task.created_at >= since,
            Task.resolved_at.isnot(None),
        )
    )
    avg_resolution_ms = resolved.scalar()
    return {
        "by_priority": by_priority,
        "avg_reaction_ms": int(avg_reaction_ms) if avg_reaction_ms else None,
        "avg_resolution_ms": int(avg_resolution_ms) if avg_resolution_ms else None,
        "total": sum(by_priority.values()),
    }
