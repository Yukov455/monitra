import csv
import io
import os
import uuid
from datetime import datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user
from app.database import get_db
from app.models import Task, TaskAttachment, TaskComment, TaskHistory, User
from app.permissions import require_permission
from app.schemas import (
    TaskCommentCreate,
    TaskCommentOut,
    TaskCreate,
    TaskDetailOut,
    TaskHistoryOut,
    TaskListOut,
    TaskOut,
    TaskStatsOut,
    TaskUpdate,
)
from app.task_service import (
    apply_sla_deadlines,
    log_task_history,
    maybe_close_incident_for_task,
    task_stats,
)

router = APIRouter(tags=["tasks"])

UPLOAD_DIR = os.environ.get("TASK_UPLOAD_DIR", "/tmp/monitra-task-uploads")
STATUSES = ("new", "in_progress", "review", "done", "cancelled")


def _ensure_upload_dir() -> None:
    os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.get("/orgs/{org_id}/tasks", response_model=TaskListOut)
async def list_tasks(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
    status: str | None = None,
    priority: str | None = None,
    assignee_id: UUID | None = None,
    tag: str | None = None,
    search: str | None = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
):
    q = select(Task).where(Task.org_id == org_id)
    if status:
        q = q.where(Task.status == status)
    if priority:
        q = q.where(Task.priority == priority)
    if assignee_id:
        q = q.where(Task.assignee_id == assignee_id)
    if tag:
        q = q.where(Task.tags.contains([tag]))
    if search:
        q = q.where(Task.title.ilike(f"%{search.strip()}%"))
    total = await db.scalar(select(func.count()).select_from(q.subquery()))
    q = q.order_by(Task.position, Task.updated_at.desc()).offset((page - 1) * limit).limit(limit)
    result = await db.execute(q)
    items = [TaskOut.model_validate(t) for t in result.scalars().all()]
    return TaskListOut(items=items, total=int(total or 0), page=page)


@router.post("/orgs/{org_id}/tasks", response_model=TaskOut, status_code=201)
async def create_task(
    org_id: UUID,
    body: TaskCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
):
    reaction, resolution = await apply_sla_deadlines(db, org_id, body.priority)
    task = Task(
        org_id=org_id,
        title=body.title.strip(),
        description=body.description,
        type=body.type,
        priority=body.priority,
        assignee_id=body.assignee_id,
        creator_id=current.user.id,
        due_date=body.due_date,
        sla_reaction_deadline=reaction,
        sla_resolution_deadline=resolution,
        tags=body.tags or [],
        related_incident_id=body.related_incident_id,
        related_check_id=body.related_check_id,
    )
    db.add(task)
    await db.flush()
    await log_task_history(db, task_id=task.id, user_id=current.user.id, action="created")
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="task.create",
        resource_type="task",
        resource_id=str(task.id),
        details={"title": task.title},
    )
    await db.commit()
    await db.refresh(task)
    return TaskOut.model_validate(task)


@router.get("/orgs/{org_id}/tasks/stats", response_model=TaskStatsOut)
async def get_task_stats(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
    period: str = Query(default="week"),
):
    days = 7 if period == "week" else 30
    since = datetime.utcnow() - timedelta(days=days)
    data = await task_stats(db, org_id, since)
    return TaskStatsOut(**data)


