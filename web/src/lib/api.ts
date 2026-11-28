import { getToken } from './keycloak'
import { isDemoApi } from './demoSession'
import {
  buildAllChecksCsv,
  buildCheckCsv,
  downloadCsv as triggerCsvDownload,
  todayTag,
} from './csvExport'
import * as store from './demoStore'
import { catalogById, type PlanId } from './plans'
import {
  demoAlertContacts,
  demoChecks,
  demoCheckStats,
  demoIncidents,
  demoIntegrations,
  demoMaintenance,
  demoOrg,
  demoPlan,
  demoRacks,
  demoServerStats,
  demoStatusPages,
  demoSummary,
} from './demo'

export {
  demoAlertContacts,
  demoChecks,
  demoCheckStats,
  demoIncidents,
  demoIntegrations,
  demoMaintenance,
  demoOrg,
  demoPlan,
  demoRacks,
  demoServerStats,
  demoStatusPages,
  demoSummary,
}

export type { ServerStats } from './demo'
export { STORAGE_KEYS } from './demoStore'

export type { Rack, RackServer, RackInput, RackServerInput, PortCheck } from '../types/rack'

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1'

export type CheckStatus = 'up' | 'down' | 'degraded' | 'paused' | 'pending'
export type MonitorType = 'http' | 'tcp' | 'keyword' | 'ping' | 'port' | 'heartbeat' | 'dns' | 'ssl' | 'agent'

export interface User {
  id: string
  email: string
  display_name: string | null
  is_platform_admin?: boolean
  avatar_url?: string | null
}

export interface Org {
  id: string
  name: string
  slug: string
  role?: string
}

export interface Check {
  id: string
  org_id: string
  name: string
  type: MonitorType
  url: string | null
  host: string | null
  port: number | null
  method: string
  interval_seconds: number
  timeout_seconds: number
  status: CheckStatus
  last_checked_at: string | null
  last_response_ms: number | null
  uptime_percent: number
  uptime_24h?: number
  uptime_7d?: number
  uptime_30d?: number
  group?: string | null
  notes?: string | null
  keyword?: string | null
  heartbeat_token?: string | null
  rack_server_id?: string | null
}

export interface DashboardSummary {
  total: number
  up: number
  down: number
  degraded: number
  paused?: number
  avg_response_ms: number | null
}

export interface CheckStats {
  check_id: string
  uptime_percent: number
  avg_response_ms: number | null
  points: { checked_at: string; status: string; response_ms: number | null }[]
}

export interface Incident {
  id: string
  check_id: string
  org_id: string
  status: string
  started_at: string
  resolved_at?: string | null
  duration_minutes?: number
  message: string | null
  check_name?: string
  kind?: string | null
  host?: string | null
  metric?: string | null
  forecast_exhaust_at?: string | null
}

export interface Task {
  id: string
  org_id: string
  title: string
  description?: string | null
  type: string
  priority: string
  status: string
  assignee_id?: string | null
  creator_id: string
  due_date?: string | null
  sla_reaction_deadline?: string | null
  sla_resolution_deadline?: string | null
  first_response_at?: string | null
  resolved_at?: string | null
  tags: string[]
  related_incident_id?: string | null
  related_check_id?: string | null
  position: number
  created_at: string
  updated_at: string
}

export interface TaskComment {
  id: string
  task_id: string
  author_id: string
  author_email?: string | null
  author_name?: string | null
  content: string
  is_system: boolean
  created_at: string
}

export interface TaskHistoryEntry {
  id: string
  task_id: string
  user_id?: string | null
  action: string
  field_changed?: string | null
  old_value?: string | null
  new_value?: string | null
  created_at: string
}

export interface TaskDetail extends Task {
  comments: TaskComment[]
  history: TaskHistoryEntry[]
  attachments: { id: string; filename: string; file_size: number; mime_type?: string | null; created_at: string }[]
}

export interface TaskListResponse {
  items: Task[]
  total: number
  page: number
}

export interface TaskStats {
  by_priority: Record<string, number>
  avg_reaction_ms: number | null
  avg_resolution_ms: number | null
  total: number
}

export interface LogEntry {
  timestamp: string
  host: string
  service: string
  level: string
  message: string
}

export interface LogHost {
  host: string
  log_count: number
  last_log_at: string | null
}

export interface AgentToken {
  id: string
  org_id: string
  name: string
  token_prefix: string
  host_label: string | null
  check_id?: string | null
  install_key?: string | null
  last_seen_at: string | null
  enabled: boolean
  created_at: string
}

export interface AgentTokenCreated extends AgentToken {
  token: string
  install_url?: string | null
  install_command?: string | null
}

export interface AgentInstallBundle {
  token_id: string
  token: string
  hostname: string | null
  check_id: string | null
  server_url: string
  install_url: string
  install_command: string
}

export interface AgentMtlsBundle {
  cert_pem: string
  key_pem: string
  ca_cert_pem?: string | null
}

export interface TelemetryIP {
  iface: string
  ip: string
}

export interface TelemetryProcess {
  pid: number
  name: string
  cpu_percent: number
  mem_percent: number
}

export interface TelemetryDockerContainer {
  id: string
  name: string
  image: string
  status: string
}

export interface TelemetryVM {
  name: string
  state: string
}

export interface TelemetryProxmoxCluster {
  version: string
  node_count: number
  vm_count: number
  running_vms: number
  lxc_count: number
}

export interface TelemetryProxmoxNode {
  name: string
  status: string
  cpu_usage_percent: number
  cpu_cores: number
  ram_usage_percent: number
  ram_used_bytes: number
  ram_total_bytes: number
  disk_usage_percent: number
  disk_used_bytes: number
  disk_total_bytes: number
  uptime_seconds: number
}

export interface TelemetryProxmoxVM {
  vmid: number
  name: string
  node: string
  type: string
  status: string
  cpu_usage_percent: number
  cpu_cores: number
  ram_usage_percent: number
  ram_used_bytes: number
  ram_total_bytes: number
  disk_usage_percent: number
  disk_used_bytes: number
  disk_total_bytes: number
  uptime_seconds: number
}

