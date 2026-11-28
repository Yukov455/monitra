import { Link, Outlet } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'

const links = [
  { to: '/settings/access/users', label: 'Пользователи' },
  { to: '/settings/access/roles', label: 'Роли' },
  { to: '/settings/access/groups', label: 'Группы' },
  { to: '/settings/access/api-keys', label: 'API ключи' },
  { to: '/settings/access/audit', label: 'Аудит' },
  { to: '/settings/access/2fa', label: '2FA' },
  { to: '/settings/access/sso', label: 'SSO' },
]

export function AccessLayout() {
  return (
    <div className="space-y-6">
      <PageHeader title="Доступ" description="RBAC, группы, API ключи, 2FA и SSO" />
      <nav className="flex flex-wrap gap-2">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="rounded-xl border border-line px-3 py-1.5 text-sm font-semibold hover:border-emerald-300"
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
