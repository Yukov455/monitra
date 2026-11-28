import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Plus, RefreshCw, Upload, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { DEMO_DATA_CHANGED_EVENT } from '../lib/demoStore'
import { DemoFailureSimulator } from '../components/demo/DemoFailureSimulator'
import { DemoOverviewChart } from '../components/demo/DemoOverviewChart'
import { useRacks } from '../context/RacksContext'
import { api, type Check, type DashboardSummary, type UserPlan } from '../lib/api'
import {
  filterChecksForDashboard,
  rackServersToDashboardEntries,
  type RackDashboardEntry,
} from '../lib/rackDashboard'
import { ru } from '../lib/i18n'
import { AddMonitorModal } from '../components/AddMonitorModal'
import { CabinetGreeting } from '../components/CabinetGreeting'
import { MonitorTable } from '../components/MonitorTable'
import { SummaryBar } from '../components/SummaryBar'

function computeDashboardSummary(checks: Check[], rackEntries: RackDashboardEntry[]): DashboardSummary {
  let rackUp = 0
  let rackDown = 0
  let rackDegraded = 0
  const rackResponses: number[] = []
  for (const r of rackEntries) {
    if (r.status === 'up') rackUp++
    else if (r.status === 'down') rackDown++
    else if (r.status === 'degraded') rackDegraded++
    if (r.last_response_ms != null) rackResponses.push(r.last_response_ms)
  }

  const activeChecks = checks.filter((c) => c.status !== 'paused')
  const checkResponses = activeChecks
    .map((c) => c.last_response_ms)
    .filter((ms): ms is number => ms != null)
  const allResponses = [...checkResponses, ...rackResponses]
  const avg =
    allResponses.length > 0
      ? Math.round(allResponses.reduce((a, b) => a + b, 0) / allResponses.length)
      : null

  return {
    total: checks.length + rackEntries.length,
    up: checks.filter((c) => c.status === 'up').length + rackUp,
    down: checks.filter((c) => c.status === 'down').length + rackDown,
    degraded: checks.filter((c) => c.status === 'degraded').length + rackDegraded,
    paused: checks.filter((c) => c.status === 'paused').length,
    avg_response_ms: avg,
  }
}

function matchesQuery(text: string | null | undefined, q: string) {
  if (!text) return false
  return text.toLowerCase().includes(q)
}

