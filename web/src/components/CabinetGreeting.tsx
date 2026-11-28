import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { firstName } from '../lib/userName'

interface CabinetGreetingProps {
  eyebrow: string
  title: (name: string) => string
  lead: string
  hint?: string
  actions?: ReactNode
}

export function CabinetGreeting({ eyebrow, title, lead, hint, actions }: CabinetGreetingProps) {
  const { user } = useAuth()
  const name = firstName(user)

  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--cabinet-accent)]">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl font-normal tracking-tight text-[var(--cabinet-ink)] sm:text-4xl">
          {title(name)}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--cabinet-muted)]">{lead}</p>
        {hint && (
          <p
            className="mt-3 rounded-lg border border-[var(--cabinet-line)] bg-[var(--cabinet-panel)] px-3 py-2 text-xs leading-relaxed text-[var(--cabinet-muted)]"
            title={hint}
          >
            {hint}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
