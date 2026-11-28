import { ru } from '../lib/i18n'

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--cabinet-ink)]">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-[var(--cabinet-bg)]"
          fill="none"
          aria-hidden
        >
          <path
            d="M4 14c2-4 4-6 8-6s6 2 8 6M6 18h12"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="8" r="2" fill="currentColor" />
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <span className="block text-base font-bold tracking-tight text-[var(--cabinet-ink)]">
            {ru.brand.name}
          </span>
          <span className="block truncate text-[10px] font-medium text-[var(--cabinet-muted)]">
            {ru.brand.tagline}
          </span>
        </div>
      )}
    </div>
  )
}
