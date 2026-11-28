import type { Rack, RackInput, RackServer, RackServerInput } from '../types/rack'
import {
  demoAlertContacts,
  demoChecks,
  demoIncidents,
  demoIntegrations,
  demoMaintenance,
  demoOrg,
  demoPlan,
  demoRacks,
  demoStatusPages,
} from './demo'
import { generateDemoTimelinePoints, DEMO_SIMULATE_CHECK_ID } from './demoTimeline'
import { PlanLimitError } from './api'
import type {
  AdminOrg,
  AdminStats,
  AdminUser,
  AdminUserDetail,
  AlertContact,
  AuditEventRow,
  Check,
  CheckStats,
  DashboardSummary,
  Incident,
  Integration,
  LogEntry,
  LogHost,
  MaintenanceInput,
  MaintenanceWindow,
  Org,
  OrgMemberRow,
  StatusComponent,
  StatusComponentPublic,
  StatusPageConfig,
  StatusPageDetail,
  ApiKey,
  ApiKeyCreated,
  Task,
  TaskComment,
  TaskDetail,
  TaskListResponse,
  TaskStats,
  User,
  UserPlan,
} from './api'
import { catalogById, type PlanId } from './plans'

export const STORAGE_KEYS = {
  checks: 'monitra-demo-checks',
  incidents: 'monitra-demo-incidents',
  alertContacts: 'monitra-demo-alert-contacts',
  integrations: 'monitra-demo-integrations',
  statusPages: 'monitra-demo-status-pages',
  statusComponents: 'monitra-demo-status-components',
  maintenance: 'monitra-demo-maintenance',
  racks: 'monitra-racks-v1',
  apiKeys: 'monitra-demo-api-keys',
  tasks: 'monitra-demo-tasks',
} as const

const DEMO_ORG_PLAN: PlanId = 'starter'

function getOrgPlanId(_orgId: string): PlanId {
  return DEMO_ORG_PLAN
}

function throwLimit(code: string, message: string, limit: number, used: number): never {
  throw new PlanLimitError(code, message, limit, used)
}

function enforceChecks(orgId: string): void {
  const plan = catalogById(getOrgPlanId(orgId))
  if (plan.customChecksLimit) return
  const used = getChecks(orgId).length
  if (used >= plan.maxChecks) {
    throwLimit('CHECK_001', `Лимит проверок: ${plan.maxChecks}`, plan.maxChecks, used)
  }
}

function enforceRacks(orgId: string): void {
  const plan = catalogById(getOrgPlanId(orgId))
  const used = getRacks(orgId).length
  if (used >= plan.maxRacks) {
    throwLimit('RACK_001', `Лимит стоек: ${plan.maxRacks}`, plan.maxRacks, used)
  }
}

function enforceStatusPages(orgId: string): void {
  const plan = catalogById(getOrgPlanId(orgId))
  const used = getStatusPages(orgId).length
  if (used >= plan.maxStatusPages) {
    throwLimit(
      'STATUS_001',
      `Лимит страниц статуса: ${plan.maxStatusPages}`,
      plan.maxStatusPages,
      used,
    )
  }
}

const DEMO_USER: User = {
  id: 'demo',
  email: 'demo@monitra.local',
  display_name: 'Алексей Иванов',
}

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function saveJson<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    /* ignore quota */
  }
}

function loadList<T>(key: string, seed: T[]): T[] {
  const stored = loadJson<T[]>(key)
  return stored && Array.isArray(stored) ? stored : [...seed]
}

function saveList<T>(key: string, data: T[]): void {
  saveJson(key, data)
}

function filterOrg<T extends { org_id: string }>(items: T[], orgId: string): T[] {
  return items.filter((i) => i.org_id === orgId)
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function computeSummary(checks: Check[]): DashboardSummary {
  const active = checks.filter((c) => c.status !== 'paused')
  const responseValues = active
    .map((c) => c.last_response_ms)
    .filter((ms): ms is number => ms != null)
  const avg =
    responseValues.length > 0
      ? Math.round(responseValues.reduce((a, b) => a + b, 0) / responseValues.length)
      : null

  return {
    total: checks.length,
    up: checks.filter((c) => c.status === 'up').length,
    down: checks.filter((c) => c.status === 'down').length,
    degraded: checks.filter((c) => c.status === 'degraded').length,
    paused: checks.filter((c) => c.status === 'paused').length,
    avg_response_ms: avg,
  }
}

export const DEMO_DATA_CHANGED_EVENT = 'monitra-demo-data-changed'

export function seedFromId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}

export function buildCheckStats(check: Check | undefined, checkId: string): CheckStats {
  const liveDown = check?.status === 'down'
  const points = generateDemoTimelinePoints(checkId, check, {
    hours: 30 * 24,
    stepMinutes: 30,
    liveDown,
  })
  return {
    check_id: checkId,
    uptime_percent: check?.uptime_percent ?? 99,
    avg_response_ms: check?.last_response_ms ?? 50,
    points,
  }
}

export function buildCheckLogs(check: Check | undefined) {
  return Array.from({ length: 20 }, (_, i) => ({
    id: `log-${i}`,
    checked_at: new Date(Date.now() - i * 60000).toISOString(),
    status: i === 0 && check?.status === 'down' ? 'down' : 'up',
    response_ms: check?.last_response_ms ? check.last_response_ms + (i % 3) * 5 : null,
    message: i === 0 && check?.status === 'down' ? 'Connection timeout' : 'OK',
  }))
}

// --- Auth ---

