"""Tests for permissions and task schemas."""

from app.models import OrgMember, OrgRole
from app.permissions import PERMISSION_KEYS, default_permissions, effective_permissions
from app.schemas import TaskCreate, TaskListOut


def test_permission_keys_include_tasks():
    assert "tasks" in PERMISSION_KEYS


def test_member_has_tasks_write():
    perms = default_permissions(OrgRole.member)
    assert perms["tasks"]["read"] is True
    assert perms["tasks"]["write"] is True


def test_effective_permissions_merge():
    member = OrgMember(role=OrgRole.viewer, permissions={"tasks": {"read": True, "write": True}})
    perms = effective_permissions(member)
    assert perms["tasks"]["write"] is True


def test_task_create_schema():
    t = TaskCreate(title="Fix outage")
    assert t.priority == "medium"
    assert t.type == "incident"


def test_task_list_out():
    out = TaskListOut(items=[], total=0, page=1)
    assert out.total == 0
