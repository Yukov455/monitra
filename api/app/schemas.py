from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import (
    AlertChannelType,
    CheckStatus,
    CheckType,
    IncidentStatus,
    OrgRole,
    ServerHealthStatus,
)


class UserOut(BaseModel):
    id: UUID
    email: str
    display_name: str | None
    avatar_url: str | None
    is_platform_admin: bool = False

    model_config = {"from_attributes": True}


class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=8, max_length=128)
    first_name: str = Field(min_length=1, max_length=64)
    last_name: str = Field(min_length=1, max_length=64)


class RegisterOut(BaseModel):
    ok: bool = True
    message: str = "Аккаунт создан. Войдите с указанным email и паролем."


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=128)


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=10)


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str | None = None
    expires_in: int
    token_type: str = "Bearer"


class OrgOut(BaseModel):
    id: UUID
    name: str
    slug: str
    role: OrgRole | None = None

    model_config = {"from_attributes": True}


class CheckCreate(BaseModel):
    name: str
    type: CheckType = CheckType.http
    url: str | None = None
    host: str | None = None
    port: int | None = None
    method: str = "GET"
    interval_seconds: int = Field(default=60, ge=30, le=86400)
    timeout_seconds: int = Field(default=30, ge=5, le=120)
    expected_status_codes: list[int] = [200]
    keyword: str | None = None
    group: str | None = Field(default=None, max_length=128)
    notes: str | None = None
    rack_server_id: UUID | None = None


class CheckUpdate(BaseModel):
    name: str | None = None
    url: str | None = None
    host: str | None = None
    port: int | None = None
    method: str | None = None
    interval_seconds: int | None = None
    timeout_seconds: int | None = None
    expected_status_codes: list[int] | None = None
    keyword: str | None = None
    group: str | None = Field(default=None, max_length=128)
    notes: str | None = None
    status: CheckStatus | None = None
    rack_server_id: UUID | None = None


class CheckOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    type: CheckType
    url: str | None
    host: str | None
    port: int | None
    method: str
    interval_seconds: int
    timeout_seconds: int
    status: CheckStatus
    last_checked_at: datetime | None
    last_response_ms: int | None
    uptime_percent: float
    keyword: str | None = None
    group: str | None = Field(default=None, validation_alias="group_name")
    notes: str | None = None
    heartbeat_token: str | None = None
    rack_server_id: UUID | None = None

    model_config = {"from_attributes": True, "populate_by_name": True}


class DashboardSummary(BaseModel):
    total: int
    up: int
    down: int
    degraded: int
    avg_response_ms: float | None


class DeviceRegisterIn(BaseModel):
    fcm_token: str = Field(min_length=10, max_length=4096)
    platform: str = Field(default="android", max_length=16)
    device_name: str | None = Field(default=None, max_length=128)


class DeviceOut(BaseModel):
    id: UUID
    platform: str
    device_name: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class CheckResultPoint(BaseModel):
    checked_at: datetime
    status: str
    response_ms: int | None


class CheckStats(BaseModel):
    check_id: UUID
    uptime_percent: float
    avg_response_ms: float | None
    points: list[CheckResultPoint]


class IncidentOut(BaseModel):
    id: UUID
    check_id: UUID
    org_id: UUID
    status: IncidentStatus
    started_at: datetime
    acknowledged_at: datetime | None
    resolved_at: datetime | None
    message: str | None
    check_name: str | None = None
    kind: str | None = None
    host: str | None = None
    metric: str | None = None
    forecast_exhaust_at: datetime | None = None
    duration_minutes: int | None = None

    model_config = {"from_attributes": True}


class AlertChannelCreate(BaseModel):
    name: str
    type: AlertChannelType
    config: dict = {}
    enabled: bool = True


class AlertChannelOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    type: AlertChannelType
    config: dict
    enabled: bool

    model_config = {"from_attributes": True}


class LogSearchQuery(BaseModel):
    q: str = ""
    service: str | None = None
    level: str | None = None
    limit: int = Field(default=100, le=500)


