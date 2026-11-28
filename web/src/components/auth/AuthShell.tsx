import { Link } from 'react-router-dom'
import { Activity } from 'lucide-react'
import { ThemeToggle } from '../ThemeToggle'
import { ru } from '../../lib/i18n'

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="landing-root min-h-screen font-landing antialiased">
      <header className="relative z-20 border-b border-[var(--lp-line)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-cyan-400">
              <Activity className="h-4 w-4 text-[var(--lp-accent-fg)]" strokeWidth={2.5} />
            </div>
            <span className="truncate font-display text-lg font-bold tracking-tight text-[var(--lp-ink)]">
              {ru.brand.name}
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-3">
            <ThemeToggle variant="landing" compact />
            <Link
              to="/"
              className="text-sm font-medium text-[var(--lp-muted)] transition hover:text-[var(--lp-accent)]"
            >
              {ru.auth.backHome}
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'var(--lp-auth-grad)' }}
        />
        <div className="landing-orb absolute -right-16 top-10 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl" />
        <div
          className="landing-orb absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-cyan-600/10 blur-3xl"
          style={{ animationDelay: '2s' }}
        />
        <div className="landing-mark pointer-events-none absolute inset-x-0 top-8 select-none opacity-80" aria-hidden>
          <p
            className="landing-mark-text text-center font-display text-[22vw] font-extrabold leading-none tracking-[-0.04em] sm:text-[12vw]"
            style={{ color: 'var(--lp-mark)' }}
          >
            {ru.brand.name.toUpperCase()}
          </p>
        </div>

        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 py-10 sm:px-6 sm:py-14 lg:flex-row lg:items-start lg:gap-16 lg:py-20">
          <div className="max-w-md text-center lg:flex-1 lg:text-left">
            <p className="inline-flex items-center bg-cyan-400/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[var(--lp-accent)] ring-1 ring-cyan-400/25 sm:text-sm sm:tracking-[0.14em]">
              {ru.auth.badge}
            </p>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-[var(--lp-ink)] sm:mt-6 sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-base text-[var(--lp-muted)] sm:mt-4 sm:text-lg">{subtitle}</p>
            <ul className="mt-8 hidden space-y-3 text-sm text-[var(--lp-muted)] lg:block">
              {ru.auth.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-cyan-400" />
                  {b}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-8 w-full max-w-md lg:mt-0">{children}</div>
        </div>
      </section>
    </div>
  )
}