/** Ensure demo monitors/racks exist after «Демо-кабинет» (fixes empty localStorage). */
export function seedDemoStorage(): void {
  const checks = loadJson<Check[]>(STORAGE_KEYS.checks)
  if (!checks || !Array.isArray(checks) || checks.length < 10) {
    saveList(STORAGE_KEYS.checks, demoChecks)
  }

  const demoById = new Map(demoRacks.map((r) => [r.id, r]))
  const racks = loadJson<Rack[]>(STORAGE_KEYS.racks)
  if (!racks || !Array.isArray(racks) || racks.length === 0) {
    saveList(STORAGE_KEYS.racks, demoRacks)
    return
  }

  const merged = racks.map((rack) => {
    const demo = demoById.get(rack.id)
    if (!demo) return rack
    return {
      ...rack,
      hall_id: rack.hall_id ?? demo.hall_id,
      row_id: rack.row_id ?? demo.row_id,
      map_x: rack.map_x ?? demo.map_x,
      map_z: rack.map_z ?? demo.map_z,
      map_rotation: rack.map_rotation ?? demo.map_rotation ?? 0,
    }
  })
  saveList(STORAGE_KEYS.racks, merged)
}

export function demoMe(): User {
  return DEMO_USER
}

export function demoOrgs(): Org[] {
  return [{ ...demoOrg, role: 'admin' }]
}

// --- Checks ---

function allChecks(): Check[] {
  return loadList(STORAGE_KEYS.checks, demoChecks)
}

function saveChecks(checks: Check[]): void {
  saveList(STORAGE_KEYS.checks, checks)
}

export function getChecks(orgId: string): Check[] {
  return filterOrg(allChecks(), orgId)
}

export function getCheck(orgId: string, id: string): Check | undefined {
  return getChecks(orgId).find((c) => c.id === id)
}

export function createCheck(orgId: string, body: Partial<Check>): Check {
  enforceChecks(orgId)
  const checks = allChecks()
  const check: Check = {
    id: newId('10000000-0000-4000-8000'),
    org_id: orgId,
    name: body.name ?? 'New monitor',
    type: body.type ?? 'http',
    url: body.url ?? null,
    host: body.host ?? null,
    port: body.port ?? null,
    method: body.method ?? 'GET',
    interval_seconds: body.interval_seconds ?? 60,
    timeout_seconds: body.timeout_seconds ?? 30,
    status: 'pending',
    last_checked_at: null,
    last_response_ms: null,
    uptime_percent: 100,
    uptime_24h: 100,
    uptime_7d: 100,
    uptime_30d: 100,
    group: body.group,
    keyword: body.keyword ?? null,
    heartbeat_token:
      body.heartbeat_token ??
      (body.type === 'heartbeat' ? crypto.randomUUID().replace(/-/g, '') : null),
    rack_server_id: body.rack_server_id ?? null,
  }
  saveChecks([...checks, check])
  return check
}

export function updateCheck(orgId: string, id: string, body: Partial<Check>): Check {
  const checks = allChecks()
  const idx = checks.findIndex((c) => c.id === id && c.org_id === orgId)
  if (idx < 0) throw new Error('Check not found')
  const updated = { ...checks[idx], ...body, id, org_id: orgId }
  checks[idx] = updated
  saveChecks(checks)
  return updated
}

export function deleteCheck(orgId: string, id: string): void {
  saveChecks(allChecks().filter((c) => !(c.id === id && c.org_id === orgId)))
}

export function testCheck(orgId: string, id: string): Check {
  const check = getCheck(orgId, id)
  if (!check) throw new Error('Check not found')

  const seed = seedFromId(id + Date.now())
  const roll = seed % 100
  let status: Check['status'] = 'up'
  let responseMs: number | null = 40 + (seed % 200)
  let message = 'OK'

  if (roll < 8) {
    status = 'down'
    responseMs = null
    message = 'Connection timeout'
  } else if (roll < 18) {
    status = 'degraded'
    responseMs = 800 + (seed % 400)
    message = 'Slow response'
  }

  const updated = updateCheck(orgId, id, {
    status: check.status === 'paused' ? 'paused' : status,
    last_checked_at: new Date().toISOString(),
    last_response_ms: check.status === 'paused' ? null : responseMs,
  })

  if (status === 'down' && check.status !== 'paused') {
    createIncidentFromCheck(updated, message)
  }

  return updated
}

export function getDashboard(orgId: string): DashboardSummary {
  return computeSummary(getChecks(orgId))
}

// --- Incidents ---

function allIncidents(): Incident[] {
  return loadList(STORAGE_KEYS.incidents, demoIncidents)
}

function saveIncidents(incidents: Incident[]): void {
  saveList(STORAGE_KEYS.incidents, incidents)
}

export function getIncidents(orgId: string): Incident[] {
  return filterOrg(allIncidents(), orgId)
    .map((i) => withIncidentDuration(i))
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
}

function withIncidentDuration(incident: Incident): Incident {
  const end = incident.resolved_at ? new Date(incident.resolved_at).getTime() : Date.now()
  const minutes = Math.max(0, Math.round((end - new Date(incident.started_at).getTime()) / 60000))
  return { ...incident, duration_minutes: minutes }
}

export function getIncident(orgId: string, id: string): Incident {
  const incident = allIncidents().find((i) => i.id === id && i.org_id === orgId)
  if (!incident) throw new Error('Инцидент не найден')
  return withIncidentDuration(incident)
}

function createIncidentFromCheck(check: Check, message: string): Incident {
  const incidents = allIncidents()
  const open = incidents.find(
    (i) => i.check_id === check.id && i.status === 'open' && i.org_id === check.org_id,
  )
  if (open) return open

  const incident: Incident = {
    id: newId('30000000-0000-4000-8000'),
    check_id: check.id,
    org_id: check.org_id,
    status: 'open',
    started_at: new Date().toISOString(),
    resolved_at: null,
    duration_minutes: 0,
    message,
    check_name: check.name,
  }
  saveIncidents([incident, ...incidents])
  return incident
}

