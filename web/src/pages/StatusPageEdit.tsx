import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  api,
  type Check,
  type CheckStatus,
  type ComponentLinkType,
  type StatusComponent,
  type StatusPageDetail,
} from '../lib/api'
import { ru } from '../lib/i18n'
import type { Rack, RackServer } from '../types/rack'

const LINK_TYPES: ComponentLinkType[] = ['check', 'rack_server', 'manual']
const MANUAL_STATUSES: CheckStatus[] = ['up', 'down', 'degraded']

const linkLabels: Record<ComponentLinkType, string> = {
  check: ru.statusPages.linkCheck,
  rack_server: ru.statusPages.linkRack,
  manual: ru.statusPages.linkManual,
}

function emptyComponent(pageId: string, order: number): Partial<StatusComponent> {
  return {
    status_page_id: pageId,
    name: '',
    description: '',
    group: 'Сервисы',
    link_type: 'check',
    check_id: null,
    rack_server_id: null,
    manual_status: 'up',
    display_order: order,
    show_metrics: true,
  }
}

export function StatusPageEdit() {
  const { id } = useParams<{ id: string }>()
  const { org } = useAuth()
  const [page, setPage] = useState<StatusPageDetail | null>(null)
  const [components, setComponents] = useState<StatusComponent[]>([])
  const [checks, setChecks] = useState<Check[]>([])
  const [servers, setServers] = useState<{ server: RackServer; rackName: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!org || !id) return
    try {
      setError(null)
      const detail = await api.getStatusPage(org.id, id)
      setPage(detail)
      setComponents(detail.components)
      const [checkList, racks] = await Promise.all([
        api.checks(org.id),
        api.racks(org.id),
      ])
      setChecks(checkList)
      const flat: { server: RackServer; rackName: string }[] = []
      for (const rack of racks as Rack[]) {
        for (const s of rack.servers) {
          flat.push({ server: s, rackName: rack.name })
        }
      }
      setServers(flat)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить страницу')
    }
  }, [org, id])

  useEffect(() => {
    load()
  }, [load])

  async function savePageMeta() {
    if (!org || !page) return
    setSaving(true)
    try {
      await api.updateStatusPage(org.id, page.id, {
        name: page.name,
        slug: page.slug,
        description: page.description,
        published: page.published,
      })
    } finally {
      setSaving(false)
    }
  }

  async function persistComponent(comp: StatusComponent) {
    if (!org || !page) return
    const body = {
      name: comp.name,
      description: comp.description,
      group: comp.group,
      link_type: comp.link_type,
      check_id: comp.link_type === 'check' ? comp.check_id : null,
      rack_server_id: comp.link_type === 'rack_server' ? comp.rack_server_id : null,
      manual_status: comp.link_type === 'manual' ? comp.manual_status : null,
      display_order: comp.display_order,
      show_metrics: comp.show_metrics,
    }
    if (comp.id.startsWith('draft-')) {
      const created = await api.createStatusComponent(org.id, page.id, body)
      setComponents((list) => list.map((c) => (c.id === comp.id ? created : c)))
    } else {
      const updated = await api.updateStatusComponent(org.id, page.id, comp.id, body)
      setComponents((list) => list.map((c) => (c.id === comp.id ? updated : c)))
    }
  }

  async function addComponent() {
    if (!page) return
    const order = components.reduce((m, c) => Math.max(m, c.display_order), -1) + 1
    const firstCheck = checks[0]?.id ?? null
    const draftComp: StatusComponent = {
      ...(emptyComponent(page.id, order) as StatusComponent),
      id: `draft-${Date.now()}`,
      name: checks[0]?.name ?? 'Новый сервис',
      check_id: firstCheck,
    }
    setComponents((list) => [...list, draftComp])
  }

  async function removeComponent(comp: StatusComponent) {
    if (!org || !page) return
    if (!window.confirm(ru.statusPages.deleteConfirm)) return
    if (!comp.id.startsWith('draft-')) {
      await api.deleteStatusComponent(org.id, page.id, comp.id)
    }
    setComponents((list) => list.filter((c) => c.id !== comp.id))
  }

  async function moveComponent(comp: StatusComponent, dir: -1 | 1) {
    const sorted = [...components].sort((a, b) => a.display_order - b.display_order)
    const idx = sorted.findIndex((c) => c.id === comp.id)
    const swap = sorted[idx + dir]
    if (!swap || !org || !page) return
    const aOrder = comp.display_order
    const bOrder = swap.display_order
    const updatedA = { ...comp, display_order: bOrder }
    const updatedB = { ...swap, display_order: aOrder }
    setComponents((list) =>
      list.map((c) => {
        if (c.id === comp.id) return updatedA
        if (c.id === swap.id) return updatedB
        return c
      }),
    )
    if (!comp.id.startsWith('draft-')) {
      await api.updateStatusComponent(org.id, page.id, comp.id, { display_order: bOrder })
    }
    if (!swap.id.startsWith('draft-')) {
      await api.updateStatusComponent(org.id, page.id, swap.id, { display_order: aOrder })
    }
  }

  function updateLocal(id: string, patch: Partial<StatusComponent>) {
    setComponents((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  if (!page) {
    return (
      <div className="p-8 text-center text-muted">
        {error || ru.common.loading}
      </div>
    )
  }

  const sorted = [...components].sort((a, b) => a.display_order - b.display_order)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/status-pages"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {ru.statusPages.back}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-ink">{ru.statusPages.editTitle}</h1>
          <p className="mt-1 text-sm text-muted">{ru.statusPages.editSubtitle}</p>
        </div>
        <Link
          to={`/status/${page.slug}`}
          target="_blank"
          rel="noreferrer"
          className="btn-secondary"
        >
          <ExternalLink className="h-4 w-4" />
          {ru.statusPages.view}
        </Link>
      </div>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-down">{error}</p>
      )}

      <form
        className="card space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          savePageMeta().then(load)
        }}
      >
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.pageTitle}</span>
          <input
            className="input-field mt-1"
            value={page.name}
            onChange={(e) => setPage({ ...page, name: e.target.value })}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.slug}</span>
          <input
            className="input-field mt-1 font-mono text-sm"
            value={page.slug}
            onChange={(e) => setPage({ ...page, slug: e.target.value.toLowerCase() })}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.pageDescription}</span>
          <textarea
            className="input-field mt-1 min-h-[72px]"
            value={page.description ?? ''}
            onChange={(e) => setPage({ ...page, description: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={page.published}
            onChange={(e) => setPage({ ...page, published: e.target.checked })}
            className="h-4 w-4 rounded border-line"
          />
          <span className="text-sm text-ink">{ru.statusPages.publishedLabel}</span>
        </label>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? ru.common.saving : ru.statusPages.save}
        </button>
      </form>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">{ru.statusPages.components}</h2>
        <button type="button" className="btn-primary" onClick={addComponent}>
          <Plus className="h-4 w-4" />
          {ru.statusPages.addComponent}
        </button>
      </div>

      {sorted.length === 0 && (
        <div className="card p-8 text-center">
          <p className="font-medium text-ink">{ru.statusPages.noComponents}</p>
          <p className="mt-1 text-sm text-muted">{ru.statusPages.noComponentsDesc}</p>
        </div>
      )}

      <ul className="space-y-4">
        {sorted.map((comp, idx) => (
          <li key={comp.id} className="card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                #{idx + 1}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="btn-ghost rounded-lg p-2"
                  disabled={idx === 0}
                  onClick={() => moveComponent(comp, -1)}
                  title={ru.statusPages.orderUp}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost rounded-lg p-2"
                  disabled={idx === sorted.length - 1}
                  onClick={() => moveComponent(comp, 1)}
                  title={ru.statusPages.orderDown}
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost rounded-lg p-2 text-down"
                  onClick={() => removeComponent(comp)}
                  title={ru.statusPages.deleteComponent}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-ink">
                  {ru.statusPages.componentName}
                </span>
                <input
                  className="input-field mt-1"
                  value={comp.name}
                  onChange={(e) => updateLocal(comp.id, { name: e.target.value })}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-ink">
                  {ru.statusPages.componentDesc}
                </span>
                <input
                  className="input-field mt-1"
                  value={comp.description ?? ''}
                  onChange={(e) => updateLocal(comp.id, { description: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink">
                  {ru.statusPages.componentGroup}
                </span>
                <input
                  className="input-field mt-1"
                  value={comp.group ?? ''}
                  onChange={(e) => updateLocal(comp.id, { group: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink">
                  {ru.statusPages.linkType}
                </span>
                <select
                  className="input-field mt-1"
                  value={comp.link_type}
                  onChange={(e) =>
                    updateLocal(comp.id, {
                      link_type: e.target.value as ComponentLinkType,
                    })
                  }
                >
                  {LINK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {linkLabels[t]}
                    </option>
                  ))}
                </select>
              </label>
              {comp.link_type === 'check' && (
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-ink">
                    {ru.statusPages.selectCheck}
                  </span>
                  <select
                    className="input-field mt-1"
                    value={comp.check_id ?? ''}
                    onChange={(e) => updateLocal(comp.id, { check_id: e.target.value || null })}
                  >
                    <option value="">—</option>
                    {checks.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {comp.link_type === 'rack_server' && (
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-ink">
                    {ru.statusPages.selectServer}
                  </span>
                  <select
                    className="input-field mt-1"
                    value={comp.rack_server_id ?? ''}
                    onChange={(e) =>
                      updateLocal(comp.id, { rack_server_id: e.target.value || null })
                    }
                  >
                    <option value="">—</option>
                    {servers.map(({ server, rackName }) => (
                      <option key={server.id} value={server.id}>
                        {rackName} — {server.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {comp.link_type === 'manual' && (
                <label className="block">
                  <span className="text-sm font-medium text-ink">
                    {ru.statusPages.manualStatus}
                  </span>
                  <select
                    className="input-field mt-1"
                    value={comp.manual_status ?? 'up'}
                    onChange={(e) =>
                      updateLocal(comp.id, {
                        manual_status: e.target.value as CheckStatus,
                      })
                    }
                  >
                    {MANUAL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={comp.show_metrics}
                onChange={(e) => updateLocal(comp.id, { show_metrics: e.target.checked })}
                className="h-4 w-4 rounded border-line"
              />
              <span className="text-sm text-ink">{ru.statusPages.showMetrics}</span>
            </label>
            <button
              type="button"
              className="btn-secondary w-full sm:w-auto"
              onClick={() => persistComponent(comp).catch((e) => setError(String(e)))}
            >
              {ru.statusPages.save}
            </button>
          </li>
        ))}
      </ul>

    </div>
  )
}
