import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { AuthShell } from '../components/auth/AuthShell'
import { ru } from '../lib/i18n'

const fieldClass =
  'w-full border border-[var(--lp-line)] bg-[var(--lp-bg-deep)] px-3 py-2.5 text-sm text-[var(--lp-ink)] placeholder:text-[var(--lp-muted-soft)] focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/20'
const labelClass = 'mb-1.5 block text-sm font-semibold text-[var(--lp-muted)]'

export function Login() {
  const { ready, authenticated, demoMode, loginWithPassword, enterDemo, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const inviteToken = params.get('invite')?.trim() ?? ''
  const [email, setEmail] = useState(params.get('email')?.trim() ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const registered = params.get('registered') === '1'

  useEffect(() => {
    if (ready && authenticated) {
      navigate(inviteToken ? `/invite/${inviteToken}` : '/dashboard', { replace: true })
    }
  }, [ready, authenticated, navigate, inviteToken])

  const inviteRedirect =
    inviteToken && typeof window !== 'undefined'
      ? `${window.location.origin}/invite/${inviteToken}`
      : undefined

  return (
    <AuthShell title={ru.auth.loginTitle} subtitle={ru.auth.loginSubtitle}>
      <div className="border border-[var(--lp-line)] bg-[var(--lp-surface)] p-6 shadow-2xl sm:p-8">
        {registered && (
          <div className="mb-6 border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            {ru.auth.registeredOk}
          </div>
        )}
        {error && (
          <div className="mb-6 border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            setLoading(true)
            void loginWithPassword(email, password, inviteRedirect)
              .catch((err) => {
                setError(err instanceof Error ? err.message : ru.auth.loginFailed)
              })
              .finally(() => setLoading(false))
          }}
        >
          <div>
            <label className={labelClass} htmlFor="email">
              {ru.auth.email}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className={fieldClass}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="password">
              {ru.auth.password}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              className={fieldClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="mt-1.5 text-xs text-[var(--lp-muted)]">{ru.auth.loginPasswordHint}</p>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center bg-cyan-400 px-4 py-3 text-sm font-bold text-[var(--lp-accent-fg)] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {loading ? ru.common.loading : ru.auth.loginSubmit}
          </button>
        </form>
        <button
          type="button"
          className="mt-3 inline-flex w-full items-center justify-center border border-cyan-400/40 px-4 py-3 text-sm font-semibold text-[var(--lp-ink)] transition hover:border-cyan-300/70"
          onClick={() => login(email || undefined, inviteRedirect)}
        >
          {ru.auth.loginPkce}
        </button>
        <p className="mt-2 text-center text-xs text-[var(--lp-muted)]">{ru.auth.loginPkceHint}</p>
        <p className="mt-6 text-center text-sm text-[var(--lp-muted)]">
          {ru.auth.noAccount}{' '}
          <Link
            to={
              inviteToken
                ? `/register?${new URLSearchParams({
                    ...(email.trim() ? { email: email.trim() } : {}),
                    invite: inviteToken,
                  }).toString()}`
                : '/register'
            }
            className="font-semibold text-[var(--lp-accent)] hover:underline"
          >
            {ru.auth.registerLink}
          </Link>
        </p>
        <div className="relative my-8">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--lp-line)]" />
          </div>
          <div className="relative flex justify-center text-xs uppercase tracking-wide text-[var(--lp-muted)]">
            <span className="bg-[var(--lp-surface)] px-2">{ru.auth.or}</span>
          </div>
        </div>
        <button
          type="button"
          className="inline-flex w-full items-center justify-center border border-[var(--lp-line-strong)] px-4 py-3 text-sm font-semibold text-[var(--lp-ink)] transition hover:border-cyan-300/50"
          onClick={() => {
            enterDemo()
            navigate('/dashboard')
          }}
        >
          {ru.auth.demoCabinet}
        </button>
        {demoMode && (
          <p className="mt-3 text-center text-xs text-amber-600 dark:text-amber-300/90">{ru.auth.demoHint}</p>
        )}
      </div>
    </AuthShell>
  )
}
