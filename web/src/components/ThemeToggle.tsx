import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/useTheme'
import { ru } from '../lib/i18n'

type Variant = 'cabinet' | 'landing'

export function ThemeToggle({
  className = '',
  compact = false,
  variant = 'cabinet',
}: {
  className?: string
  compact?: boolean
  variant?: Variant
}) {
  const { theme, toggleTheme } = useTheme()
  const label = theme === 'dark' ? ru.topBar.themeLight : ru.topBar.themeDark
  const defaultClass =
    variant === 'landing'
      ? 'rounded-lg border border-[var(--lp-line)] p-2 text-[var(--lp-muted)] transition hover:border-[var(--lp-accent)]/40 hover:text-[var(--lp-ink)]'
      : 'rounded-lg p-2 text-muted transition hover:bg-[var(--cabinet-hover)] hover:text-ink'
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={className || defaultClass}
      title={label}
      aria-label={label}
    >
      {theme === 'dark' ? (
        <Sun className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
      ) : (
        <Moon className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
      )}
    </button>
  )
}