export interface TelemetryProxmox {
  enabled: boolean
  connected: boolean
  error?: string | null
  cluster: TelemetryProxmoxCluster
  nodes: TelemetryProxmoxNode[]
  vms: TelemetryProxmoxVM[]
}

export interface TelemetrySnapshot {
  host: string
  timestamp: string
  cpu_usage_percent: number
  ram_usage_percent: number
  disk_usage_percent: number
  ram_total_bytes: number
  ram_used_bytes: number
  disk_total_bytes: number
  disk_used_bytes: number
  load_avg: number[]
  ips: TelemetryIP[]
  processes: TelemetryProcess[]
  docker: TelemetryDockerContainer[]
  vms: TelemetryVM[]
  proxmox?: TelemetryProxmox | null
}

export interface TelemetryHost {
  host: string
  name: string | null
  last_seen_at: string | null
  online: boolean
}

export interface AlertChannel {
  id: string
  org_id: string
  name: string
  type: string
  config: Record<string, unknown>
  enabled: boolean
}

export interface AlertContact {
  id: string
  org_id: string
  name: string
  type: 'email' | 'sms' | 'webhook' | 'telegram'
  value: string
  verified: boolean
  enabled: boolean
}

export interface Integration {
  id: string
  name: string
  description: string
  connected: boolean
  category: string
  available?: boolean
  configure_path?: string | null
}

export type ComponentLinkType = 'check' | 'rack_server' | 'manual'

export interface StatusPageConfig {
  id: string
  org_id: string
  name: string
  slug: string
  description?: string | null
  published: boolean
  monitor_count: number
  custom_domain: string | null
}

export interface StatusComponent {
  id: string
  status_page_id: string
  name: string
  description: string | null
  group: string | null
  link_type: ComponentLinkType
  check_id: string | null
  rack_server_id: string | null
  manual_status: CheckStatus | null
  display_order: number
  show_metrics: boolean
}

export interface StatusPageDetail extends StatusPageConfig {
  components: StatusComponent[]
}

export interface StatusComponentPublic {
  id: string
  name: string
  description: string | null
  group: string | null
  status: CheckStatus
  show_metrics: boolean
  uptime_percent?: number | null
  last_response_ms?: number | null
  link_type: ComponentLinkType
}

export interface MaintenanceWindow {
  id: string
  org_id: string
  name: string
  description?: string | null
  status: 'scheduled' | 'active' | 'completed'
  starts_at: string
  ends_at: string
  monitors: string[]
  affected_check_ids?: string[]
}

export interface MaintenanceInput {
  name: string
  description?: string
  starts_at: string
  ends_at: string
  check_ids?: string[]
}

export interface UserPlan {
  plan_id?: string
  name: string
  price_rub_month?: number | null
  monitors_limit: number
  monitors_used: number
  agents_limit?: number
  agents_used?: number
  racks_limit?: number
  racks_used?: number
  interval_min_seconds: number
  sms_credits: number
  sms_used: number
  status_pages_limit: number
  status_pages_used: number
  members_limit?: number
  members_used?: number
  trial_days_left: number
  checkout_available?: boolean
  checkout_message?: string | null
  csv_export?: boolean
  edition?: string | null
  upgrade_url?: string | null
}

export interface AdminStats {
  users_count: number
  orgs_count: number
  checks_count: number
}

export interface AdminUser {
  id: string
  email: string
  display_name: string | null
  created_at: string
  plan: string | null
  is_platform_admin: boolean
}

export interface AdminUserDetail extends AdminUser {
  orgs: Org[]
  checks: Check[]
  subscription_status: string | null
  past_due: boolean
}

export type OrgMemberRole = 'owner' | 'admin' | 'member' | 'viewer'

export interface AdminUserUpdateBody {
  is_platform_admin?: boolean
  display_name?: string | null
  memberships?: { org_id: string; role: OrgMemberRole }[]
}

export interface AdminOrg {
  id: string
  name: string
  slug: string
  members_count: number
  checks_count: number
  checks_limit: number
  agents_limit: number
  created_at: string
}

export type OrgPermissions = Record<string, { read: boolean; write: boolean }>

export interface OrgMemberRow {
  id: string
  user_id: string
  email: string
  display_name: string | null
  role: OrgMemberRole
  permissions: OrgPermissions
  created_at: string
}

export interface OrgInviteRow {
  id: string
  org_id: string
  email: string
  role: OrgMemberRole
  invite_url: string
  expires_at: string
  accepted_at: string | null
  created_at: string
  email_sent?: boolean
  in_app_notified?: boolean
}

export function parseApiError(text: string, status?: number): string {
  try {
    const body = JSON.parse(text) as { detail?: string | { message?: string } }
    const d = body.detail
    if (typeof d === 'string') return d
    if (d && typeof d === 'object' && d.message) return d.message
  } catch {
    /* not json */
  }
  if (status === 401) return 'Сессия истекла — выйдите и войдите снова'
  if (status === 403) return 'Недостаточно прав для этого действия'
  if (status === 502 || status === 503) {
    return 'Сервер временно недоступен — подождите несколько секунд и обновите страницу'
  }
  return text || 'Ошибка операции'
}

export interface AuditEventRow {
  id: string
  org_id: string | null
  user_id: string | null
  user_email: string | null
  action: string
  resource_type: string | null
  resource_id: string | null
  details: Record<string, unknown>
  ip_address: string | null
  created_at: string
}

export interface SupportMessage {
  id: string
  user_id: string | null
  is_staff: boolean
  body: string
  created_at: string
}

export interface SupportTicket {
  id: string
  org_id: string
  user_id: string
  subject: string
  status: string
  priority: string
  created_at: string
  updated_at: string
  messages: SupportMessage[]
  org_name?: string | null
  user_email?: string | null
}