export function acknowledgeIncident(orgId: string, id: string): Incident {
  const incidents = allIncidents()
  const idx = incidents.findIndex((i) => i.id === id && i.org_id === orgId)
  if (idx < 0) throw new Error('Incident not found')
  const incident = incidents[idx]
  const resolved: Incident = {
    ...incident,
    status: 'resolved',
    resolved_at: new Date().toISOString(),
    duration_minutes: Math.max(
      1,
      Math.round((Date.now() - new Date(incident.started_at).getTime()) / 60000),
    ),
  }
  incidents[idx] = resolved
  saveIncidents(incidents)
  return resolved
}

export function simulateDemoFailure(orgId: string): { check: Check; incident: Incident } {
  const check = updateCheck(orgId, DEMO_SIMULATE_CHECK_ID, {
    status: 'down',
    last_checked_at: new Date().toISOString(),
    last_response_ms: null,
    uptime_24h: 94.2,
    uptime_7d: 97.1,
    uptime_30d: 98.4,
  })
  const incident = createIncidentFromCheck(
    check,
    'Критическая ошибка: узел Server-01 не отвечает (timeout 30 с)',
  )
  return { check, incident }
}

export function recoverDemoFailure(orgId: string): Check | null {
  const check = getCheck(orgId, DEMO_SIMULATE_CHECK_ID)
  if (!check) return null
  const incidents = allIncidents()
  const updatedIncidents = incidents.map((i) => {
    if (i.check_id !== check.id || i.status !== 'open' || i.org_id !== orgId) return i
    return {
      ...i,
      status: 'resolved' as const,
      resolved_at: new Date().toISOString(),
      duration_minutes: Math.max(1, Math.round((Date.now() - new Date(i.started_at).getTime()) / 60000)),
    }
  })
  saveIncidents(updatedIncidents)
  return updateCheck(orgId, DEMO_SIMULATE_CHECK_ID, {
    status: 'up',
    last_checked_at: new Date().toISOString(),
    last_response_ms: 52,
    uptime_24h: 99.6,
    uptime_7d: 99.4,
    uptime_30d: 99.2,
  })
}

// --- Alert contacts ---

function allAlertContacts(): AlertContact[] {
  return loadList(STORAGE_KEYS.alertContacts, demoAlertContacts)
}

export function getAlertContacts(orgId: string): AlertContact[] {
  return filterOrg(allAlertContacts(), orgId)
}

export function createAlertContact(orgId: string, body: Partial<AlertContact>): AlertContact {
  if (body.type === 'sms') {
    const plan = catalogById(getOrgPlanId(orgId))
    if (!plan.sms) {
      throwLimit('SMS_001', 'SMS доступны на тарифе Pro и выше', 0, 0)
    }
  }
  const contacts = allAlertContacts()
  const contact: AlertContact = {
    id: newId('40000000-0000-4000-8000'),
    org_id: orgId,
    name: body.name ?? 'New contact',
    type: body.type ?? 'email',
    value: body.value ?? '',
    verified: false,
    enabled: body.enabled ?? true,
  }
  saveList(STORAGE_KEYS.alertContacts, [...contacts, contact])
  return contact
}

export function updateAlertContact(
  orgId: string,
  id: string,
  body: Partial<AlertContact>,
): AlertContact {
  const contacts = allAlertContacts()
  const idx = contacts.findIndex((c) => c.id === id && c.org_id === orgId)
  if (idx < 0) throw new Error('Contact not found')
  contacts[idx] = { ...contacts[idx], ...body, id, org_id: orgId }
  saveList(STORAGE_KEYS.alertContacts, contacts)
  return contacts[idx]
}

export function deleteAlertContact(orgId: string, id: string): void {
  saveList(
    STORAGE_KEYS.alertContacts,
    allAlertContacts().filter((c) => !(c.id === id && c.org_id === orgId)),
  )
}

export function verifyAlertContact(orgId: string, id: string): AlertContact {
  return updateAlertContact(orgId, id, { verified: true })
}

// --- Integrations ---

function allIntegrations(): Integration[] {
  return loadList(STORAGE_KEYS.integrations, demoIntegrations)
}

export function getIntegrations(): Integration[] {
  return allIntegrations()
}

export function toggleIntegration(id: string): Integration {
  const items = allIntegrations()
  const idx = items.findIndex((i) => i.id === id)
  if (idx < 0) throw new Error('Integration not found')
  const item = items[idx]
  if (item.available === false) {
    throw new Error('Integration is not available')
  }
  // Available channels are configured under Alert contacts — no fake connected flip.
  return item
}

// --- Status pages ---

function allStatusPages(): StatusPageConfig[] {
  return loadList(STORAGE_KEYS.statusPages, demoStatusPages)
}

function allStatusComponents(): StatusComponent[] {
  const stored = loadList<StatusComponent>(STORAGE_KEYS.statusComponents, [])
  if (stored.length > 0) return stored
  const demoPage = demoStatusPages[0]
  const checks = demoChecks.filter((c) => c.org_id === demoPage.org_id)
  const seeded = checks.slice(0, 6).map((c, i) => ({
    id: newId(`51000000-0000-4000-8000-00000000000${i + 1}`),
    status_page_id: demoPage.id,
    name: c.name,
    description: null,
    group: 'Сервисы',
    link_type: 'check' as const,
    check_id: c.id,
    rack_server_id: null,
    manual_status: null,
    display_order: i,
    show_metrics: true,
  }))
  saveList(STORAGE_KEYS.statusComponents, seeded)
  return seeded
}

