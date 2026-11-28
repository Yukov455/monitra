import { NavLink } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  Globe,
  LayoutDashboard,
  LogOut,
  Plug,
  Server,
  Settings,
  Shield,
  Smartphone,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLayout } from '../context/LayoutContext'
import { usePermissions } from '../context/PermissionsContext'
import { isPlatformAdmin } from '../lib/adminAccess'
import { navPermission } from '../lib/permissionsUi'
import { ru } from '../lib/i18n'
import { Logo } from './Logo'

type NavItem = {
  to: string
  icon: LucideIcon
  label: string
  disabled?: boolean
  soonLabel?: string
  preview?: boolean
}

const nav: NavItem[] = [
  { to: '/dashboard', icon: LayoutDashboard, label: ru.nav.dashboard },
  { to: '/racks', icon: Server, label: ru.nav.racks },
  { to: '/incidents', icon: AlertCircle, label: ru.nav.incidents },
  { to: '/tasks', icon: CheckSquare, label: 'Дела' },
  { to: '/logs', icon: FileSearch, label: 'Логи' },
  { to: '/alert-contacts', icon: Bell, label: ru.nav.alertContacts },
  {
    to: '/integrations',
    icon: Plug,
    label: ru.nav.integrations,
  },
  { to: '/status-pages', icon: Globe, label: ru.nav.statusPages },
  { to: '/agents/install/demo-install', icon: Smartphone, label: 'Агент' },
  { to: '/maintenance', icon: Wrench, label: ru.nav.maintenance },
  { to: '/team', icon: UserPlus, label: ru.nav.team },
  { to: '/audit', icon: Shield, label: ru.nav.audit },
  { to: '/support', icon: Bell, label: ru.nav.support },
  { to: '/account', icon: Settings, label: ru.nav.account },
]

export function Sidebar() {
  const { user, logout, demoMode } = useAuth()
  const { can, loading: permsLoading } = usePermissions()
  const { sidebarCollapsed, mobileOpen, setMobileOpen, toggleSidebar } = useLayout()

  const visibleNav = nav.filter((item) => {
    if (item.to === '/agents/install/demo-install' && !demoMode) return false
    if (item.disabled) return true
    if (permsLoading) return true
    const perm = navPermission[item.to]
    return !perm || can(perm, 'read')
  })

  const width = sidebarCollapsed ? 'w-[72px]' : 'w-64'
  const translate = mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-ink/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label={ru.aria.closeOverlay}
        />
      )}
      <aside
        className={`sidebar-glass fixed inset-y-0 left-0 z-50 flex ${width} flex-col text-[var(--color-sidebar-text)] transition-transform duration-200 lg:translate-x-0 ${translate}`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--color-sidebar-border)] px-4 pl-5">
          <Logo collapsed={sidebarCollapsed} />
          <button
            type="button"
            className="rounded-lg p-1.5 text-[var(--cabinet-muted)] hover:bg-[var(--cabinet-hover)] hover:text-[var(--cabinet-ink)] lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label={ru.aria.closeMenu}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3 pl-4">
          {isPlatformAdmin(user) && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                isActive ? 'nav-pill-active mb-1' : 'nav-pill-inactive mb-1'
              }
              onClick={() => setMobileOpen(false)}
            >
              <Shield className="h-5 w-5 shrink-0" />
              {!sidebarCollapsed && <span>{ru.nav.admin}</span>}
            </NavLink>
          )}
          {visibleNav.map(({ to, icon: Icon, label, disabled, soonLabel, preview }) =>
            disabled ? (
              <span
                key={to}
                title={
                  sidebarCollapsed
                    ? `${label} — ${soonLabel ?? ru.common.soon}`
                    : undefined
                }
                aria-disabled="true"
                className="nav-pill-disabled w-full"
              >
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
                {!sidebarCollapsed && (
                  <>
                    <span>{label}</span>
                    {soonLabel && <span className="soon-badge">{soonLabel}</span>}
                  </>
                )}
              </span>
            ) : (
              <NavLink
                key={to}
                to={to}
                title={sidebarCollapsed ? label : undefined}
                onClick={() => setMobileOpen(false)}
                data-demo-tour={
                  to === '/alert-contacts'
                    ? 'nav-alerts'
                    : to === '/tasks/reports'
                      ? 'nav-reports'
                      : undefined
                }
                className={({ isActive }) =>
                  isActive ? 'nav-pill-active' : 'nav-pill-inactive'
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
                {!sidebarCollapsed && (
                  <>
                    <span>{label}</span>
                    {preview && <span className="soon-badge">preview</span>}
                  </>
                )}
              </NavLink>
            ),
          )}
        </nav>

        <div className="border-t border-[var(--color-sidebar-border)] p-3 pl-4">
          {!sidebarCollapsed && (
            <p className="mb-3 px-2 text-[11px] leading-relaxed text-[var(--cabinet-muted)]">
              {ru.brand.slogan}
              <span className="mt-1 block text-[var(--cabinet-accent)]/80">{ru.brand.tagline}</span>
            </p>
          )}
          {!sidebarCollapsed && (
            <p className="mb-2 truncate px-2 text-xs text-[var(--cabinet-muted)]">{user?.email}</p>
          )}
          {demoMode && !sidebarCollapsed && (
            <p className="mb-2 rounded-lg bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300/90">
              {ru.common.demoActive}
            </p>
          )}
          <button
            type="button"
            onClick={() => logout()}
            className="nav-pill-inactive w-full"
            title={ru.common.signOut}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!sidebarCollapsed && <span>{ru.common.signOut}</span>}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSidebar}
          className="hidden border-t border-[var(--color-sidebar-border)] p-3 text-[var(--cabinet-muted)] hover:text-[var(--cabinet-accent)] lg:flex lg:items-center lg:justify-center"
          aria-label={sidebarCollapsed ? ru.aria.expandSidebar : ru.aria.collapseSidebar}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </aside>
    </>
  )
}

export function SidebarSpacer() {
  const { sidebarCollapsed } = useLayout()
  return (
    <div
      className={`hidden shrink-0 transition-all duration-200 lg:block ${
        sidebarCollapsed ? 'w-[72px]' : 'w-64'
      }`}
    />
  )
}