class LogEntry(BaseModel):
    timestamp: datetime
    host: str = ""
    service: str
    level: str
    message: str


class LogHostOut(BaseModel):
    host: str
    log_count: int
    last_log_at: datetime | None = None


class TelemetryHostOut(BaseModel):
    host: str
    name: str | None = None
    last_seen_at: datetime | None = None
    online: bool = False


class TelemetryProcess(BaseModel):
    pid: int
    name: str
    cpu_percent: float = 0
    mem_percent: float = 0


class TelemetryDockerContainer(BaseModel):
    id: str
    name: str
    image: str = ""
    status: str = ""


class TelemetryVM(BaseModel):
    name: str
    state: str = ""


class TelemetryProxmoxCluster(BaseModel):
    version: str = ""
    node_count: int = 0
    vm_count: int = 0
    running_vms: int = 0
    lxc_count: int = 0


class TelemetryProxmoxNode(BaseModel):
    name: str
    status: str = ""
    cpu_usage_percent: float = 0
    cpu_cores: int = 0
    ram_usage_percent: float = 0
    ram_used_bytes: int = 0
    ram_total_bytes: int = 0
    disk_usage_percent: float = 0
    disk_used_bytes: int = 0
    disk_total_bytes: int = 0
    uptime_seconds: int = 0


class TelemetryProxmoxVM(BaseModel):
    vmid: int
    name: str
    node: str = ""
    type: str = "qemu"
    status: str = ""
    cpu_usage_percent: float = 0
    cpu_cores: int = 0
    ram_usage_percent: float = 0
    ram_used_bytes: int = 0
    ram_total_bytes: int = 0
    disk_usage_percent: float = 0
    disk_used_bytes: int = 0
    disk_total_bytes: int = 0
    uptime_seconds: int = 0


class TelemetryProxmox(BaseModel):
    enabled: bool = False
    connected: bool = False
    error: str | None = None
    cluster: TelemetryProxmoxCluster = Field(default_factory=TelemetryProxmoxCluster)
    nodes: list[TelemetryProxmoxNode] = []
    vms: list[TelemetryProxmoxVM] = []


class TelemetryIP(BaseModel):
    iface: str
    ip: str


class TelemetrySnapshot(BaseModel):
    host: str
    timestamp: str
    cpu_usage_percent: float = 0
    ram_usage_percent: float = 0
    disk_usage_percent: float = 0
    ram_total_bytes: int = 0
    ram_used_bytes: int = 0
    disk_total_bytes: int = 0
    disk_used_bytes: int = 0
    load_avg: list[float] = []
    ips: list[TelemetryIP] = []
    processes: list[TelemetryProcess] = []
    docker: list[TelemetryDockerContainer] = []
    vms: list[TelemetryVM] = []
    proxmox: TelemetryProxmox | None = None