function saveStatusComponents(components: StatusComponent[]): void {
  saveList(STORAGE_KEYS.statusComponents, components)
}

function pageComponents(pageId: string): StatusComponent[] {
  return allStatusComponents()
    .filter((c) => c.status_page_id === pageId)
    .sort((a, b) => a.display_order - b.display_order)
}

function resolveComponentPublic(c: StatusComponent, orgId: string): StatusComponentPublic {
  let status: StatusComponentPublic['status'] = 'up'
  let uptime: number | null = null
  let response: number | null = null

  if (c.link_type === 'manual' && c.manual_status) {
    status = c.manual_status
  } else if (c.link_type === 'rack_server' && c.rack_server_id) {
    for (const rack of getRacks(orgId)) {
      const server = rack.servers.find((s) => s.id === c.rack_server_id)
      if (server) {
        status =
          server.ping_status === 'down'
            ? 'down'
            : server.ping_status === 'degraded'
              ? 'degraded'
              : server.ping_status === 'up'
                ? 'up'
                : 'pending'
        break
      }
    }
  } else if (c.check_id) {
    const check = getChecks(orgId).find((ch) => ch.id === c.check_id)
    if (check) {
      status = check.status
      if (c.show_metrics) {
        uptime = check.uptime_percent
        response = check.last_response_ms
      }
    }
  }

  return {
    id: c.id,
    name: c.name,
    description: c.description,
    group: c.group,
    status,
    show_metrics: c.show_metrics,
    uptime_percent: uptime,
    last_response_ms: response,
    link_type: c.link_type,
  }
}

export function getStatusPages(orgId: string): StatusPageConfig[] {
  return filterOrg(allStatusPages(), orgId).map((p) => ({
    ...p,
    monitor_count: pageComponents(p.id).length,
  }))
}

export function getStatusPage(orgId: string, pageId: string): StatusPageDetail {
  const page = allStatusPages().find((p) => p.id === pageId && p.org_id === orgId)
  if (!page) throw new Error('Status page not found')
  const components = pageComponents(pageId)
  return { ...page, monitor_count: components.length, components }
}

export function createStatusPage(
  orgId: string,
  body: { name: string; slug: string; description?: string; published?: boolean },
): StatusPageConfig {
  enforceStatusPages(orgId)
  const pages = allStatusPages()
  const slug = body.slug.trim().toLowerCase()
  if (pages.some((p) => p.slug === slug)) throw new Error('Slug already in use')
  const page: StatusPageConfig = {
    id: newId('50000000-0000-4000-8000'),
    org_id: orgId,
    name: body.name.trim(),
    slug,
    description: body.description ?? null,
    published: body.published ?? false,
    monitor_count: 0,
    custom_domain: null,
  }
  saveList(STORAGE_KEYS.statusPages, [...pages, page])
  return page
}

export function getStatusPageBySlug(slug: string, orgId: string) {
  const page = allStatusPages().find((p) => p.slug === slug)
  const checks = getChecks(orgId).filter((c) => c.status !== 'paused')
  if (!page) {
    if (slug !== 'demo') {
      return {
        slug,
        title: slug,
        description: 'Демо-страница статуса',
        components: checks.slice(0, 6).map((c) => resolveComponentPublic({
          id: c.id,
          status_page_id: '',
          name: c.name,
          description: null,
          group: 'Сервисы',
          link_type: 'check',
          check_id: c.id,
          rack_server_id: null,
          manual_status: null,
          display_order: 0,
          show_metrics: true,
        }, orgId)),
      }
    }
    return {
      slug: 'demo',
      title: 'Публичный статус Monitra',
      description: 'Демо-страница статуса',
      components: checks.slice(0, 6).map((c, i) =>
        resolveComponentPublic({
          id: c.id,
          status_page_id: demoStatusPages[0].id,
          name: c.name,
          description: null,
          group: 'Сервисы',
          link_type: 'check',
          check_id: c.id,
          rack_server_id: null,
          manual_status: null,
          display_order: i,
          show_metrics: true,
        }, orgId),
      ),
    }
  }
  const components = pageComponents(page.id).map((c) => resolveComponentPublic(c, orgId))
  return {
    slug: page.slug,
    title: page.name,
    description: page.description ?? (page.custom_domain ? `Домен: ${page.custom_domain}` : null),
    components:
      components.length > 0
        ? components
        : checks.slice(0, page.monitor_count || 6).map((c, i) =>
            resolveComponentPublic({
              id: c.id,
              status_page_id: page.id,
              name: c.name,
              description: null,
              group: 'Сервисы',
              link_type: 'check',
              check_id: c.id,
              rack_server_id: null,
              manual_status: null,
              display_order: i,
              show_metrics: true,
            }, orgId),
          ),
  }
}

export function updateStatusPage(
  orgId: string,
  id: string,
  body: Partial<StatusPageConfig>,
): StatusPageConfig {
  const pages = allStatusPages()
  const idx = pages.findIndex((p) => p.id === id && p.org_id === orgId)
  if (idx < 0) throw new Error('Status page not found')
  pages[idx] = {
    ...pages[idx],
    ...body,
    id,
    org_id: orgId,
    monitor_count: pageComponents(id).length,
  }
  saveList(STORAGE_KEYS.statusPages, pages)
  return pages[idx]
}

export function getStatusComponents(orgId: string, pageId: string): StatusComponent[] {
  const page = allStatusPages().find((p) => p.id === pageId && p.org_id === orgId)
  if (!page) throw new Error('Status page not found')
  return pageComponents(pageId)
}

