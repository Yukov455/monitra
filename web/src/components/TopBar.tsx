import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Bell, ChevronDown, Menu } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLayout } from '../context/LayoutContext'
import { useRacks } from '../context/RacksContext'
import { api, type AppNotification, type Check } from '../lib/api'
import { SearchAutocomplete } from './SearchAutocomplete'
import { ThemeToggle } from './ThemeToggle'
import { demoChecks, demoIncidents } from '../lib/demo'
import { formatRelativeTime, ru } from '../lib/i18n'

type DropdownId = 'notifications' | 'user' | null

const demoNotifications = [
  ...demoIncidents
    .filter((i) => i.status === 'open')
    .slice(0, 3)
    .map((i) => ({
      id: `inc-${i.id}`,
      title: ru.topBar.incidentOpen(i.check_name ?? ru.incidents.table.monitor),
      body: i.message ?? '',
      time: i.started_at,
    })),
  ...demoChecks
    .filter((c) => c.status === 'down' || c.status === 'degraded')
    .slice(0, 2)
    .map((c) => ({
      id: `chk-${c.id}`,
      title: ru.topBar.checkDown(c.name),
      body: c.url ?? c.host ?? '',
      time: c.last_checked_at,
    })),
].slice(0, 5)

function useClickOutside(refs: RefObject<HTMLElement | null>[], onOutside: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node
      if (refs.some((ref) => ref.current?.contains(target))) return
      onOutside()
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [refs, onOutside, active])
}