class StatusComponentPublic(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    group: str | None = None
    status: CheckStatus
    show_metrics: bool = True
    uptime_percent: float | None = None
    last_response_ms: int | None = None
    link_type: str = "check"


class StatusPagePublic(BaseModel):
    slug: str
    title: str
    description: str | None
    components: list[StatusComponentPublic]


class StatusPageConfigOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    slug: str
    description: str | None = None
    published: bool
    monitor_count: int
    custom_domain: str | None = None


class StatusPageCreate(BaseModel):
    name: str
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?$")
    description: str | None = None
    published: bool = False


class StatusPageConfigUpdate(BaseModel):
    published: bool | None = None
    name: str | None = None
    slug: str | None = Field(default=None, min_length=2, max_length=64)
    description: str | None = None
    custom_domain: str | None = None


class StatusComponentOut(BaseModel):
    id: UUID
    status_page_id: UUID
    name: str
    description: str | None = None
    group: str | None = None
    link_type: str
    check_id: UUID | None = None
    rack_server_id: UUID | None = None
    manual_status: CheckStatus | None = None
    display_order: int
    show_metrics: bool


class StatusComponentCreate(BaseModel):
    name: str
    description: str | None = None
    group: str | None = None
    link_type: str = "check"
    check_id: UUID | None = None
    rack_server_id: UUID | None = None
    manual_status: CheckStatus | None = None
    display_order: int = 0
    show_metrics: bool = True


class StatusComponentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    group: str | None = None
    link_type: str | None = None
    check_id: UUID | None = None
    rack_server_id: UUID | None = None
    manual_status: CheckStatus | None = None
    display_order: int | None = None
    show_metrics: bool | None = None


class StatusPageDetailOut(StatusPageConfigOut):
    components: list[StatusComponentOut] = []


class IntegrationOut(BaseModel):
    id: str
    name: str
    description: str
    connected: bool
    category: str
    available: bool = False
    configure_path: str | None = None


class MaintenanceWindowCreate(BaseModel):
    name: str
    description: str | None = None
    starts_at: datetime
    ends_at: datetime
    affected_check_ids: list[UUID] = []


class MaintenanceWindowUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    affected_check_ids: list[UUID] | None = None


class MaintenanceWindowOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    description: str | None = None
    status: str
    starts_at: datetime
    ends_at: datetime
    monitors: list[str]
    affected_check_ids: list[UUID] = []


class PortCheck(BaseModel):
    port: int
    status: ServerHealthStatus = ServerHealthStatus.up


class RackServerCreate(BaseModel):
    name: str
    hostname: str
    u_position: int = Field(ge=1)
    u_height: int = Field(default=1, ge=1, le=4)
    ping_enabled: bool = False
    ping_target: str = ""
    ping_status: ServerHealthStatus = ServerHealthStatus.unknown
    agent_host: str | None = None
    ports: list[PortCheck] = []
    device_type: Literal["server", "switch", "pdu", "other"] = "server"
    reserved: bool = False


class RackServerUpdate(BaseModel):
    name: str | None = None
    hostname: str | None = None
    u_position: int | None = Field(default=None, ge=1)
    u_height: int | None = Field(default=None, ge=1, le=4)
    ping_enabled: bool | None = None
    ping_target: str | None = None
    ping_status: ServerHealthStatus | None = None
    agent_host: str | None = None
    ports: list[PortCheck] | None = None
    device_type: Literal["server", "switch", "pdu", "other"] | None = None
    reserved: bool | None = None


class RackServerOut(BaseModel):
    id: UUID
    rack_id: UUID
    name: str
    hostname: str
    u_position: int
    u_height: int
    ping_enabled: bool
    ping_target: str
    ping_status: ServerHealthStatus
    agent_host: str | None = None
    ports: list[PortCheck]
    power_draw_watts: int | None = None
    thermal_status: str | None = None
    network_uplink_speed_mbps: int | None = None
    temperature_celsius: float | None = None
    device_type: str = "server"
    reserved: bool = False

    model_config = {"from_attributes": True}


class RackCreate(BaseModel):
    name: str
    location: str = ""
    height_u: int = Field(default=42, ge=1, le=60)
    description: str | None = None


class RackUpdate(BaseModel):
    name: str | None = None
    location: str | None = None
    height_u: int | None = Field(default=None, ge=1, le=60)
    description: str | None = None


class RackOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    location: str
    height_u: int
    description: str | None = None
    hall_id: UUID | None = None
    row_id: UUID | None = None
    map_x: int | None = None
    map_z: int | None = None
    map_rotation: int = 0
    servers: list[RackServerOut] = []


class AlertContactOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    type: str
    value: str
    verified: bool = True
    enabled: bool


class AlertContactCreate(BaseModel):
    name: str
    type: str = "email"
    value: str
    enabled: bool = True


class AlertContactUpdate(BaseModel):
    name: str | None = None
    type: str | None = None
    value: str | None = None
    enabled: bool | None = None


class ApiKeyOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    key_prefix: str
    created_at: datetime
    last_used_at: datetime | None
    revoked_at: datetime | None

    model_config = {"from_attributes": True}


class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class ApiKeyCreatedOut(ApiKeyOut):
    key: str


class OrgPlanOut(BaseModel):
    plan_id: str
    name: str
    price_rub_month: int | None = None
    monitors_limit: int
    monitors_used: int
    agents_limit: int | None = None
    agents_used: int | None = None
    racks_limit: int
    racks_used: int
    status_pages_limit: int
    status_pages_used: int
    members_limit: int = 5
    members_used: int = 1
    interval_min_seconds: int
    sms_credits: int
    sms_used: int
    trial_days_left: int
    log_retention_days: int
    log_gb: int
    webhooks_enabled: bool
    csv_export: bool
    checkout_available: bool = False
    checkout_message: str | None = None
    edition: str | None = None
    upgrade_url: str | None = None


class AdminStatsOut(BaseModel):
    users_count: int
    orgs_count: int
    checks_count: int


class AdminUserOut(BaseModel):
    id: UUID
    email: str
    display_name: str | None
    created_at: datetime
    plan: str | None = None
    is_platform_admin: bool = False


class AdminUserDetailOut(AdminUserOut):
    orgs: list[OrgOut]
    checks: list[CheckOut]
    subscription_status: str | None = None
    past_due: bool = False


class AdminMembershipRoleUpdate(BaseModel):
    org_id: UUID
    role: OrgRole


class AdminUserUpdate(BaseModel):
    is_platform_admin: bool | None = None
    display_name: str | None = Field(default=None, max_length=255)
    memberships: list[AdminMembershipRoleUpdate] | None = None


class AdminOrgOut(BaseModel):
    id: UUID
    name: str
    slug: str
    members_count: int
    checks_count: int
    checks_limit: int
    agents_limit: int
    created_at: datetime


class PermissionsOut(BaseModel):
    permissions: dict[str, dict[str, bool]]


class OrgMemberOut(BaseModel):
    id: UUID
    user_id: UUID
    email: str
    display_name: str | None
    role: OrgRole
    permissions: dict[str, dict[str, bool]]
    created_at: datetime


class OrgMemberUpdate(BaseModel):
    role: OrgRole | None = None
    permissions: dict[str, dict[str, bool]] | None = None


class OrgInviteCreate(BaseModel):
    email: str
    role: OrgRole = OrgRole.member
    permissions: dict[str, dict[str, bool]] | None = None


class OrgInviteOut(BaseModel):
    id: UUID
    org_id: UUID
    email: str
    role: OrgRole
    invite_url: str
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime
    email_sent: bool = False
    in_app_notified: bool = False


class InvitePreviewOut(BaseModel):
    org_id: UUID
    org_name: str
    email: str
    role: OrgRole
    expires_at: datetime


class InviteAcceptOut(BaseModel):
    org_id: UUID
    org_name: str
    already_member: bool = False


class AuditEventOut(BaseModel):
    id: UUID
    org_id: UUID | None
    user_id: UUID | None
    user_email: str | None
    action: str
    resource_type: str | None
    resource_id: str | None
    details: dict
    ip_address: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class SupportMessageOut(BaseModel):
    id: UUID
    user_id: UUID | None
    is_staff: bool
    body: str
    created_at: datetime

    model_config = {"from_attributes": True}


class SupportTicketOut(BaseModel):
    id: UUID
    org_id: UUID
    user_id: UUID
    subject: str
    status: str
    priority: str
    created_at: datetime
    updated_at: datetime
    messages: list[SupportMessageOut] = []
    org_name: str | None = None
    user_email: str | None = None


class SupportTicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=255)
    message: str = Field(min_length=3, max_length=8000)
    priority: str = "normal"


class SupportMessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=8000)


class SupportStaffReply(BaseModel):
    body: str = Field(min_length=1, max_length=8000)
    status: str | None = None


class NotificationOut(BaseModel):
    id: UUID
    org_id: UUID | None
    type: str
    title: str
    body: str | None
    link: str | None
    read_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    type: str = "incident"
    priority: str = "medium"
    assignee_id: UUID | None = None
    due_date: datetime | None = None
    tags: list[str] = Field(default_factory=list)
    related_incident_id: UUID | None = None
    related_check_id: UUID | None = None


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    assignee_id: UUID | None = None
    due_date: datetime | None = None
    tags: list[str] | None = None
    position: int | None = None


class TaskOut(BaseModel):
    id: UUID
    org_id: UUID
    title: str
    description: str | None
    type: str
    priority: str
    status: str
    assignee_id: UUID | None
    creator_id: UUID
    due_date: datetime | None
    sla_reaction_deadline: datetime | None
    sla_resolution_deadline: datetime | None
    first_response_at: datetime | None
    resolved_at: datetime | None
    tags: list[str]
    related_incident_id: UUID | None
    related_check_id: UUID | None
    position: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TaskListOut(BaseModel):
    items: list[TaskOut]
    total: int
    page: int


class TaskCommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=8000)