export function createStatusComponent(
  orgId: string,
  pageId: string,
  body: Partial<StatusComponent>,
): StatusComponent {
  const page = allStatusPages().find((p) => p.id === pageId && p.org_id === orgId)
  if (!page) throw new Error('Status page not found')
  const list = allStatusComponents()
  const order =
    body.display_order ??
    (list.filter((c) => c.status_page_id === pageId).reduce((m, c) => Math.max(m, c.display_order), -1) + 1)
  const comp: StatusComponent = {
    id: newId('51000000-0000-4000-8000'),
    status_page_id: pageId,
    name: body.name?.trim() || 'Компонент',
    description: body.description ?? null,
    group: body.group ?? null,
    link_type: body.link_type ?? 'check',
    check_id: body.check_id ?? null,
    rack_server_id: body.rack_server_id ?? null,
    manual_status: body.manual_status ?? null,
    display_order: order,
    show_metrics: body.show_metrics ?? true,
  }
  saveStatusComponents([...list, comp])
  return comp
}

export function updateStatusComponent(
  orgId: string,
  pageId: string,
  componentId: string,
  body: Partial<StatusComponent>,
): StatusComponent {
  const page = allStatusPages().find((p) => p.id === pageId && p.org_id === orgId)
  if (!page) throw new Error('Status page not found')
  const list = allStatusComponents()
  const idx = list.findIndex((c) => c.id === componentId && c.status_page_id === pageId)
  if (idx < 0) throw new Error('Component not found')
  list[idx] = { ...list[idx], ...body, id: componentId, status_page_id: pageId }
  saveStatusComponents(list)
  return list[idx]
}

export function deleteStatusComponent(
  orgId: string,
  pageId: string,
  componentId: string,
): void {
  const page = allStatusPages().find((p) => p.id === pageId && p.org_id === orgId)
  if (!page) throw new Error('Status page not found')
  saveStatusComponents(
    allStatusComponents().filter(
      (c) => !(c.id === componentId && c.status_page_id === pageId),
    ),
  )
}

// --- Maintenance ---

function allMaintenance(): MaintenanceWindow[] {
  return loadList(STORAGE_KEYS.maintenance, demoMaintenance)
}

export function getMaintenance(orgId: string): MaintenanceWindow[] {
  return filterOrg(allMaintenance(), orgId)
}

function maintenanceStatus(starts_at: string, ends_at: string): MaintenanceWindow['status'] {
  const now = Date.now()
  const s = new Date(starts_at).getTime()
  const e = new Date(ends_at).getTime()
  if (now >= e) return 'completed'
  if (now >= s) return 'active'
  return 'scheduled'
}

function resolveMaintenanceMonitors(orgId: string, checkIds: string[]): {
  monitors: string[]
  affected_check_ids: string[]
} {
  const orgChecks = getChecks(orgId)
  const selected = orgChecks.filter((c) => checkIds.includes(c.id))
  return {
    monitors: selected.map((c) => c.name),
    affected_check_ids: selected.map((c) => c.id),
  }
}

export function createMaintenance(orgId: string, body: MaintenanceInput): MaintenanceWindow {
  const items = allMaintenance()
  const checkIds = body.check_ids ?? []
  const { monitors, affected_check_ids } = resolveMaintenanceMonitors(orgId, checkIds)
  const window: MaintenanceWindow = {
    id: newId('60000000-0000-4000-8000'),
    org_id: orgId,
    name: body.name,
    description: body.description,
    status: maintenanceStatus(body.starts_at, body.ends_at),
    starts_at: body.starts_at,
    ends_at: body.ends_at,
    monitors,
    affected_check_ids,
  }
  saveList(STORAGE_KEYS.maintenance, [...items, window])
  return window
}

export function updateMaintenance(
  orgId: string,
  id: string,
  body: MaintenanceInput,
): MaintenanceWindow {
  const items = allMaintenance()
  const idx = items.findIndex((w) => w.id === id && w.org_id === orgId)
  if (idx < 0) throw new Error('Maintenance window not found')
  const checkIds = body.check_ids ?? []
  const { monitors, affected_check_ids } = resolveMaintenanceMonitors(orgId, checkIds)
  items[idx] = {
    ...items[idx],
    name: body.name,
    description: body.description,
    starts_at: body.starts_at,
    ends_at: body.ends_at,
    status: maintenanceStatus(body.starts_at, body.ends_at),
    monitors,
    affected_check_ids,
  }
  saveList(STORAGE_KEYS.maintenance, items)
  return items[idx]
}

export function deleteMaintenance(orgId: string, id: string): void {
  saveList(
    STORAGE_KEYS.maintenance,
    allMaintenance().filter((w) => !(w.id === id && w.org_id === orgId)),
  )
}

// --- Racks ---

function allRacks(): Rack[] {
  return loadList(STORAGE_KEYS.racks, demoRacks)
}

function saveRacks(racks: Rack[]): void {
  saveList(STORAGE_KEYS.racks, racks)
}

export function getRacks(orgId: string): Rack[] {
  return filterOrg(allRacks(), orgId)
}

export function createRack(orgId: string, body: RackInput): Rack {
  enforceRacks(orgId)
  const racks = allRacks()
  const rack: Rack = {
    id: newId('70000000-0000-4000-8000'),
    org_id: orgId,
    servers: [],
    ...body,
  }
  saveRacks([...racks, rack])
  return rack
}

export function updateRack(orgId: string, id: string, body: Partial<Rack>): Rack {
  const racks = allRacks()
  const idx = racks.findIndex((r) => r.id === id && r.org_id === orgId)
  if (idx < 0) throw new Error('Rack not found')
  racks[idx] = { ...racks[idx], ...body, id, org_id: orgId }
  saveRacks(racks)
  return racks[idx]
}

export function deleteRack(orgId: string, id: string): void {
  saveRacks(allRacks().filter((r) => !(r.id === id && r.org_id === orgId)))
}

