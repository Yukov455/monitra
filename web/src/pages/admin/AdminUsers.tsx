import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type AdminUser } from '../../lib/api'
import { ru } from '../../lib/i18n'

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .adminUsers()
      .then(setUsers)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-muted">{ru.common.loading}</p>

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold text-ink">{ru.admin.nav.users}</h2>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--cabinet-hover)] text-left text-xs font-bold uppercase text-muted">
            <tr>
              <th className="px-4 py-3">{ru.admin.table.email}</th>
              <th className="px-4 py-3">{ru.admin.table.platformAdmin}</th>
              <th className="px-4 py-3">{ru.admin.table.plan}</th>
              <th className="px-4 py-3">{ru.admin.table.created}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="px-4 py-3 font-medium text-ink">{u.email}</td>
                <td className="px-4 py-3">
                  {u.is_platform_admin ? (
                    <span className="rounded-md bg-accent-500/10 px-2 py-0.5 text-xs font-bold text-accent-700">
                      {ru.admin.table.platformAdmin}
                    </span>
                  ) : (
                    <span className="text-muted">{ru.common.dash}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted">{u.plan ?? '—'}</td>
                <td className="px-4 py-3 text-muted">
                  {new Date(u.created_at).toLocaleDateString('ru-RU')}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/admin/users/${u.id}`}
                    className="font-semibold text-accent-600 hover:underline"
                  >
                    {ru.admin.table.details}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