export function TopBar() {
  const { user, org, demoMode, logout } = useAuth()
  const { racks } = useRacks()
  const { toggleMobileOpen } = useLayout()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [planName, setPlanName] = useState('')
  const [checks, setChecks] = useState<Check[]>([])
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>([])
  const [openDropdown, setOpenDropdown] = useState<DropdownId>(null)
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')

  const notificationsRef = useRef<HTMLDivElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setQuery(searchParams.get('q') ?? '')
  }, [searchParams])

  useEffect(() => {
    if (!org) return
    api.plan(org.id).then((p) => setPlanName(p.name))
  }, [org])

  useEffect(() => {
    if (!org) {
      setChecks([])
      return
    }
    let cancelled = false
    api.checks(org.id).then((data) => {
      if (!cancelled) setChecks(data)
    })
    return () => {
      cancelled = true
    }
  }, [org])

  useEffect(() => {
    if (demoMode) return
    let cancelled = false
    api.notifications(true).then((data) => {
      if (!cancelled) setAppNotifications(data.slice(0, 10))
    })
    return () => {
      cancelled = true
    }
  }, [demoMode, org])

  const notificationItems = demoMode
    ? demoNotifications
    : appNotifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body ?? '',
        time: n.created_at,
        link: n.link ?? '/support',
      }))

  useClickOutside(
    [notificationsRef, userMenuRef],
    () => setOpenDropdown(null),
    openDropdown !== null,
  )

  const applySearch = useCallback(
    (value: string) => {
      const trimmed = value.trim()
      if (location.pathname === '/dashboard') {
        if (trimmed) setSearchParams({ q: trimmed }, { replace: true })
        else setSearchParams({}, { replace: true })
        return
      }
      navigate(trimmed ? `/dashboard?q=${encodeURIComponent(trimmed)}` : '/dashboard')
    },
    [location.pathname, navigate, setSearchParams],
  )

  useEffect(() => {
    if (location.pathname !== '/dashboard') return
    const trimmed = query.trim()
    const urlQ = (searchParams.get('q') ?? '').trim()
    if (trimmed === urlQ) return
    const t = window.setTimeout(() => applySearch(query), 300)
    return () => window.clearTimeout(t)
  }, [query, location.pathname, searchParams, applySearch])

  function toggleDropdown(id: DropdownId) {
    setOpenDropdown((current) => (current === id ? null : id))
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--cabinet-line)] bg-[var(--topbar-bg)] px-3 backdrop-blur-md sm:gap-4 sm:px-4 lg:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          className="shrink-0 rounded-lg p-2 text-[var(--cabinet-muted)] transition hover:bg-[var(--cabinet-hover)] hover:text-[var(--cabinet-ink)] lg:hidden"
          onClick={toggleMobileOpen}
          aria-label={ru.aria.openMenu}
        >
          <Menu className="h-5 w-5" />
        </button>
        <SearchAutocomplete
          query={query}
          onQueryChange={setQuery}
          onApplySearch={applySearch}
          checks={checks}
          racks={racks}
          openDropdown={openDropdown}
        />
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        {demoMode && (
          <span
            data-testid="demo-mode-badge"
            className="inline-flex rounded-md bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-300"
          >
            {ru.common.demo}
          </span>
        )}
        {planName && (
          <Link
            to="/account"
            className="hidden rounded-md bg-[var(--cabinet-hover)] px-2.5 py-0.5 text-xs font-bold text-[var(--cabinet-accent)] ring-1 ring-[var(--cabinet-line)] transition hover:ring-[var(--cabinet-accent)]/40 sm:inline"
          >
            {planName}
          </Link>
        )}
        <ThemeToggle />
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            className="relative rounded-lg p-2 text-[var(--cabinet-muted)] transition hover:bg-[var(--cabinet-hover)] hover:text-[var(--cabinet-ink)]"
            title={ru.aria.notifications}
            aria-label={ru.aria.notifications}
            aria-expanded={openDropdown === 'notifications'}
            aria-haspopup="menu"
            onClick={() => toggleDropdown('notifications')}
          >
            <Bell className="h-5 w-5" />
            {notificationItems.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-down ring-2 ring-[var(--cabinet-bg)]" />
            )}
          </button>
          {openDropdown === 'notifications' && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-[var(--cabinet-line)] bg-[var(--dropdown-bg)] py-1 shadow-lg"
            >
              <p className="border-b border-[var(--cabinet-line)] px-3 py-2 text-xs font-bold uppercase tracking-wide text-[var(--cabinet-muted)]">
                {ru.topBar.notificationsTitle}
              </p>
              <ul className="max-h-72 overflow-y-auto">
                {notificationItems.length === 0 ? (
                  <li className="px-3 py-4 text-center text-sm text-[var(--cabinet-muted)]">
                    {ru.topBar.notificationsEmpty}
                  </li>
                ) : (
                  notificationItems.map((n) => (
                    <li key={n.id}>
                      <Link
                        to={'link' in n && n.link ? n.link : '/incidents'}
                        role="menuitem"
                        className="block px-3 py-2.5 hover:bg-[var(--cabinet-hover)]"
                        onClick={() => {
                          if (!demoMode && appNotifications.some((x) => x.id === n.id)) {
                            void api.markNotificationRead(n.id)
                          }
                          setOpenDropdown(null)
                        }}
                      >
                        <p className="text-sm font-semibold text-[var(--cabinet-ink)]">{n.title}</p>
                        {n.body && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-[var(--cabinet-muted)]">
                            {n.body}
                          </p>
                        )}
                        {n.time && (
                          <p className="mt-1 text-[11px] text-[var(--cabinet-muted)]">
                            {formatRelativeTime(n.time)}
                          </p>
                        )}
                      </Link>
                    </li>
                  ))
                )}
              </ul>
              <Link
                to={demoMode ? '/incidents' : '/support'}
                className="block border-t border-[var(--cabinet-line)] px-3 py-2 text-center text-xs font-bold text-[var(--cabinet-accent)] hover:bg-[var(--cabinet-hover)]"
                onClick={() => setOpenDropdown(null)}
              >
                {demoMode ? ru.topBar.viewAllIncidents : ru.topBar.viewAllNotifications}
              </Link>
            </div>
          )}
        </div>
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            className="flex items-center gap-2 rounded-lg border border-[var(--cabinet-line)] px-2 py-1.5 text-sm transition hover:border-[var(--cabinet-ink)] hover:bg-[var(--cabinet-hover)]"
            aria-label={ru.aria.userMenu}
            aria-expanded={openDropdown === 'user'}
            aria-haspopup="menu"
            onClick={() => toggleDropdown('user')}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--cabinet-ink)] text-xs font-bold text-[var(--cabinet-bg)]">
              {(user?.email?.[0] ?? 'U').toUpperCase()}
            </span>
            <span className="hidden max-w-[140px] truncate text-[var(--cabinet-ink)] md:inline">
              {user?.email}
            </span>
            <ChevronDown
              className={`hidden h-4 w-4 text-[var(--cabinet-muted)] transition sm:block ${
                openDropdown === 'user' ? 'rotate-180' : ''
              }`}
            />
          </button>
          {openDropdown === 'user' && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1 min-w-[180px] overflow-hidden rounded-xl border border-[var(--cabinet-line)] bg-[var(--dropdown-bg)] py-1 shadow-lg"
            >
              <Link
                to="/account"
                role="menuitem"
                className="block px-3 py-2 text-sm text-[var(--cabinet-ink)] hover:bg-[var(--cabinet-hover)]"
                onClick={() => setOpenDropdown(null)}
              >
                {ru.topBar.account}
              </Link>
              <button
                type="button"
                role="menuitem"
                className="w-full px-3 py-2 text-left text-sm text-[var(--cabinet-ink)] hover:bg-[var(--cabinet-hover)]"
                onClick={() => {
                  setOpenDropdown(null)
                  logout()
                }}
              >
                {ru.common.signOut}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
