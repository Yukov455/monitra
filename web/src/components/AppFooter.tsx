export function AppFooter({ className = '' }: { className?: string }) {
  return (
    <footer
      className={`border-t border-[var(--cabinet-line)] py-4 text-center text-xs text-[var(--cabinet-muted)] ${className}`}
    >
      <p>
        Monitra Community Edition · MIT ·{' '}
        <a
          href="https://github.com/Yukov455/monitra"
          target="_blank"
          rel="noreferrer"
          className="transition hover:text-[var(--cabinet-accent)]"
        >
          GitHub
        </a>
      </p>
    </footer>
  )
}
