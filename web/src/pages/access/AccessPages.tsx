import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { api, type CustomRole, type OrgMemberRow } from '../../lib/api'
import { PermissionMatrix } from '../../components/access/PermissionMatrix'
import { QRCode2FA } from '../../components/access/QRCode2FA'

export function AccessUsers() {
  const { org } = useAuth()
  const [members, setMembers] = useState<OrgMemberRow[]>([])

  useEffect(() => {
    if (!org) return
    api.accessUsers(org.id).then(setMembers)
  }, [org])

  return (
    <div className="overflow-hidden rounded-2xl border bg-panel">
      <table className="w-full text-sm">
        <thead className="bg-[var(--cabinet-hover)]">
          <tr>
            <th className="table-th pl-4">Email</th>
            <th className="table-th">Роль</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id} className="border-t">
              <td className="table-td pl-4">{m.email}</td>
              <td className="table-td">{m.role}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="p-4 text-xs text-muted">
        Полное управление: <Link to="/team" className="text-emerald-600">Команда</Link>
      </p>
    </div>
  )
}

export function AccessRoles() {
  const { org } = useAuth()
  const [roles, setRoles] = useState<CustomRole[]>([])
  const [name, setName] = useState('')
  const [permissions, setPermissions] = useState<Record<string, { read: boolean; write: boolean }>>({})

  const load = useCallback(() => {
    if (!org) return
    api.accessRoles(org.id).then(setRoles)
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  async function createRole(e: React.FormEvent) {
    e.preventDefault()
    if (!org || !name.trim()) return
    await api.createAccessRole(org.id, { name: name.trim(), permissions })
    setName('')
    load()
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-panel p-4">
        <h3 className="mb-2 font-semibold">Кастомные роли</h3>
        <ul className="space-y-1 text-sm">
          {roles.map((r) => (
            <li key={r.id}>
              {r.name} {r.inherits_from ? `(← ${r.inherits_from})` : ''}
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={createRole} className="space-y-3 rounded-2xl border bg-panel p-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Имя роли"
          className="w-full rounded-xl border px-3 py-2 text-sm"
        />
        <PermissionMatrix value={permissions} onChange={setPermissions} />
        <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
          Создать роль
        </button>
      </form>
    </div>
  )
}

export function AccessGroups() {
  const { org } = useAuth()
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([])
  const [name, setName] = useState('')

  useEffect(() => {
    if (!org) return
    api.accessGroups(org.id).then(setGroups)
  }, [org])

  return (
    <div className="space-y-4 rounded-2xl border bg-panel p-4">
      <ul className="text-sm">
        {groups.map((g) => (
          <li key={g.id}>{g.name}</li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!org) return
          await api.createAccessGroup(org.id, { name })
          setName('')
          setGroups(await api.accessGroups(org.id))
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-xl border px-3 py-2 text-sm" />
        <button type="submit" className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white">
          Группа
        </button>
      </form>
    </div>
  )
}

export function AccessApiKeys() {
  return (
    <p className="text-sm">
      <Link to="/account/api-keys" className="text-emerald-600 hover:underline">
        Управление API ключами
      </Link>{' '}
      · scoped keys через POST /orgs/:id/access/api-keys
    </p>
  )
}

export function AccessAudit() {
  const { org } = useAuth()
  const [events, setEvents] = useState<{ action: string; user_email: string | null; created_at: string }[]>([])

  useEffect(() => {
    if (!org) return
    api.accessAudit(org.id).then(setEvents)
  }, [org])

  return (
    <div className="max-h-96 overflow-y-auto rounded-2xl border bg-panel p-4">
      <ul className="space-y-2 text-sm">
        {events.map((e, i) => (
          <li key={i} className="border-b border-line pb-2">
            <span className="font-semibold">{e.action}</span> — {e.user_email} —{' '}
            {new Date(e.created_at).toLocaleString()}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Access2FA() {
  const { org } = useAuth()
  const [setup, setSetup] = useState<{ qr_code_url: string; backup_codes: string[] } | null>(null)
  const [passkeyUrl, setPasskeyUrl] = useState<string | null>(null)

  useEffect(() => {
    void api.passkeysStatus().then((s) => setPasskeyUrl(s.account_url)).catch(() => null)
  }, [])

  if (!org) return null

  if (!setup) {
    return (
      <div className="space-y-4">
        {passkeyUrl && (
          <a href={passkeyUrl} className="block text-sm font-semibold text-cyan-700 hover:underline">
            Passkeys / WebAuthn (Keycloak)
          </a>
        )}
        <button
          type="button"
          onClick={() => api.enable2FA(org.id).then(setSetup)}
          className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white"
        >
          Включить 2FA
        </button>
      </div>
    )
  }

  return (
    <QRCode2FA
      qrUrl={setup.qr_code_url}
      backupCodes={setup.backup_codes}
      onVerify={async (code) => {
        await api.verify2FA(org.id, code)
      }}
    />
  )
}

export function AccessSSO() {
  return (
    <p className="rounded-2xl border bg-amber-50 p-4 text-sm text-amber-900">
      Настройка SAML/OIDC IdP доступна platform admin через API POST /orgs/:id/access/sso/saml
    </p>
  )
}