export function addRackServer(
  orgId: string,
  rackId: string,
  body: RackServerInput,
): RackServer {
  const racks = allRacks()
  const idx = racks.findIndex((r) => r.id === rackId && r.org_id === orgId)
  if (idx < 0) throw new Error('Rack not found')
  const server: RackServer = {
    id: newId('71000000-0000-4000-8000'),
    rack_id: rackId,
    ping_status: body.ping_enabled ? 'up' : 'unknown',
    ...body,
    ports: body.ports.map((p) => ({ ...p, status: p.status ?? 'up' })),
  }
  racks[idx] = { ...racks[idx], servers: [...racks[idx].servers, server] }
  saveRacks(racks)
  return server
}

export function updateRackServer(
  orgId: string,
  rackId: string,
  serverId: string,
  body: Partial<RackServerInput>,
): RackServer {
  const racks = allRacks()
  const idx = racks.findIndex((r) => r.id === rackId && r.org_id === orgId)
  if (idx < 0) throw new Error('Rack not found')
  const serverIdx = racks[idx].servers.findIndex((s) => s.id === serverId)
  if (serverIdx < 0) throw new Error('Server not found')
  const prev = racks[idx].servers[serverIdx]
  const ports = body.ports
    ? body.ports.map((p) => ({
        port: p.port,
        status: p.status ?? prev.ports.find((x) => x.port === p.port)?.status ?? 'up',
      }))
    : prev.ports
  const server: RackServer = { ...prev, ...body, ports }
  const servers = [...racks[idx].servers]
  servers[serverIdx] = server
  racks[idx] = { ...racks[idx], servers }
  saveRacks(racks)
  return server
}

export function deleteRackServer(orgId: string, rackId: string, serverId: string): void {
  const racks = allRacks()
  const idx = racks.findIndex((r) => r.id === rackId && r.org_id === orgId)
  if (idx < 0) throw new Error('Rack not found')
  racks[idx] = {
    ...racks[idx],
    servers: racks[idx].servers.filter((s) => s.id !== serverId),
  }
  saveRacks(racks)
}

// --- API keys ---

function allApiKeys(): ApiKey[] {
  return loadList(STORAGE_KEYS.apiKeys, [])
}

function saveApiKeys(keys: ApiKey[]): void {
  saveList(STORAGE_KEYS.apiKeys, keys)
}

export function getApiKeys(orgId: string): ApiKey[] {
  return filterOrg(allApiKeys(), orgId).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
}

export function createApiKey(orgId: string, name: string): ApiKeyCreated {
  const secret = crypto.randomUUID().replace(/-/g, '')
  const full = `mnt_${secret}`
  const prefix = full.slice(0, 12)
  const row: ApiKey = {
    id: newId('api'),
    org_id: orgId,
    name: name.trim(),
    key_prefix: prefix,
    created_at: new Date().toISOString(),
    last_used_at: null,
    revoked_at: null,
  }
  const keys = allApiKeys()
  saveApiKeys([...keys, row])
  return { ...row, key: full }
}

export function revokeApiKey(orgId: string, id: string): ApiKey {
  const keys = allApiKeys()
  const idx = keys.findIndex((k) => k.id === id && k.org_id === orgId)
  if (idx < 0) throw new Error('API key not found')
  keys[idx] = { ...keys[idx], revoked_at: new Date().toISOString() }
  saveApiKeys(keys)
  return keys[idx]
}

// --- Plan ---

export function getPlan(orgId: string): UserPlan {
  const planId = getOrgPlanId(orgId)
  const catalog = catalogById(planId)
  const used = getChecks(orgId).length
  const pagesUsed = getStatusPages(orgId).length
  const racksUsed = getRacks(orgId).length
  return {
    plan_id: planId,
    name: planId === 'starter' ? 'Community (Starter)' : catalog.name,
    price_rub_month: catalog.customPricing ? undefined : catalog.priceRub,
    monitors_limit: catalog.maxChecks,
    monitors_used: used,
    racks_limit: catalog.maxRacks,
    racks_used: racksUsed,
    status_pages_limit: catalog.maxStatusPages,
    status_pages_used: pagesUsed,
    interval_min_seconds: catalog.minIntervalSeconds,
    sms_credits: catalog.sms ? 100 : 0,
    sms_used: demoPlan.sms_used,
    trial_days_left: planId === 'trial' ? 14 : catalog.trialDays,
    checkout_available: false,
    edition: 'community',
    upgrade_url: 'https://monitra.ru',
    csv_export: catalog.csvExport,
  }
}

// --- Admin (demo) ---

export function demoAdminStats(): AdminStats {
  const checks = allChecks()
  return {
    users_count: 1,
    orgs_count: 1,
    checks_count: checks.length,
  }
}

export function demoAdminUsers(): AdminUser[] {
  return [
    {
      id: DEMO_USER.id,
      email: DEMO_USER.email,
      display_name: DEMO_USER.display_name,
      created_at: new Date().toISOString(),
      plan: getOrgPlanId(demoOrg.id),
      is_platform_admin: false,
    },
  ]
}

export function demoAdminUser(id: string): AdminUserDetail {
  const base = demoAdminUsers().find((u) => u.id === id)
  if (!base) throw new Error('User not found')
  return {
    ...base,
    orgs: demoOrgs(),
    checks: getChecks(demoOrg.id),
    subscription_status: 'active',
    past_due: false,
  }
}

const demoOrgRoles = new Map<string, Org['role']>()

