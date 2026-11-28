import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type AdminUserDetail, type OrgMemberRole } from '../../lib/api'
import { formatDateTime, ru } from '../../lib/i18n'

const ORG_ROLES: OrgMemberRole[] = ['owner', 'admin', 'member', 'viewer']

export function AdminUserDetail() {
  const { id } = useParams<{ id: string }>()
  const [user, setUser] = useState<AdminUserDetail | null>(null)
  const [platformAdmin, setPlatformAdmin] = useState(false)
  const [orgRoles, setOrgRoles] = useState<Record<string, OrgMemberRole>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    const u = await api.adminUser(id)
    setUser(u)
    setPlatformAdmin(u.is_platform_admin)
    setOrgRoles(
      Object.fromEntries(
        u.orgs.map((o) => [o.id, (o.role as OrgMemberRole) || 'member']),
      ),
    )
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!id || !user) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const updated = await api.adminUpdateUser(id, {
        is_platform_admin: platformAdmin,
        memberships: user.orgs.map((o) => ({
          org_id: o.id,
          role: orgRoles[o.id] ?? 'member',
        })),
      })
      setUser(updated)
      setPlatformAdmin(updated.is_platform_admin)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  if (!user) return <p className="text-muted">{ru.common.loading}</p>

  return (
    <div className="space-y-6">
      <Link to="/admin/users" className="text-sm font-semibold text-accent-600 hover:underline">
        ← {ru.admin.backUsers}
      </Link>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="card p-6">
          <h2 className="text-xl font-extrabold text-ink">{user.email}</h2>
          <p className="mt-1 text-sm text-muted">
            {user.display_name ?? '—'} · {ru.admin.table.plan}: {user.plan ?? '—'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {ru.admin.table.created}: {formatDateTime(user.created_at)}
          </p>
          {user.past_due && (
            <p className="mt-2 rounded-lg bg-down/10 px-3 py-2 text-sm font-semibold text-down">
              {ru.admin.pastDue}
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            {ru.admin.subscriptionStatus}: {user.subscription_status ?? '—'}
          </p>

          <label className="mt-6 flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-[var(--cabinet-hover)] px-4 py-3">
            <input
              type="checkbox"
              checked={platformAdmin}
              onChange={(e) => setPlatformAdmin(e.target.checked)}
              className="h-4 w-4 rounded text-accent-600"
            />
            <span className="text-sm font-semibold text-ink">{ru.admin.platformAdmin}</span>
          </label>
          <p className="mt-1 text-xs text-muted">{ru.admin.platformAdminHint}</p>
        </div>

        <section className="card p-6">
          <h3 className="font-bold text-ink">{ru.admin.userOrgs}</h3>
          <p className="mt-1 text-xs text-muted">{ru.admin.orgRoleHint}</p>
          <ul className="mt-4 space-y-3">
            {user.orgs.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[var(--cabinet-hover)]/50 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{o.name}</p>
                  <p className="text-xs text-muted">{o.slug}</p>
                </div>
                <select
                  value={orgRoles[o.id] ?? 'member'}
                  onChange={(e) =>
                    setOrgRoles((prev) => ({
                      ...prev,
                      [o.id]: e.target.value as OrgMemberRole,
                    }))
                  }
                  className="input-field max-w-[200px] text-sm"
                >
                  {ORG_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ru.admin.orgRoles[r]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
            {user.orgs.length === 0 && (
              <li className="text-sm text-muted">{ru.admin.noOrgs}</li>
            )}
          </ul>
        </section>

        <section>
          <h3 className="font-bold text-ink">{ru.admin.userChecks}</h3>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {user.checks.slice(0, 20).map((c) => (
              <li key={c.id}>
                {c.name} — {c.status}
              </li>
            ))}
            {user.checks.length === 0 && <li>{ru.common.dash}</li>}
          </ul>
        </section>

        {error && (
          <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">{error}</p>
        )}
        {saved && (
          <p className="rounded-xl bg-up/10 px-4 py-3 text-sm font-medium text-up">
            {ru.admin.saved}
          </p>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? ru.common.saving : ru.common.save}
          </button>
        </div>
      </form>
    </div>
  )
}
