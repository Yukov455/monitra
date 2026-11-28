import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Server } from 'lucide-react'
import { MonitorTypeIcon } from './MonitorTypeIcon'
import { StatusDot } from './StatusBadge'
import type { Check } from '../lib/api'
import { ru } from '../lib/i18n'
import { searchAllTargets, type SearchTarget } from '../lib/search'
import type { Rack } from '../types/rack'

type DropdownId = 'notifications' | 'user' | null

interface SearchAutocompleteProps {
  query: string
  onQueryChange: (value: string) => void
  onApplySearch: (value: string) => void
  checks: Check[]
  racks: Rack[]
  openDropdown: DropdownId
}

export function SearchAutocomplete({
  query,
  onQueryChange,
  onApplySearch,
  checks,
  racks,
  openDropdown,
}: SearchAutocompleteProps) {
  const navigate = useNavigate()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const [debouncedQuery, setDebouncedQuery] = useState(query)
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(t)
  }, [query])

  const suggestions = useMemo(
    () => searchAllTargets(checks, racks, debouncedQuery),
    [checks, racks, debouncedQuery],
  )

  const monitorSuggestions = useMemo(
    () => suggestions.filter((s) => s.kind === 'monitor'),
    [suggestions],
  )
  const rackSuggestions = useMemo(
    () => suggestions.filter((s) => s.kind === 'rack'),
    [suggestions],
  )
  const displayList = useMemo(
    () => [...monitorSuggestions, ...rackSuggestions],
    [monitorSuggestions, rackSuggestions],
  )

  const trimmed = query.trim()
  const showDropdown = open && trimmed.length > 0 && openDropdown === null

  useEffect(() => {
    setHighlight(displayList.length ? 0 : -1)
  }, [displayList])

  useEffect(() => {
    if (!showDropdown) setHighlight(-1)
  }, [showDropdown])

  useEffect(() => {
    if (!showDropdown || highlight < 0 || !listRef.current) return
    const el = listRef.current.querySelector(`[data-index="${highlight}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [highlight, showDropdown])

  useEffect(() => {
    if (!showDropdown) return
    function handlePointerDown(e: MouseEvent) {
      if (wrapperRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [showDropdown])

  const selectTarget = useCallback(
    (target: SearchTarget) => {
      setOpen(false)
      if (target.kind === 'monitor') {
        navigate(`/monitors/${target.id}`)
        return
      }
      navigate(`/racks/${target.rackId}?server=${target.id}`)
    },
    [navigate],
  )

  function handleFocus() {
    if (trimmed) setOpen(true)
  }

  function handleChange(value: string) {
    onQueryChange(value)
    setOpen(value.trim().length > 0)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!showDropdown || displayList.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault()
        onApplySearch(query)
        setOpen(false)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => (h + 1) % displayList.length)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => (h <= 0 ? displayList.length - 1 : h - 1))
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const picked = highlight >= 0 ? displayList[highlight] : null
      if (picked) selectTarget(picked)
      else onApplySearch(query)
      setOpen(false)
    }
  }

  function renderItem(target: SearchTarget, index: number) {
    const active = highlight === index
    return (
      <li key={`${target.kind}-${target.id}`} data-index={index}>
        <button
          type="button"
          role="option"
          aria-selected={active}
          className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${
            active ? 'bg-[var(--cabinet-hover)]' : 'hover:bg-[var(--cabinet-hover)]'
          }`}
          onMouseEnter={() => setHighlight(index)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => selectTarget(target)}
        >
          <StatusDot status={target.status} pulse={target.status === 'up'} />
          {target.kind === 'monitor' && target.monitorType ? (
            <MonitorTypeIcon type={target.monitorType} />
          ) : (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--cabinet-hover)] text-[var(--cabinet-accent)]">
              <Server className="h-4 w-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[var(--cabinet-ink)]">
              {target.name}
            </span>
            {target.subtitle && (
              <span className="mt-0.5 block truncate font-mono text-xs text-[var(--cabinet-muted)]">
                {target.subtitle}
              </span>
            )}
          </span>
        </button>
      </li>
    )
  }

  let itemIndex = 0

  return (
    <div ref={wrapperRef} className="relative hidden sm:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[var(--cabinet-muted)]" />
      <input
        type="search"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        placeholder={ru.common.search}
        role="combobox"
        aria-expanded={showDropdown}
        aria-autocomplete="list"
        aria-controls={showDropdown ? 'topbar-search-listbox' : undefined}
        className="relative z-10 w-56 rounded-xl border border-[var(--cabinet-line)] bg-[var(--cabinet-hover)] py-1.5 pl-9 pr-3 text-sm text-[var(--cabinet-ink)] placeholder:text-[var(--cabinet-muted)] focus:border-[var(--cabinet-accent)] focus:bg-[var(--cabinet-panel)] focus:outline-none focus:ring-2 focus:ring-[var(--cabinet-accent)]/20 lg:w-72"
      />
      {showDropdown && (
        <div
          id="topbar-search-listbox"
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1 max-h-80 w-full min-w-[18rem] overflow-hidden rounded-xl border border-[var(--cabinet-line)] bg-[var(--dropdown-bg)] py-1 shadow-lg lg:min-w-[20rem]"
        >
          {displayList.length === 0 ? (
            <p className="px-3 py-3 text-sm text-[var(--cabinet-muted)]">{ru.topBar.searchNoResults}</p>
          ) : (
            <ul ref={listRef} className="max-h-80 overflow-y-auto">
              {monitorSuggestions.length > 0 && (
                <>
                  <li className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wide text-[var(--cabinet-muted)]">
                    {ru.topBar.searchMonitors}
                  </li>
                  {monitorSuggestions.map((t) => renderItem(t, itemIndex++))}
                </>
              )}
              {rackSuggestions.length > 0 && (
                <>
                  <li
                    className={`px-3 pb-1 text-[10px] font-bold uppercase tracking-wide text-[var(--cabinet-muted)] ${
                      monitorSuggestions.length > 0 ? 'pt-2' : 'pt-2'
                    }`}
                  >
                    {ru.topBar.searchServers}
                  </li>
                  {rackSuggestions.map((t) => renderItem(t, itemIndex++))}
                </>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
