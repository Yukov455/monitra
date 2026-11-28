import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthShell } from '../components/auth/AuthShell'
import { api } from '../lib/api'
import { trackSignup } from '../lib/analytics'
import { ru } from '../lib/i18n'

const fieldClass =
  'w-full border border-[var(--lp-line)] bg-[var(--lp-bg-deep)] px-3 py-2.5 text-sm text-[var(--lp-ink)] placeholder:text-[var(--lp-muted-soft)] focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/20'
const labelClass = 'mb-1.5 block text-sm font-semibold text-[var(--lp-muted)]'

export function Register() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inviteToken = params.get('invite')?.trim() ?? ''
  const inviteEmail = params.get('email')?.trim() ?? ''
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: inviteEmail,
    password: '',
    password2: '',
  })

  useEffect(() => {
    if (inviteEmail) {
      setForm((f) => ({ ...f, email: inviteEmail }))
    }
  }, [inviteEmail])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.password !== form.password2) {
      setError(ru.auth.passwordMismatch)
      return
    }
    if (form.password.length < 8) {
      setError(ru.auth.passwordShort)
      return
    }
    setLoading(true)
    try {
      await api.register({
        email: form.email.trim(),
        password: form.password,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
      })
      trackSignup('email')
      const loginParams = new URLSearchParams({ registered: '1' })
      if (form.email.trim()) loginParams.set('email', form.email.trim())
      if (inviteToken) loginParams.set('invite', inviteToken)
      navigate(`/login?${loginParams.toString()}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : ru.auth.registerFailed)
    } finally {
      setLoading(false)
    }
  }

  const loginHref = inviteToken
    ? `/login?${new URLSearchParams({
        ...(inviteEmail ? { email: inviteEmail } : {}),
        invite: inviteToken,
      }).toString()}`
    : '/login'

  return (
    <AuthShell title={ru.auth.registerTitle} subtitle={ru.auth.registerSubtitle}>
      <div className="border border-[var(--lp-line)] bg-[var(--lp-surface)] p-6 shadow-2xl sm:p-8">
        {inviteToken && (
          <p className="mb-4 border border-cyan-400/20 bg-cyan-400/5 px-4 py-3 text-sm text-[var(--lp-muted)]">
            {ru.team.inviteRegisterHint}
          </p>
        )}
        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="first_name">
                {ru.auth.firstName}
              </label>
              <input
                id="first_name"
                required
                className={fieldClass}
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="last_name">
                {ru.auth.lastName}
              </label>
              <input
                id="last_name"
                required
                className={fieldClass}
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="email">
              {ru.auth.email}
            </label>
            <input
              id="email"
              type="email"
              required
              readOnly={!!inviteEmail}
              className={`${fieldClass} ${inviteEmail ? 'opacity-70' : ''}`}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="password">
              {ru.auth.password}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className={fieldClass}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="password2">
              {ru.auth.passwordRepeat}
            </label>
            <input
              id="password2"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className={fieldClass}
              value={form.password2}
              onChange={(e) => setForm({ ...form, password2: e.target.value })}
            />
          </div>
          {error && (
            <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center bg-cyan-400 px-4 py-3 text-sm font-bold text-[var(--lp-accent-fg)] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {loading ? ru.common.loading : ru.auth.registerSubmit}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-[var(--lp-muted)]">
          {ru.auth.haveAccount}{' '}
          <Link to={loginHref} className="font-semibold text-[var(--lp-accent)] hover:underline">
            {ru.auth.loginLink}
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