export function Dashboard() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryRaw = (searchParams.get('q') ?? '').trim()
  const query = queryRaw.toLowerCase()
  const { org, demoMode } = useAuth()
  const { racks } = useRacks()
  const [checks, setChecks] = useState<Check[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Check | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [plan, setPlan] = useState<UserPlan | null>(null)
  const [exporting, setExporting] = useState(false)

  const rackEntries = useMemo(() => rackServersToDashboardEntries(racks), [racks])
  const dashboardChecks = useMemo(() => filterChecksForDashboard(checks, racks), [checks, racks])

  const filteredChecks = useMemo(() => {
    if (!query) return dashboardChecks
    return dashboardChecks.filter(
      (c) =>
        matchesQuery(c.name, query) ||
        matchesQuery(c.url, query) ||
        matchesQuery(c.host, query) ||
        matchesQuery(c.group, query),
    )
  }, [dashboardChecks, query])

  const filteredRackEntries = useMemo(() => {
    if (!query) return rackEntries
    return rackEntries.filter(
      (r) =>
        matchesQuery(r.name, query) ||
        matchesQuery(r.host, query) ||
        matchesQuery(r.rackName, query),
    )
  }, [rackEntries, query])

  const tableChecks = query ? filteredChecks : dashboardChecks
  const tableRackEntries = query ? filteredRackEntries : rackEntries

  const displaySummary = useMemo(
    () => computeDashboardSummary(tableChecks, tableRackEntries),
    [tableChecks, tableRackEntries],
  )

  function clearFilter() {
    setSearchParams({}, { replace: true })
  }

  const load = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!org) return
      if (opts?.refresh) setRefreshing(true)
      else setLoading(true)
      try {
        const c = await api.checks(org.id)
        setChecks(c)
      } finally {
        if (opts?.refresh) setRefreshing(false)
        else setLoading(false)
      }
    },
    [org],
  )

  useEffect(() => {
    load()
  }, [load, demoMode])

  useEffect(() => {
    if (!demoMode) return
    const onChange = () => load()
    window.addEventListener(DEMO_DATA_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(DEMO_DATA_CHANGED_EVENT, onChange)
  }, [demoMode, load])

  useEffect(() => {
    if (!org) return
    api.plan(org.id).then(setPlan)
  }, [org])

  async function handleRefresh() {
    await load({ refresh: true })
    setToast(ru.dashboard.refreshed)
    window.setTimeout(() => setToast(null), 3000)
  }

  async function handleSave(data: Partial<Check>) {
    if (!org) return
    if (editing) {
      await api.updateCheck(org.id, editing.id, data)
    } else {
      await api.createCheck(org.id, data)
    }
    await load()
  }

  async function handlePause(check: Check) {
    if (!org) return
    const nextStatus = check.status === 'paused' ? 'up' : 'paused'
    await api.updateCheck(org.id, check.id, { status: nextStatus })
    await load()
  }

  async function handleDelete(check: Check) {
    if (!org) return
    if (!window.confirm(`${ru.common.delete} «${check.name}»?`)) return
    await api.deleteCheck(org.id, check.id)
    await load()
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-8">
      <CabinetGreeting
        eyebrow={ru.dashboard.greetingEyebrow}
        title={ru.dashboard.greetingTitle}
        lead={ru.dashboard.greetingLead(org?.name ?? 'Организация')}
        hint={ru.dashboard.greetingHint}
        actions={
          <>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={ru.dashboard.bulkUploadSoon}
              className="btn-secondary hidden cursor-not-allowed opacity-60 sm:inline-flex"
            >
              <Upload className="h-4 w-4" />
              {ru.dashboard.bulkUpload}
              <span className="rounded-full bg-[var(--cabinet-hover)] px-2 py-0.5 text-xs font-bold text-[var(--cabinet-muted)]">
                {ru.common.soon}
              </span>
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              {ru.common.refresh}
            </button>
            <button
              type="button"
              className="btn-secondary hidden sm:inline-flex"
              disabled={exporting || !plan?.csv_export || checks.length === 0}
              title={!plan?.csv_export ? ru.monitor.exportCsvProOnly : undefined}
              data-demo-tour="nav-reports"
              onClick={async () => {
                if (!org || !plan?.csv_export) return
                setExporting(true)
                try {
                  await api.exportAllChecksCsv(org.id, '30d')
                } catch (e) {
                  window.alert(e instanceof Error ? e.message : ru.monitor.exportCsvProOnly)
                } finally {
                  setExporting(false)
                }
              }}
            >
              <Download className="h-4 w-4" />
              {exporting ? ru.monitor.exportCsvExporting : ru.dashboard.exportCsvAll}
            </button>
            <button
              type="button"
              onClick={() => navigate('/monitors/new', { state: { wizard: true } })}
              className="btn-secondary hidden sm:inline-flex"
            >
              {ru.dashboard.wizard}
            </button>
            <button
              type="button"
              onClick={() => navigate('/monitors/new')}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              {ru.dashboard.addMonitor}
            </button>
          </>
        }
      />

      {toast && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-[var(--cabinet-ink)] px-4 py-2 text-sm font-semibold text-[var(--cabinet-bg)] shadow-lg"
        >
          {toast}
        </p>
      )}

      {queryRaw && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--cabinet-line)] bg-[var(--cabinet-panel)] px-3 py-2 text-sm"
        >
          <span className="font-semibold text-[var(--cabinet-accent)]">
            {ru.dashboard.filterChip(queryRaw)}
          </span>
          <button
            type="button"
            onClick={clearFilter}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--cabinet-hover)] px-2 py-1 text-xs font-bold text-[var(--cabinet-ink)] ring-1 ring-[var(--cabinet-line)]"
            aria-label={ru.dashboard.clearFilter}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            {ru.dashboard.clearFilter}
          </button>
        </div>
      )}

      <SummaryBar summary={displaySummary} />

      {demoMode && (
        <>
          <DemoFailureSimulator onChanged={load} />
          <DemoOverviewChart checks={dashboardChecks} />
        </>
      )}

      <MonitorTable
        checks={tableChecks}
        rackEntries={tableRackEntries}
        onEdit={(c) => {
          setEditing(c)
          setModalOpen(true)
        }}
        onPause={handlePause}
        onDelete={handleDelete}
      />

      <AddMonitorModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSave={handleSave}
        initial={editing}
        orgId={org?.id}
      />
    </div>
  )
}