export interface AppNotification {
  id: string
  org_id: string | null
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export class PlanLimitError extends Error {
  code: string
  limit: number
  used: number

  constructor(code: string, message: string, limit: number, used: number) {
    super(message)
    this.name = 'PlanLimitError'
    this.code = code
    this.limit = limit
    this.used = used
  }
}

export interface ApiKey {
  id: string
  org_id: string
  name: string
  key_prefix: string
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export interface ApiKeyCreated extends ApiKey {
  key: string
}

export interface StatusPagePublic {
  slug: string
  title: string
  description: string | null
  components: StatusComponentPublic[]
}

async function request<T>(path: string, options: RequestInit = {}, attempt = 0): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if ((res.status === 502 || res.status === 503) && attempt < 2) {
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
    return request<T>(path, options, attempt + 1)
  }
  if (!res.ok) {
    const text = await res.text()
    if (res.status === 402) {
      try {
        const body = JSON.parse(text) as { detail?: { code?: string; message?: string; limit?: number; used?: number } }
        const d = body.detail
        if (d?.code) {
          throw new PlanLimitError(
            d.code,
            d.message ?? text,
            d.limit ?? 0,
            d.used ?? 0,
          )
        }
      } catch (e) {
        if (e instanceof PlanLimitError) throw e
      }
    }
    throw new Error(parseApiError(text, res.status))
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

async function downloadCsv(path: string, filename: string): Promise<void> {
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${API_BASE}${path}`, { headers })
  if (!res.ok) {
    const text = await res.text()
    if (res.status === 403) {
      try {
        const body = JSON.parse(text) as { detail?: { message?: string } }
        if (body.detail?.message) throw new Error(body.detail.message)
      } catch (e) {
        if (e instanceof Error && !text.includes('detail')) throw e
      }
    }
    throw new Error(parseApiError(text, res.status))
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const demo = {
  me: () => Promise.resolve(store.demoMe()),
  orgs: () => Promise.resolve(store.demoOrgs()),
  plan: (orgId: string) => Promise.resolve(store.getPlan(orgId)),
  dashboard: (orgId: string) => Promise.resolve(store.getDashboard(orgId)),
  checks: (orgId: string) => Promise.resolve(store.getChecks(orgId)),
  createCheck: (orgId: string, body: Partial<Check>) =>
    Promise.resolve(store.createCheck(orgId, body)),
  updateCheck: (orgId: string, id: string, body: Partial<Check>) =>
    Promise.resolve(store.updateCheck(orgId, id, body)),
  deleteCheck: (orgId: string, id: string) => Promise.resolve(store.deleteCheck(orgId, id)),
  testCheck: (orgId: string, id: string) => Promise.resolve(store.testCheck(orgId, id)),
  checkStats: (orgId: string, id: string) => {
    void orgId
    const check = store.getCheck(orgId, id)
    return Promise.resolve(store.buildCheckStats(check, id))
  },
  incidents: (orgId: string) => Promise.resolve(store.getIncidents(orgId)),
  incident: (orgId: string, id: string) => Promise.resolve(store.getIncident(orgId, id)),
  acknowledgeIncident: (orgId: string, id: string) =>
    Promise.resolve(store.acknowledgeIncident(orgId, id)),
  resolveIncident: (orgId: string, id: string) =>
    Promise.resolve(store.acknowledgeIncident(orgId, id)),
  alertContacts: (orgId: string) => Promise.resolve(store.getAlertContacts(orgId)),
  createAlertContact: (orgId: string, body: Partial<AlertContact>) =>
    Promise.resolve(store.createAlertContact(orgId, body)),
  updateAlertContact: (orgId: string, id: string, body: Partial<AlertContact>) =>
    Promise.resolve(store.updateAlertContact(orgId, id, body)),
  deleteAlertContact: (orgId: string, id: string) =>
    Promise.resolve(store.deleteAlertContact(orgId, id)),
  verifyAlertContact: (orgId: string, id: string) =>
    Promise.resolve(store.verifyAlertContact(orgId, id)),
  alertChannels: (orgId: string) => Promise.resolve(store.getAlertContacts(orgId) as unknown as AlertChannel[]),
  createAlertChannel: (orgId: string, body: object) => {
    const b = body as Partial<AlertContact>
    return Promise.resolve(store.createAlertContact(orgId, b) as unknown as AlertChannel)
  },
  integrations: () => Promise.resolve(store.getIntegrations()),
  toggleIntegration: (id: string) => Promise.resolve(store.toggleIntegration(id)),
  statusPages: (orgId: string) => Promise.resolve(store.getStatusPages(orgId)),
  getStatusPage: (orgId: string, id: string) => Promise.resolve(store.getStatusPage(orgId, id)),
  createStatusPage: (
    orgId: string,
    body: { name: string; slug: string; description?: string; published?: boolean },
  ) => Promise.resolve(store.createStatusPage(orgId, body)),
  updateStatusPage: (orgId: string, id: string, body: Partial<StatusPageConfig>) =>
    Promise.resolve(store.updateStatusPage(orgId, id, body)),
  statusPageComponents: (orgId: string, pageId: string) =>
    Promise.resolve(store.getStatusComponents(orgId, pageId)),
  createStatusComponent: (
    orgId: string,
    pageId: string,
    body: Partial<StatusComponent>,
  ) => Promise.resolve(store.createStatusComponent(orgId, pageId, body)),
  updateStatusComponent: (
    orgId: string,
    pageId: string,
    componentId: string,
    body: Partial<StatusComponent>,
  ) => Promise.resolve(store.updateStatusComponent(orgId, pageId, componentId, body)),
  deleteStatusComponent: (orgId: string, pageId: string, componentId: string) =>
    Promise.resolve(store.deleteStatusComponent(orgId, pageId, componentId)),
  statusPagePublic: (slug: string, orgId: string) =>
    Promise.resolve(store.getStatusPageBySlug(slug, orgId)),
  maintenance: (orgId: string) => Promise.resolve(store.getMaintenance(orgId)),
  createMaintenance: (orgId: string, body: MaintenanceInput) =>
    Promise.resolve(store.createMaintenance(orgId, body)),
  updateMaintenance: (orgId: string, id: string, body: MaintenanceInput) =>
    Promise.resolve(store.updateMaintenance(orgId, id, body)),
  deleteMaintenance: (orgId: string, id: string) =>
    Promise.resolve(store.deleteMaintenance(orgId, id)),
  racks: (orgId: string) => Promise.resolve(store.getRacks(orgId)),
  createRack: (orgId: string, body: import('../types/rack').RackInput) =>
    Promise.resolve(store.createRack(orgId, body)),
  updateRack: (orgId: string, id: string, body: Partial<import('../types/rack').RackInput>) =>
    Promise.resolve(store.updateRack(orgId, id, body)),
  deleteRack: (orgId: string, id: string) => Promise.resolve(store.deleteRack(orgId, id)),
  createRackServer: (
    orgId: string,
    rackId: string,
    body: import('../types/rack').RackServerInput,
  ) => Promise.resolve(store.addRackServer(orgId, rackId, body)),
  updateRackServer: (
    orgId: string,
    rackId: string,
    serverId: string,
    body: Partial<import('../types/rack').RackServerInput>,
  ) => Promise.resolve(store.updateRackServer(orgId, rackId, serverId, body)),
  deleteRackServer: (orgId: string, rackId: string, serverId: string) =>
    Promise.resolve(store.deleteRackServer(orgId, rackId, serverId)),
  apiKeys: (orgId: string) => Promise.resolve(store.getApiKeys(orgId)),
  createApiKey: (orgId: string, body: { name: string }) =>
    Promise.resolve(store.createApiKey(orgId, body.name)),
  revokeApiKey: (orgId: string, id: string) => Promise.resolve(store.revokeApiKey(orgId, id)),
  adminStats: () => Promise.resolve(store.demoAdminStats()),
  adminUsers: () => Promise.resolve(store.demoAdminUsers()),
  adminUser: (id: string) => Promise.resolve(store.demoAdminUser(id)),
  adminUpdateUser: (id: string, body: AdminUserUpdateBody) =>
    Promise.resolve(store.demoAdminUpdateUser(id, body)),
  adminOrgs: () => Promise.resolve(store.demoAdminOrgs()),
  myPermissions: (_orgId: string) =>
    Promise.resolve({
      permissions: {
        monitors: { read: true, write: true },
        racks: { read: true, write: true },
        incidents: { read: true, write: true },
        tasks: { read: true, write: true },
        alert_contacts: { read: true, write: true },
        status_pages: { read: true, write: true },
        maintenance: { read: true, write: true },
        api_keys: { read: true, write: true },
        team: { read: true, write: true },
        audit: { read: true, write: true },
        support: { read: true, write: true },
        billing: { read: true, write: true },
      },
    }),
  members: (orgId: string) => Promise.resolve(store.getDemoMembers(orgId)),
  updateMember: (_orgId: string, _userId: string, body: Partial<OrgMemberRow>) =>
    Promise.resolve({
      id: _userId,
      user_id: _userId,
      email: body.email ?? 'member@monitra.local',
      display_name: body.display_name ?? null,
      role: body.role ?? 'member',
      permissions: body.permissions ?? {},
      created_at: new Date().toISOString(),
    } as OrgMemberRow),
  removeMember: () => Promise.resolve(),
  invites: (_orgId: string) => Promise.resolve([] as OrgInviteRow[]),
  createInvite: (_orgId: string, body: { email: string; role: OrgMemberRole }) =>
    Promise.resolve({
      id: 'inv-demo',
      org_id: demoOrg.id,
      email: body.email,
      role: body.role,
      invite_url: 'https://monitra.example.com/invite/demo',
      expires_at: new Date().toISOString(),
      accepted_at: null,
      created_at: new Date().toISOString(),
    }),
  revokeInvite: () => Promise.resolve(),
  orgAudit: (orgId: string) => Promise.resolve(store.getDemoAudit(orgId)),
  adminAudit: () => Promise.resolve(store.getDemoAudit(demoOrg.id)),
  supportTickets: (_orgId: string, _status?: string) => Promise.resolve([] as SupportTicket[]),
  createSupportTicket: () => Promise.resolve({} as SupportTicket),
  getSupportTicket: () => Promise.resolve({} as SupportTicket),
  addSupportMessage: () => Promise.resolve({} as SupportMessage),
  adminSupportTickets: () => Promise.resolve([] as SupportTicket[]),
  adminSupportReply: () => Promise.resolve({} as SupportMessage),
  notifications: () => Promise.resolve([] as AppNotification[]),
  markNotificationRead: (id: string) =>
    Promise.resolve({
      id,
      org_id: null,
      type: 'demo',
      title: '',
      body: null,
      link: null,
      read_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    }),
  markAllNotificationsRead: () => Promise.resolve(),
  previewInvite: () =>
    Promise.resolve({
      org_id: demoOrg.id,
      org_name: demoOrg.name,
      email: 'invite@example.com',
      role: 'member' as OrgMemberRole,
      expires_at: new Date().toISOString(),
    }),
  acceptInvite: () =>
    Promise.resolve({ org_id: demoOrg.id, org_name: demoOrg.name, already_member: false }),
  exportCheckCsv: async (orgId: string, checkId: string, period = '30d') => {
    const usage = await store.getPlan(orgId)
    if (!catalogById((usage.plan_id ?? 'starter') as PlanId).csvExport) {
      throw new Error('Экспорт CSV доступен на тарифе Pro и выше')
    }
    const check = store.getCheck(orgId, checkId)
    if (!check) throw new Error('Check not found')
    const stats = store.buildCheckStats(check, checkId)
    triggerCsvDownload(`monitra-check-${checkId}-${todayTag()}.csv`, buildCheckCsv(check, stats))
    void period
  },
  exportAllChecksCsv: async (orgId: string, period = '30d') => {
    const usage = await store.getPlan(orgId)
    if (!catalogById((usage.plan_id ?? 'starter') as PlanId).csvExport) {
      throw new Error('Экспорт CSV доступен на тарифе Pro и выше')
    }
    const checks = store.getChecks(orgId)
    const statsById = new Map(
      checks.map((c) => [c.id, store.buildCheckStats(c, c.id)] as const),
    )
    triggerCsvDownload(`monitra-checks-${todayTag()}.csv`, buildAllChecksCsv(checks, statsById))
    void period
  },
  tasks: (orgId: string, params?: { status?: string; search?: string; page?: number }) =>
    Promise.resolve(store.getTasks(orgId, params)),
  task: (orgId: string, taskId: string) => Promise.resolve(store.getTask(orgId, taskId)),
  createTask: (orgId: string, body: Partial<Task> & { title: string }) =>
    Promise.resolve(store.createTask(orgId, body)),
  updateTask: (orgId: string, taskId: string, body: Partial<Task>) =>
    Promise.resolve(store.updateTask(orgId, taskId, body)),
  deleteTask: (orgId: string, taskId: string) => Promise.resolve(store.deleteTask(orgId, taskId)),
  addTaskComment: (orgId: string, taskId: string, content: string) =>
    Promise.resolve(store.addTaskComment(orgId, taskId, content)),
  taskStats: (orgId: string, _period?: 'week' | 'month') =>
    Promise.resolve(store.getTaskStats(orgId)),
  createTaskFromIncident: (orgId: string, incidentId: string) => {
    const incident = store.getIncident(orgId, incidentId)
    return Promise.resolve(
      store.createTask(orgId, {
        title: `Инцидент: ${incident?.check_name ?? incidentId}`,
        type: 'incident',
        priority: 'high',
        related_incident_id: incidentId,
        related_check_id: incident?.check_id ?? null,
      }),
    )
  },
  searchLogs: (
    orgId: string,
    params?: { q?: string; service?: string; level?: string; host?: string; limit?: number },
  ) => Promise.resolve(store.searchDemoLogs(orgId, params)),
  logHosts: (orgId: string) => Promise.resolve(store.getDemoLogHosts(orgId)),
  agents: () =>
    Promise.resolve([
      {
        id: 'demo-agent',
        org_id: demoOrg.id,
        name: 'demo-app-01',
        token_prefix: 'mag_demo',
        host_label: 'demo-app-01',
        check_id: '10000000-0000-4000-8000-000000000001',
        install_key: 'demo-install',
        last_seen_at: new Date().toISOString(),
        enabled: true,
        created_at: new Date().toISOString(),
      },
    ] as AgentToken[]),
  createAgent: (_orgId: string, body: { name: string; host_label?: string }) =>
    Promise.resolve({
      id: 'demo-agent',
      org_id: demoOrg.id,
      name: body.name,
      token_prefix: 'mag_demo',
      token: 'mag_demo_token',
      host_label: body.host_label ?? null,
      check_id: 'demo-check-agent',
      install_key: 'demo-install',
      install_url: 'https://monitra.example.com/agents/install/demo-install',
      last_seen_at: null,
      enabled: true,
      created_at: new Date().toISOString(),
    }),
  provisionAgent: (_orgId: string, _body?: { hostname?: string }) =>
    Promise.resolve({
      id: 'demo-agent',
      org_id: demoOrg.id,
      name: 'Ожидает подключения',
      token_prefix: 'mag_demo',
      token: 'mag_demo_token',
      host_label: null,
      check_id: null,
      install_key: 'demo-install',
      install_url: 'https://monitra.example.com/agents/install/demo-install',
      install_command: 'curl -fsSL https://monitra.example.com/i/demo-install | sudo bash',
      last_seen_at: null,
      enabled: true,
      created_at: new Date().toISOString(),
    }),
  agentInstallBundle: () =>
    Promise.resolve({
      token_id: '90000000-0000-4000-8000-000000000001',
      token: 'mag_demo_token',
      hostname: null,
      check_id: null,
      server_url: 'https://monitra.example.com',
      install_url: 'https://monitra.example.com/agents/install/demo-install',
      install_command: 'curl -fsSL https://monitra.example.com/i/demo-install | sudo bash',
    }),
  revokeAgent: () => Promise.resolve(),
  telemetryHosts: () =>
    Promise.resolve([
      {
        host: 'demo-app-01',
        name: 'demo-app-01',
        last_seen_at: new Date().toISOString(),
        online: true,
      },
    ] as TelemetryHost[]),
  telemetry: () => Promise.reject(new Error('Demo mode')),
  issueAgentMtls: () =>
    Promise.resolve({
      cert_pem: '-----BEGIN CERTIFICATE-----\nDEMO\n-----END CERTIFICATE-----',
      key_pem: '-----BEGIN PRIVATE KEY-----\nDEMO\n-----END PRIVATE KEY-----',
      ca_cert_pem: '-----BEGIN CERTIFICATE-----\nDEMO CA\n-----END CERTIFICATE-----',
    }),
  accessUsers: (orgId: string) => Promise.resolve(store.getDemoMembers(orgId)),
  accessRoles: () => Promise.resolve([] as CustomRole[]),
  createAccessRole: () => Promise.reject(new Error('Demo mode')),
  accessGroups: () => Promise.resolve([] as { id: string; name: string; description?: string }[]),
  createAccessGroup: () => Promise.reject(new Error('Demo mode')),
  accessAudit: (orgId: string) => Promise.resolve(store.getDemoAudit(orgId)),
  enable2FA: () =>
    Promise.resolve({
      qr_code_url: 'https://api.qrserver.com/v1/create-qr-code/?data=otpauth://totp/MonitraDemo',
      backup_codes: ['DEMO-1111', 'DEMO-2222'],
    }),
  verify2FA: () => Promise.resolve({ ok: true }),
  login: () => Promise.reject(new Error('Demo mode: use demo cabinet')),
  refreshToken: () => Promise.reject(new Error('Demo mode')),
  oidcConfig: () =>
    Promise.resolve({
      pkce: 'S256',
      grant_preferred: 'authorization_code',
      client_id: 'monitra-web',
    }),
  passkeysStatus: () =>
    Promise.resolve({
      configured: false,
      account_url: 'http://localhost/auth/realms/monitra/account/#/security/signingin',
    }),
}

const live = {
  me: () => request<User>('/auth/me'),
  register: (body: {
    email: string
    password: string
    first_name: string
    last_name: string
  }) =>
    request<{ ok: boolean; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ access_token: string; refresh_token?: string | null; expires_in: number }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  refreshToken: (refreshToken: string) =>
    request<{ access_token: string; refresh_token?: string | null; expires_in: number }>(
      '/auth/refresh',
      { method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }) },
    ),
  orgs: () => request<Org[]>('/orgs'),
  plan: (orgId: string) =>
    request<UserPlan>(`/orgs/${orgId}/plan`),
  dashboard: (orgId: string) => request<DashboardSummary>(`/orgs/${orgId}/dashboard`),
  checks: (orgId: string) => request<Check[]>(`/orgs/${orgId}/checks`),
  createCheck: (orgId: string, body: Partial<Check>) =>
    request<Check>(`/orgs/${orgId}/checks`, { method: 'POST', body: JSON.stringify(body) }),
  updateCheck: (orgId: string, id: string, body: Partial<Check>) =>
    request<Check>(`/orgs/${orgId}/checks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCheck: (orgId: string, id: string) =>
    request<void>(`/orgs/${orgId}/checks/${id}`, { method: 'DELETE' }),
  testCheck: (orgId: string, id: string) =>
    request<Check>(`/orgs/${orgId}/checks/${id}/test`, { method: 'POST' }),
  checkStats: (orgId: string, id: string) =>
    request<CheckStats>(`/orgs/${orgId}/checks/${id}/results`),
  incidents: (orgId: string) => request<Incident[]>(`/orgs/${orgId}/incidents`),
  incident: (orgId: string, id: string) => request<Incident>(`/orgs/${orgId}/incidents/${id}`),
  acknowledgeIncident: (orgId: string, id: string) =>
    request<Incident>(`/orgs/${orgId}/incidents/${id}/ack`, { method: 'POST' }),
  resolveIncident: (orgId: string, id: string) =>
    request<Incident>(`/orgs/${orgId}/incidents/${id}/resolve`, { method: 'POST' }),
  alertContacts: (orgId: string) => request<AlertContact[]>(`/orgs/${orgId}/alert-contacts`),
  createAlertContact: (orgId: string, body: Partial<AlertContact>) =>
    request<AlertContact>(`/orgs/${orgId}/alert-contacts`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateAlertContact: (orgId: string, id: string, body: Partial<AlertContact>) =>
    request<AlertContact>(`/orgs/${orgId}/alert-contacts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteAlertContact: (orgId: string, id: string) =>
    request<void>(`/orgs/${orgId}/alert-contacts/${id}`, { method: 'DELETE' }),
  verifyAlertContact: (orgId: string, id: string) =>
    request<AlertContact>(`/orgs/${orgId}/alert-contacts/${id}/verify`, { method: 'POST' }),
  alertChannels: (orgId: string) => request<AlertChannel[]>(`/orgs/${orgId}/alert-channels`),
  createAlertChannel: (orgId: string, body: object) =>
    request<AlertChannel>(`/orgs/${orgId}/alert-channels`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  integrations: () => request<Integration[]>('/integrations'),
  toggleIntegration: (id: string) =>
    request<Integration>(`/integrations/${id}/toggle`, { method: 'POST' }),
  statusPages: (orgId: string) => request<StatusPageConfig[]>(`/orgs/${orgId}/status-pages`),
  getStatusPage: (orgId: string, id: string) =>
    request<StatusPageDetail>(`/orgs/${orgId}/status-pages/${id}`),
  createStatusPage: (
    orgId: string,
    body: { name: string; slug: string; description?: string; published?: boolean },
  ) =>
    request<StatusPageConfig>(`/orgs/${orgId}/status-pages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateStatusPage: (orgId: string, id: string, body: Partial<StatusPageConfig>) =>
    request<StatusPageConfig>(`/orgs/${orgId}/status-pages/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  statusPageComponents: (orgId: string, pageId: string) =>
    request<StatusComponent[]>(`/orgs/${orgId}/status-pages/${pageId}/components`),
  createStatusComponent: (orgId: string, pageId: string, body: Partial<StatusComponent>) =>
    request<StatusComponent>(`/orgs/${orgId}/status-pages/${pageId}/components`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateStatusComponent: (
    orgId: string,
    pageId: string,
    componentId: string,
    body: Partial<StatusComponent>,
  ) =>
    request<StatusComponent>(
      `/orgs/${orgId}/status-pages/${pageId}/components/${componentId}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  deleteStatusComponent: (orgId: string, pageId: string, componentId: string) =>
    request<void>(`/orgs/${orgId}/status-pages/${pageId}/components/${componentId}`, {
      method: 'DELETE',
    }),
  statusPagePublic: (slug: string, _orgId: string) =>
    request<StatusPagePublic>(`/public/status-pages/${slug}`),
  createRackServer: (
    orgId: string,
    rackId: string,
    body: import('../types/rack').RackServerInput,
  ) =>
    request<import('../types/rack').RackServer>(`/orgs/${orgId}/racks/${rackId}/servers`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateRackServer: (
    orgId: string,
    rackId: string,
    serverId: string,
    body: Partial<import('../types/rack').RackServerInput>,
  ) =>
    request<import('../types/rack').RackServer>(
      `/orgs/${orgId}/racks/${rackId}/servers/${serverId}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  deleteRackServer: (orgId: string, rackId: string, serverId: string) =>
    request<void>(`/orgs/${orgId}/racks/${rackId}/servers/${serverId}`, { method: 'DELETE' }),
  maintenance: (orgId: string) => request<MaintenanceWindow[]>(`/orgs/${orgId}/maintenance`),
  createMaintenance: (orgId: string, body: MaintenanceInput) =>
    request<MaintenanceWindow>(`/orgs/${orgId}/maintenance`, {
      method: 'POST',
      body: JSON.stringify({
        name: body.name,
        description: body.description,
        starts_at: body.starts_at,
        ends_at: body.ends_at,
        affected_check_ids: body.check_ids ?? [],
      }),
    }),
  updateMaintenance: (orgId: string, id: string, body: MaintenanceInput) =>
    request<MaintenanceWindow>(`/orgs/${orgId}/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: body.name,
        description: body.description,
        starts_at: body.starts_at,
        ends_at: body.ends_at,
        affected_check_ids: body.check_ids ?? [],
      }),
    }),
  deleteMaintenance: (orgId: string, id: string) =>
    request<void>(`/orgs/${orgId}/maintenance/${id}`, { method: 'DELETE' }),
  racks: (orgId: string) => request<import('../types/rack').Rack[]>(`/orgs/${orgId}/racks`),
  createRack: (orgId: string, body: import('../types/rack').RackInput) =>
    request<import('../types/rack').Rack>(`/orgs/${orgId}/racks`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateRack: (orgId: string, id: string, body: Partial<import('../types/rack').RackInput>) =>
    request<import('../types/rack').Rack>(`/orgs/${orgId}/racks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteRack: (orgId: string, id: string) =>
    request<void>(`/orgs/${orgId}/racks/${id}`, { method: 'DELETE' }),
  apiKeys: (orgId: string) => request<ApiKey[]>(`/orgs/${orgId}/api-keys`),
  createApiKey: (orgId: string, body: { name: string }) =>
    request<ApiKeyCreated>(`/orgs/${orgId}/api-keys`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeApiKey: (orgId: string, id: string) =>
    request<ApiKey>(`/orgs/${orgId}/api-keys/${id}`, { method: 'DELETE' }),
  adminStats: () => request<AdminStats>('/admin/stats'),
  adminUsers: () => request<AdminUser[]>('/admin/users'),
  adminUser: (id: string) => request<AdminUserDetail>(`/admin/users/${id}`),
  adminUpdateUser: (id: string, body: AdminUserUpdateBody) =>
    request<AdminUserDetail>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  adminOrgs: () => request<AdminOrg[]>('/admin/orgs'),
  myPermissions: (orgId: string) =>
    request<{ permissions: OrgPermissions }>(`/orgs/${orgId}/permissions/me`),
  members: (orgId: string) => request<OrgMemberRow[]>(`/orgs/${orgId}/members`),
  updateMember: (orgId: string, userId: string, body: { role?: OrgMemberRole; permissions?: OrgPermissions }) =>
    request<OrgMemberRow>(`/orgs/${orgId}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  removeMember: (orgId: string, userId: string) =>
    request<void>(`/orgs/${orgId}/members/${userId}`, { method: 'DELETE' }),
  invites: (orgId: string) => request<OrgInviteRow[]>(`/orgs/${orgId}/invites`),
  createInvite: (orgId: string, body: { email: string; role: OrgMemberRole }) =>
    request<OrgInviteRow>(`/orgs/${orgId}/invites`, { method: 'POST', body: JSON.stringify(body) }),
  revokeInvite: (orgId: string, inviteId: string) =>
    request<void>(`/orgs/${orgId}/invites/${inviteId}`, { method: 'DELETE' }),
  orgAudit: (orgId: string, q?: string) =>
    request<AuditEventRow[]>(`/orgs/${orgId}/audit${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  adminAudit: (q?: string, orgId?: string) => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (orgId) params.set('org_id', orgId)
    const qs = params.toString()
    return request<AuditEventRow[]>(`/admin/audit${qs ? `?${qs}` : ''}`)
  },
  supportTickets: (orgId: string, status?: string) =>
    request<SupportTicket[]>(
      `/orgs/${orgId}/support/tickets${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),
  createSupportTicket: (orgId: string, body: { subject: string; message: string; priority?: string }) =>
    request<SupportTicket>(`/orgs/${orgId}/support/tickets`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getSupportTicket: (orgId: string, ticketId: string) =>
    request<SupportTicket>(`/orgs/${orgId}/support/tickets/${ticketId}`),
  addSupportMessage: (orgId: string, ticketId: string, body: { body: string }) =>
    request<SupportMessage>(`/orgs/${orgId}/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  adminSupportTickets: (status?: string) =>
    request<SupportTicket[]>(
      `/admin/support/tickets${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),
  adminSupportReply: (ticketId: string, body: { body: string; status?: string }) =>
    request<SupportMessage>(`/admin/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  notifications: (unreadOnly = false) =>
    request<AppNotification[]>(`/notifications${unreadOnly ? '?unread_only=true' : ''}`),
  markNotificationRead: (id: string) =>
    request<AppNotification>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request<void>('/notifications/read-all', { method: 'POST' }),
  previewInvite: (token: string) =>
    request<{ org_id: string; org_name: string; email: string; role: OrgMemberRole; expires_at: string }>(`/invites/${token}`),
  acceptInvite: (token: string) =>
    request<{ org_id: string; org_name: string; already_member: boolean }>(`/invites/${token}/accept`, {
      method: 'POST',
    }),
  exportCheckCsv: (orgId: string, checkId: string, period = '30d') =>
    downloadCsv(
      `/orgs/${orgId}/checks/${checkId}/export.csv?period=${encodeURIComponent(period)}`,
      `monitra-check-${checkId}-${todayTag()}.csv`,
    ),
  exportAllChecksCsv: (orgId: string, period = '30d') =>
    downloadCsv(
      `/orgs/${orgId}/checks/export.csv?period=${encodeURIComponent(period)}`,
      `monitra-checks-${todayTag()}.csv`,
    ),
  tasks: (orgId: string, params?: { status?: string; search?: string; page?: number }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.search) qs.set('search', params.search)
    if (params?.page) qs.set('page', String(params.page))
    const q = qs.toString()
    return request<TaskListResponse>(`/orgs/${orgId}/tasks${q ? `?${q}` : ''}`)
  },
  task: (orgId: string, taskId: string) => request<TaskDetail>(`/orgs/${orgId}/tasks/${taskId}`),
  createTask: (orgId: string, body: Partial<Task> & { title: string }) =>
    request<Task>(`/orgs/${orgId}/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (orgId: string, taskId: string, body: Partial<Task>) =>
    request<Task>(`/orgs/${orgId}/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteTask: (orgId: string, taskId: string) =>
    request<void>(`/orgs/${orgId}/tasks/${taskId}`, { method: 'DELETE' }),
  addTaskComment: (orgId: string, taskId: string, content: string) =>
    request<TaskComment>(`/orgs/${orgId}/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  taskStats: (orgId: string, period: 'week' | 'month' = 'week') =>
    request<TaskStats>(`/orgs/${orgId}/tasks/stats?period=${period}`),
  createTaskFromIncident: (orgId: string, incidentId: string) =>
    request<Task>(`/orgs/${orgId}/incidents/${incidentId}/create-task`, { method: 'POST' }),
  searchLogs: (orgId: string, params?: { q?: string; service?: string; level?: string; host?: string; limit?: number }) => {
    const qs = new URLSearchParams()
    if (params?.q) qs.set('q', params.q)
    if (params?.service) qs.set('service', params.service)
    if (params?.level) qs.set('level', params.level)
    if (params?.host) qs.set('host', params.host)
    if (params?.limit) qs.set('limit', String(params.limit))
    const q = qs.toString()
    return request<LogEntry[]>(`/orgs/${orgId}/logs/search${q ? `?${q}` : ''}`)
  },
  logHosts: (orgId: string) => request<LogHost[]>(`/orgs/${orgId}/logs/hosts`),
  agents: (orgId: string) => request<AgentToken[]>(`/orgs/${orgId}/agents`),
  createAgent: (orgId: string, body: { name: string; host_label?: string }) =>
    request<AgentTokenCreated>(`/orgs/${orgId}/agents`, { method: 'POST', body: JSON.stringify(body) }),
  provisionAgent: (orgId: string, body: { hostname?: string } = {}) =>
    request<AgentTokenCreated>(`/orgs/${orgId}/agents/provision`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  agentInstallBundle: (orgId: string, installKey: string) =>
    request<AgentInstallBundle>(`/orgs/${orgId}/agents/install/${encodeURIComponent(installKey)}`),
  revokeAgent: (orgId: string, tokenId: string) =>
    request<void>(`/orgs/${orgId}/agents/${tokenId}`, { method: 'DELETE' }),
  telemetryHosts: (orgId: string) => request<TelemetryHost[]>(`/orgs/${orgId}/telemetry/hosts`),
  telemetry: (orgId: string, host: string) =>
    request<TelemetrySnapshot>(`/orgs/${orgId}/telemetry/${encodeURIComponent(host)}`),
  accessUsers: (orgId: string) => request<OrgMemberRow[]>(`/orgs/${orgId}/access/users`),
  accessRoles: (orgId: string) => request<CustomRole[]>(`/orgs/${orgId}/access/roles`),
  createAccessRole: (orgId: string, body: { name: string; permissions: Record<string, { read: boolean; write: boolean }>; inherits_from?: string }) =>
    request<CustomRole>(`/orgs/${orgId}/access/roles`, { method: 'POST', body: JSON.stringify(body) }),
  accessGroups: (orgId: string) => request<{ id: string; name: string; description?: string }[]>(`/orgs/${orgId}/access/groups`),
  createAccessGroup: (orgId: string, body: { name: string }) =>
    request(`/orgs/${orgId}/access/groups`, { method: 'POST', body: JSON.stringify(body) }),
  accessAudit: (orgId: string) => request<AuditEventRow[]>(`/orgs/${orgId}/access/audit-logs`),
  enable2FA: (orgId: string) => request<{ qr_code_url: string; backup_codes: string[] }>(`/orgs/${orgId}/access/2fa/enable`, { method: 'POST' }),
  verify2FA: (orgId: string, code: string) =>
    request(`/orgs/${orgId}/access/2fa/verify`, { method: 'POST', body: JSON.stringify({ code }) }),
  issueAgentMtls: (orgId: string, tokenId: string) =>
    request<AgentMtlsBundle>(
      `/orgs/${orgId}/agents/${tokenId}/mtls`,
      { method: 'POST' },
    ),
  oidcConfig: () =>
    request<{ pkce: string; grant_preferred: string; client_id: string }>('/auth/oidc'),
  passkeysStatus: () =>
    request<{ configured: boolean; account_url: string }>('/auth/passkeys/status'),
}

export interface CustomRole {
  id: string
  org_id: string
  name: string
  description?: string | null
  permissions: Record<string, { read: boolean; write: boolean }>
  inherits_from?: string | null
  created_at: string
}

type ApiClient = typeof live

function getApi(): ApiClient {
  return (isDemoApi() ? demo : live) as ApiClient
}

/** Resolves demo vs live on each call — demo session must work without page reload. */
export const api: ApiClient = new Proxy({} as ApiClient, {
  get(_target, prop: string | symbol) {
    if (typeof prop !== 'string') return undefined
    const impl = getApi() as Record<string, unknown>
    const val = impl[prop]
    if (typeof val === 'function') {
      return (...args: unknown[]) => (val as (...args: unknown[]) => unknown).apply(impl, args)
    }
    return val
  },
})