@router.get("/orgs/{org_id}/tasks/export.csv")
async def export_tasks_csv(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
):
    result = await db.execute(
        select(Task).where(Task.org_id == org_id).order_by(Task.created_at.desc())
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["id", "title", "status", "priority", "assignee_id", "created_at", "resolved_at"]
    )
    for t in result.scalars().all():
        writer.writerow(
            [
                str(t.id),
                t.title,
                t.status,
                t.priority,
                str(t.assignee_id) if t.assignee_id else "",
                t.created_at.isoformat(),
                t.resolved_at.isoformat() if t.resolved_at else "",
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="tasks.csv"'},
    )


@router.get("/orgs/{org_id}/tasks/export.pdf")
async def export_tasks_pdf(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
):
    result = await db.execute(
        select(Task).where(Task.org_id == org_id).order_by(Task.created_at.desc()).limit(500)
    )
    lines = ["Monitra Tasks Report", f"Org: {org_id}", ""]
    for t in result.scalars().all():
        lines.append(f"- [{t.priority}] {t.title} ({t.status})")
    body = "\n".join(lines).encode("utf-8")
    return Response(
        content=body,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="tasks.pdf"'},
    )


@router.get("/orgs/{org_id}/tasks/{task_id}", response_model=TaskDetailOut)
async def get_task(
    org_id: UUID,
    task_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
):
    task = await _get_task(db, org_id, task_id)
    comments = await db.execute(
        select(TaskComment, User.email, User.display_name)
        .join(User, User.id == TaskComment.author_id)
        .where(TaskComment.task_id == task_id)
        .order_by(TaskComment.created_at)
    )
    history = await db.execute(
        select(TaskHistory).where(TaskHistory.task_id == task_id).order_by(TaskHistory.created_at)
    )
    attachments = await db.execute(
        select(TaskAttachment)
        .where(TaskAttachment.task_id == task_id)
        .order_by(TaskAttachment.created_at)
    )
    detail = TaskDetailOut.model_validate(task)
    detail.comments = [
        TaskCommentOut(
            id=c.id,
            task_id=c.task_id,
            author_id=c.author_id,
            author_email=email,
            author_name=name,
            content=c.content,
            is_system=c.is_system,
            created_at=c.created_at,
        )
        for c, email, name in comments.all()
    ]
    detail.history = [TaskHistoryOut.model_validate(h) for h in history.scalars().all()]
    detail.attachments = [
        {
            "id": str(a.id),
            "filename": a.filename,
            "file_size": a.file_size,
            "mime_type": a.mime_type,
            "created_at": a.created_at.isoformat(),
        }
        for a in attachments.scalars().all()
    ]
    return detail


@router.patch("/orgs/{org_id}/tasks/{task_id}", response_model=TaskOut)
async def update_task(
    org_id: UUID,
    task_id: UUID,
    body: TaskUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
):
    task = await _get_task(db, org_id, task_id)
    updates = body.model_dump(exclude_unset=True)
    for field, new_val in updates.items():
        old_val = getattr(task, field)
        if old_val == new_val:
            continue
        setattr(task, field, new_val)
        await log_task_history(
            db,
            task_id=task.id,
            user_id=current.user.id,
            action="updated",
            field_changed=field,
            old_value=str(old_val) if old_val is not None else None,
            new_value=str(new_val) if new_val is not None else None,
        )
    if body.status == "in_progress" and not task.first_response_at:
        task.first_response_at = datetime.utcnow()
    if body.status == "done":
        task.resolved_at = datetime.utcnow()
        await maybe_close_incident_for_task(db, task)
    task.updated_at = datetime.utcnow()
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="task.update",
        resource_type="task",
        resource_id=str(task.id),
        details=updates,
    )
    await db.commit()
    await db.refresh(task)
    return TaskOut.model_validate(task)


@router.delete("/orgs/{org_id}/tasks/{task_id}", status_code=204)
async def delete_task(
    org_id: UUID,
    task_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
):
    task = await _get_task(db, org_id, task_id)
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="task.delete",
        resource_type="task",
        resource_id=str(task.id),
        details={"title": task.title},
    )
    await db.delete(task)
    await db.commit()


@router.post(
    "/orgs/{org_id}/tasks/{task_id}/comments", response_model=TaskCommentOut, status_code=201
)
async def add_comment(
    org_id: UUID,
    task_id: UUID,
    body: TaskCommentCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
):
    task = await _get_task(db, org_id, task_id)
    comment = TaskComment(
        task_id=task.id,
        author_id=current.user.id,
        content=body.content.strip(),
    )
    db.add(comment)
    if not task.first_response_at:
        task.first_response_at = datetime.utcnow()
    await db.commit()
    await db.refresh(comment)
    return TaskCommentOut(
        id=comment.id,
        task_id=comment.task_id,
        author_id=comment.author_id,
        author_email=current.user.email,
        author_name=current.user.display_name,
        content=comment.content,
        is_system=comment.is_system,
        created_at=comment.created_at,
    )


@router.get("/orgs/{org_id}/tasks/{task_id}/history", response_model=list[TaskHistoryOut])
async def get_history(
    org_id: UUID,
    task_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "read"))],
):
    await _get_task(db, org_id, task_id)
    result = await db.execute(
        select(TaskHistory).where(TaskHistory.task_id == task_id).order_by(TaskHistory.created_at)
    )
    return [TaskHistoryOut.model_validate(h) for h in result.scalars().all()]


@router.post("/orgs/{org_id}/tasks/{task_id}/attachments", status_code=201)
async def upload_attachment(
    org_id: UUID,
    task_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
    file: UploadFile = File(...),
):
    task = await _get_task(db, org_id, task_id)
    _ensure_upload_dir()
    ext = os.path.splitext(file.filename or "file")[1]
    stored_name = f"{uuid.uuid4()}{ext}"
    path = os.path.join(UPLOAD_DIR, stored_name)
    data = await file.read()
    with open(path, "wb") as f:
        f.write(data)
    att = TaskAttachment(
        task_id=task.id,
        filename=file.filename or stored_name,
        file_path=path,
        file_size=len(data),
        mime_type=file.content_type,
        uploaded_by=current.user.id,
    )
    db.add(att)
    await db.commit()
    await db.refresh(att)
    return {
        "id": str(att.id),
        "filename": att.filename,
        "file_size": att.file_size,
        "mime_type": att.mime_type,
    }


async def _get_task(db: AsyncSession, org_id: UUID, task_id: UUID) -> Task:
    result = await db.execute(select(Task).where(Task.id == task_id, Task.org_id == org_id))
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(404, "Task not found")
    return task
