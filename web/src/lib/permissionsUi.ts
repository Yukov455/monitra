import type { OrgMemberRole } from './api'
import { ru } from './i18n'

export const PERMISSION_KEYS = [
  'monitors',
  'racks',
  'incidents',
  'alert_contacts',
  'status_pages',
  'maintenance',
  'api_keys',
  'team',
  'audit',
  'support',
  'billing',
] as const

export const permissionLabels: Record<string, string> = {
  monitors: ru.team.permMonitors,
  racks: ru.team.permRacks,
  incidents: ru.team.permIncidents,
  alert_contacts: ru.team.permAlerts,
  status_pages: ru.team.permStatus,
  maintenance: ru.team.permMaintenance,
  api_keys: ru.team.permApiKeys,
  team: ru.team.permTeam,
  audit: ru.team.permAudit,
  support: ru.team.permSupport,
  billing: ru.team.permBilling,
  tasks: 'Задачи',
}

export const roleLabels: Record<OrgMemberRole, string> = {
  owner: ru.admin.orgRoles.owner,
  admin: ru.admin.orgRoles.admin,
  member: ru.admin.orgRoles.member,
  viewer: ru.admin.orgRoles.viewer,
}

export const navPermission: Record<string, string> = {
  '/dashboard': 'monitors',
  '/racks': 'racks',
  '/incidents': 'incidents',
  '/alert-contacts': 'alert_contacts',
  '/status-pages': 'status_pages',
  '/maintenance': 'maintenance',
  '/account': 'billing',
  '/account/api-keys': 'api_keys',
  '/team': 'team',
  '/audit': 'audit',
  '/support': 'support',
  '/tasks': 'tasks',
  '/logs': 'monitors',
  '/settings/access/users': 'team',
}