export function demoAdminUpdateUser(
  id: string,
  body: import('./api').AdminUserUpdateBody,
): AdminUserDetail {
  if (body.is_platform_admin !== undefined && id === DEMO_USER.id) {
    // demo cabinet never grants platform admin
  }
  if (body.memberships) {
    for (const m of body.memberships) {
      demoOrgRoles.set(m.org_id, m.role)
    }
  }
  const detail = demoAdminUser(id)
  return {
    ...detail,
    is_platform_admin: body.is_platform_admin ?? detail.is_platform_admin,
    display_name: body.display_name ?? detail.display_name,
    orgs: detail.orgs.map((o) => ({
      ...o,
      role: demoOrgRoles.get(o.id) ?? o.role ?? 'admin',
    })),
  }
}

export function demoAdminOrgs(): AdminOrg[] {
  const catalog = catalogById(getOrgPlanId(demoOrg.id))
  return [
    {
      id: demoOrg.id,
      name: demoOrg.name,
      slug: demoOrg.slug,
      members_count: 1,
      checks_count: getChecks(demoOrg.id).length,
      checks_limit: catalog.maxChecks,
      agents_limit: catalog.maxAgents,
      created_at: new Date().toISOString(),
    },
  ]
}

const DEMO_FULL_PERMS = Object.fromEntries(
  [
    'monitors',
    'racks',
    'incidents',
    'tasks',
    'alert_contacts',
    'status_pages',
    'maintenance',
    'api_keys',
    'team',
    'audit',
    'support',
    'billing',
  ].map((k) => [k, { read: true, write: true }]),
)

function seedDemoTasks(): Task[] {
  const now = Date.now()
  return [
    {
      id: 'task-demo-1',
      org_id: demoOrg.id,
      title: 'Разобрать алерт API Monitra',
      description: 'Проверить логи nginx и рестарт после ночного всплеска latency.',
      type: 'incident',
      priority: 'high',
      status: 'in_progress',
      assignee_id: 'demo',
      creator_id: 'demo',
      due_date: new Date(now + 86400_000).toISOString(),
      tags: ['api', 'production'],
      related_incident_id: demoIncidents[0]?.id ?? null,
      related_check_id: demoChecks[0]?.id ?? null,
      position: 0,
      created_at: new Date(now - 3 * 3600_000).toISOString(),
      updated_at: new Date(now - 1800_000).toISOString(),
    },
    {
      id: 'task-demo-2',
      org_id: demoOrg.id,
      title: 'Обновить SSL-сертификат портала',
      description: 'Сертификат истекает через 12 дней — запланировать окно обслуживания.',
      type: 'maintenance',
      priority: 'medium',
      status: 'todo',
      assignee_id: null,
      creator_id: 'demo',
      due_date: new Date(now + 5 * 86400_000).toISOString(),
      tags: ['ssl'],
      related_incident_id: null,
      related_check_id: demoChecks[1]?.id ?? null,
      position: 1,
      created_at: new Date(now - 86400_000).toISOString(),
      updated_at: new Date(now - 86400_000).toISOString(),
    },
    {
      id: 'task-demo-3',
      org_id: demoOrg.id,
      title: 'Сверить инвентарь ПО на demo-app-01',
      description: 'Проверить high CVE по openssl после скана агента.',
      type: 'ops',
      priority: 'low',
      status: 'done',
      assignee_id: 'demo',
      creator_id: 'demo',
      due_date: null,
      tags: ['software'],
      related_incident_id: null,
      related_check_id: null,
      position: 0,
      created_at: new Date(now - 4 * 86400_000).toISOString(),
      updated_at: new Date(now - 2 * 86400_000).toISOString(),
      resolved_at: new Date(now - 2 * 86400_000).toISOString(),
    },
  ]
}

function allTasks(): Task[] {
  return loadList(STORAGE_KEYS.tasks, seedDemoTasks())
}

function saveTasks(tasks: Task[]): void {
  saveList(STORAGE_KEYS.tasks, tasks)
}

export function getTasks(
  orgId: string,
  params?: { status?: string; search?: string; page?: number },
): TaskListResponse {
  let items = filterOrg(allTasks(), orgId)
  if (params?.status) items = items.filter((t) => t.status === params.status)
  if (params?.search) {
    const q = params.search.toLowerCase()
    items = items.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.description ?? '').toLowerCase().includes(q),
    )
  }
  items = [...items].sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
  return { items, total: items.length, page: params?.page ?? 1 }
}

export function getTask(orgId: string, taskId: string): TaskDetail {
  const task = filterOrg(allTasks(), orgId).find((t) => t.id === taskId)
  if (!task) throw new Error('Task not found')
  const comments: TaskComment[] = [
    {
      id: 'tc-1',
      task_id: taskId,
      author_id: 'demo',
      author_email: 'demo@monitra.local',
      author_name: 'Демо',
      content: 'Задача создана в демо-кабинете для обзора workflow.',
      is_system: true,
      created_at: task.created_at,
    },
  ]
  return { ...task, comments, history: [], attachments: [] }
}