class TaskCommentOut(BaseModel):
    id: UUID
    task_id: UUID
    author_id: UUID
    author_email: str | None = None
    author_name: str | None = None
    content: str
    is_system: bool
    created_at: datetime


class TaskHistoryOut(BaseModel):
    id: UUID
    task_id: UUID
    user_id: UUID | None
    action: str
    field_changed: str | None
    old_value: str | None
    new_value: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class TaskDetailOut(TaskOut):
    comments: list[TaskCommentOut] = []
    history: list[TaskHistoryOut] = []
    attachments: list[dict] = []


class TaskStatsOut(BaseModel):
    by_priority: dict[str, int]
    avg_reaction_ms: int | None
    avg_resolution_ms: int | None
    total: int


class CustomRoleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = None
    permissions: dict[str, dict[str, bool]] = Field(default_factory=dict)
    inherits_from: str | None = None


class CustomRoleOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    description: str | None
    permissions: dict
    inherits_from: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class UserGroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = None
    role_id: UUID | None = None


class UserGroupOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    description: str | None
    role_id: UUID | None
    created_at: datetime

    model_config = {"from_attributes": True}


class GroupMembersIn(BaseModel):
    user_ids: list[UUID]


class ResourcePermissionIn(BaseModel):
    resource_type: str
    resource_id: UUID
    user_id: UUID | None = None
    group_id: UUID | None = None
    permissions: dict[str, bool] = Field(default_factory=lambda: {"read": True, "write": False})


class ApiKeyCreateScoped(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    scopes: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None


class AgentTokenCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    host_label: str | None = None


class AgentProvisionIn(BaseModel):
    hostname: str | None = None


class AgentTokenCreatedOut(BaseModel):
    id: UUID
    name: str
    token_prefix: str
    token: str
    host_label: str | None
    check_id: UUID | None = None
    install_key: str | None = None
    install_url: str | None = None
    install_command: str | None = None
    created_at: datetime


class AgentInstallBundleOut(BaseModel):
    token_id: UUID
    token: str
    hostname: str | None = None
    check_id: UUID | None = None
    server_url: str
    install_url: str
    install_command: str


class AgentTokenOut(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    token_prefix: str
    host_label: str | None
    check_id: UUID | None = None
    install_key: str | None = None
    last_seen_at: datetime | None
    enabled: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TwoFactorEnableOut(BaseModel):
    qr_code_url: str
    backup_codes: list[str]


class TwoFactorVerifyIn(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class SsoProviderIn(BaseModel):
    metadata_url: str | None = None
    client_id: str | None = None
    client_secret: str | None = None
    issuer: str | None = None


class OidcConfigOut(BaseModel):
    issuer: str
    authorization_endpoint: str
    token_endpoint: str
    client_id: str
    pkce: Literal["S256"] = "S256"
    grant_preferred: Literal["authorization_code"] = "authorization_code"
    ropc_available: bool = True


class PasskeyStatusOut(BaseModel):
    configured: bool
    account_url: str
    webauthn_via: Literal["keycloak"] = "keycloak"
