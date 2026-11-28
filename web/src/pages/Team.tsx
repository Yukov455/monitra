import { useCallback, useEffect, useState } from 'react'
import { Copy, Mail, Trash2, UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../context/PermissionsContext'
import { api, type OrgInviteRow, type OrgMemberRole, type OrgMemberRow, type OrgPermissions, type UserPlan } from '../lib/api'
import { PERMISSION_KEYS, permissionLabels, roleLabels } from '../lib/permissionsUi'
import { PageHeader } from '../components/PageHeader'
import { ru } from '../lib/i18n'

const ROLES: OrgMemberRole[] = ['owner', 'admin', 'member', 'viewer']

export function Team() {
  const { org } = useAuth()
  const { can } = usePermissions()
  const [members, setMembers] = useState<OrgMemberRow[]>([])
  const [invites, setInvites] = useState<OrgInviteRow[]>([])
  const [plan, setPlan] = useState<UserPlan | null>(null)
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<OrgMemberRole>('member')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<OrgMemberRow | null>(null)
  const [editRole, setEditRole] = useState<OrgMemberRole>('member')
  const [editPerms, setEditPerms] = useState<OrgPermissions>({})
  const [toast, setToast] = useState<string | null>(null)

  const canWrite = can('team', 'write')

  const load = useCallback(async () => {
    if (!org) return
    setLoading(true)
    try {
      const [m, i, p] = await Promise.all([
        api.members(org.id),
        api.invites(org.id),
        api.plan(org.id),
      ])
      setMembers(m)
      setInvites(i)
      setPlan(p)
    } finally {
      setLoading(false)
    }
  }, [org])

  useEffect(() => {
    void load()
  }, [load])

  function showToast(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(null), 3000)
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!org || !canWrite) return
    try {
      const inv = await api.createInvite(org.id, { email: email.trim(), role: inviteRole })
      setInvites((prev) => [inv, ...prev])
      setEmail('')
      if (inv.in_app_notified) {
        showToast(ru.team.inviteSentInApp)
      } else if (inv.email_sent) {
        showToast(ru.team.inviteSent)
      } else if (inv.email_sent === false) {
        showToast(ru.team.inviteEmailFailed)
      } else {
        showToast(ru.team.inviteNoDelivery)
      }
      await load()
    } catch (err) {
      showToast(err instanceof Error ? err.message : ru.team.error)
    }
  }

  async function saveMember() {
    if (!org || !editing || !canWrite) return
    try {
      await api.updateMember(org.id, editing.user_id, { role: editRole, permissions: editPerms })
      setEditing(null)
      showToast(ru.team.saved)
      await load()
    } catch (err) {
      showToast(err instanceof Error ? err.message : ru.team.error)
    }
  }

  if (loading) return <p className="text-muted">{ru.common.loading}</p>

  return (
    <div className="space-y-6">
      <PageHeader title={ru.team.title} description={ru.team.subtitle} />

      {plan && (
        <p className="text-sm text-muted">
          {ru.team.seatsUsed(plan.members_used ?? members.length, plan.members_limit ?? 5)}
        </p>
      )}

      {canWrite && (
        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <UserPlus className="h-4 w-4" />
            {ru.team.inviteTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">{ru.team.inviteHint}</p>
          <form onSubmit={sendInvite} className="mt-4 flex flex-wrap gap-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
              className="input-field min-w-[220px] flex-1"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as OrgMemberRole)}
              className="input-field"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary">
              <Mail className="h-4 w-4" />
              {ru.team.sendInvite}
            </button>
          </form>
        </section>
      )}

      {invites.length > 0 && (
        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-sm font-bold text-ink">
            {ru.team.pendingInvites}
          </h2>
          <ul className="divide-y divide-[var(--cabinet-line)]">
            {invites.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{inv.email}</p>
                  <p className="text-xs text-muted">
                    {roleLabels[inv.role]} · {ru.team.expires}{' '}
                    {new Date(inv.expires_at).toLocaleDateString('ru-RU')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => {
                      void navigator.clipboard.writeText(inv.invite_url)
                      showToast(ru.team.linkCopied)
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {ru.team.copyLink}
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      className="btn-ghost text-down"
                      onClick={async () => {
                        if (!org) return
                        await api.revokeInvite(org.id, inv.id)
                        await load()
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 text-sm font-bold text-ink">
          {ru.team.membersTitle}
        </h2>
        <table className="w-full text-sm">
          <thead className="bg-[var(--cabinet-hover)] text-left text-xs font-bold uppercase text-muted">
            <tr>
              <th className="px-4 py-3">{ru.admin.table.email}</th>
              <th className="px-4 py-3">{ru.team.roleCol}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{m.email}</p>
                  {m.display_name && <p className="text-xs text-muted">{m.display_name}</p>}
                </td>
                <td className="px-4 py-3">{roleLabels[m.role]}</td>
                <td className="px-4 py-3 text-right">
                  {canWrite && (
                    <button
                      type="button"
                      className="font-semibold text-accent-600 hover:underline"
                      onClick={() => {
                        setEditing(m)
                        setEditRole(m.role)
                        setEditPerms({ ...m.permissions })
                      }}
                    >
                      {ru.team.editAccess}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {editing && canWrite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-panel p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-ink">{ru.team.editAccess}</h3>
            <p className="mt-1 text-sm text-muted">{editing.email}</p>
            <label className="mt-4 block text-sm font-medium text-ink">{ru.team.roleCol}</label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as OrgMemberRole)}
              className="input-field mt-1 w-full"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
            <div className="mt-6 space-y-3">
              {PERMISSION_KEYS.map((key) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-line px-3 py-2"
                >
                  <span className="text-sm font-medium text-ink">{permissionLabels[key]}</span>
                  <div className="flex gap-4 text-xs">
                    <label className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={!!editPerms[key]?.read}
                        onChange={(e) =>
                          setEditPerms((p) => ({
                            ...p,
                            [key]: { ...p[key], read: e.target.checked, write: p[key]?.write ?? false },
                          }))
                        }
                      />
                      {ru.team.permRead}
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={!!editPerms[key]?.write}
                        onChange={(e) =>
                          setEditPerms((p) => ({
                            ...p,
                            [key]: {
                              read: e.target.checked ? true : !!p[key]?.read,
                              write: e.target.checked,
                            },
                          }))
                        }
                      />
                      {ru.team.permWrite}
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                {ru.common.cancel}
              </button>
              <button type="button" className="btn-primary" onClick={() => void saveMember()}>
                {ru.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <p className="fixed bottom-6 right-6 z-50 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-[var(--cabinet-bg)] shadow-lg">
          {toast}
        </p>
      )}
    </div>
  )
}
