import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, Building2, Users, ScrollText, LifeBuoy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '../../components/ThemeToggle'
import { ru } from '../../lib/i18n'

const links = [
  { to: '/admin', end: true, icon: LayoutDashboard, label: ru.admin.nav.dashboard },
  { to: '/admin/users', icon: Users, label: ru.admin.nav.users },
  { to: '/admin/orgs', icon: Building2, label: ru.admin.nav.orgs },
  { to: '/admin/audit', icon: ScrollText, label: ru.admin.nav.audit },
  { to: '/admin/support', icon: LifeBuoy, label: ru.admin.nav.support },
]

export function AdminLayout() {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-panel px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent-600">
              {ru.admin.badge}
            </p>
            <h1 className="text-xl font-extrabold text-ink">{ru.admin.title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/dashboard" className="btn-secondary text-sm">
              {ru.admin.backToApp}
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl gap-6 px-6 py-6">
        <nav className="hidden w-48 shrink-0 space-y-1 md:block">
          {links.map(({ to, end, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                  isActive
                    ? 'bg-accent-500/10 text-accent-700'
                    : 'text-muted hover:bg-[var(--cabinet-hover)]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