export function createTask(
  orgId: string,
  body: Partial<Task> & { title: string },
): Task {
  const tasks = allTasks()
  const task: Task = {
    id: crypto.randomUUID(),
    org_id: orgId,
    title: body.title,
    description: body.description ?? null,
    type: body.type ?? 'ops',
    priority: body.priority ?? 'medium',
    status: body.status ?? 'todo',
    assignee_id: body.assignee_id ?? null,
    creator_id: 'demo',
    due_date: body.due_date ?? null,
    tags: body.tags ?? [],
    related_incident_id: body.related_incident_id ?? null,
    related_check_id: body.related_check_id ?? null,
    position: body.position ?? tasks.length,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  saveTasks([...tasks, task])
  return task
}

export function updateTask(orgId: string, taskId: string, body: Partial<Task>): Task {
  const tasks = allTasks()
  const idx = tasks.findIndex((t) => t.id === taskId && t.org_id === orgId)
  if (idx < 0) throw new Error('Task not found')
  const next = {
    ...tasks[idx],
    ...body,
    id: taskId,
    org_id: orgId,
    updated_at: new Date().toISOString(),
  }
  if (body.status === 'done' && !next.resolved_at) {
    next.resolved_at = new Date().toISOString()
  }
  const copy = [...tasks]
  copy[idx] = next
  saveTasks(copy)
  return next
}

export function deleteTask(orgId: string, taskId: string): void {
  saveTasks(allTasks().filter((t) => !(t.id === taskId && t.org_id === orgId)))
}

export function addTaskComment(orgId: string, taskId: string, content: string): TaskComment {
  void orgId
  void taskId
  return {
    id: crypto.randomUUID(),
    task_id: taskId,
    author_id: 'demo',
    author_email: 'demo@monitra.local',
    author_name: 'Демо',
    content,
    is_system: false,
    created_at: new Date().toISOString(),
  }
}

export function getTaskStats(_orgId: string): TaskStats {
  const items = getTasks(_orgId).items
  const by_priority: Record<string, number> = {}
  for (const t of items) {
    by_priority[t.priority] = (by_priority[t.priority] ?? 0) + 1
  }
  return {
    by_priority,
    avg_reaction_ms: 15 * 60_000,
    avg_resolution_ms: 4 * 3600_000,
    total: items.length,
  }
}

export function getDemoMembers(_orgId: string): OrgMemberRow[] {
  return [
    {
      id: 'mem-demo-1',
      user_id: 'demo',
      email: 'demo@monitra.local',
      display_name: 'Демо владелец',
      role: 'owner',
      permissions: DEMO_FULL_PERMS,
      created_at: new Date(Date.now() - 30 * 86400_000).toISOString(),
    },
    {
      id: 'mem-demo-2',
      user_id: 'demo-ops',
      email: 'ops@monitra.local',
      display_name: 'Инженер эксплуатации',
      role: 'admin',
      permissions: DEMO_FULL_PERMS,
      created_at: new Date(Date.now() - 14 * 86400_000).toISOString(),
    },
    {
      id: 'mem-demo-3',
      user_id: 'demo-viewer',
      email: 'viewer@monitra.local',
      display_name: 'Наблюдатель',
      role: 'viewer',
      permissions: Object.fromEntries(
        Object.keys(DEMO_FULL_PERMS).map((k) => [k, { read: true, write: false }]),
      ),
      created_at: new Date(Date.now() - 7 * 86400_000).toISOString(),
    },
  ]
}

export function getDemoAudit(_orgId: string): AuditEventRow[] {
  const now = Date.now()
  return [
    {
      id: 'aud-1',
      org_id: demoOrg.id,
      user_id: 'demo',
      user_email: 'demo@monitra.local',
      action: 'check.update',
      resource_type: 'check',
      resource_id: demoChecks[0]?.id ?? null,
      details: { name: demoChecks[0]?.name },
      ip_address: '10.0.0.12',
      created_at: new Date(now - 3600_000).toISOString(),
    },
    {
      id: 'aud-2',
      org_id: demoOrg.id,
      user_id: 'demo-ops',
      user_email: 'ops@monitra.local',
      action: 'incident.acknowledge',
      resource_type: 'incident',
      resource_id: demoIncidents[0]?.id ?? null,
      details: {},
      ip_address: '10.0.0.21',
      created_at: new Date(now - 7200_000).toISOString(),
    },
    {
      id: 'aud-3',
      org_id: demoOrg.id,
      user_id: 'demo',
      user_email: 'demo@monitra.local',
      action: 'member.invite',
      resource_type: 'invite',
      resource_id: 'inv-demo',
      details: { email: 'viewer@monitra.local', role: 'viewer' },
      ip_address: '10.0.0.12',
      created_at: new Date(now - 86400_000).toISOString(),
    },
  ]
}

export function getDemoLogHosts(_orgId: string): LogHost[] {
  return [
    {
      host: 'demo-app-01',
      log_count: 128,
      last_log_at: new Date().toISOString(),
    },
    {
      host: 'demo-db-01',
      log_count: 64,
      last_log_at: new Date(Date.now() - 300_000).toISOString(),
    },
  ]
}

export function searchDemoLogs(
  _orgId: string,
  params?: { q?: string; service?: string; level?: string; host?: string; limit?: number },
): LogEntry[] {
  const host = params?.host || 'demo-app-01'
  const now = Date.now()
  const rows: LogEntry[] = [
    {
      timestamp: new Date(now - 60_000).toISOString(),
      host,
      service: 'nginx',
      level: 'info',
      message: 'GET /health 200 12ms',
    },
    {
      timestamp: new Date(now - 120_000).toISOString(),
      host,
      service: 'app',
      level: 'warning',
      message: 'Slow query detected on /api/v1/checks (1.8s)',
    },
    {
      timestamp: new Date(now - 180_000).toISOString(),
      host,
      service: 'systemd',
      level: 'info',
      message: 'Started monitro-agent.service',
    },
    {
      timestamp: new Date(now - 240_000).toISOString(),
      host,
      service: 'kernel',
      level: 'error',
      message: 'EXT4-fs warning: delayed allocation failed',
    },
  ]
  let out = rows
  if (params?.level) out = out.filter((r) => r.level === params.level)
  if (params?.service) out = out.filter((r) => r.service === params.service)
  if (params?.q) {
    const q = params.q.toLowerCase()
    out = out.filter((r) => r.message.toLowerCase().includes(q))
  }
  return out.slice(0, params?.limit ?? 200)
}
