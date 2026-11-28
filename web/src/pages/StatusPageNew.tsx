import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { ru } from '../lib/i18n'

const SLUG_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

export function StatusPageNew() {
  const navigate = useNavigate()
  const { org } = useAuth()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [published, setPublished] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function onNameChange(value: string) {
    setName(value)
    if (!slugTouched) setSlug(slugify(value))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!org) return
    const s = slug.trim().toLowerCase()
    if (!SLUG_RE.test(s)) {
      setError(ru.statusPages.slugInvalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const page = await api.createStatusPage(org.id, {
        name: name.trim(),
        slug: s,
        description: description.trim() || undefined,
        published,
      })
      navigate(`/status-pages/${page.id}/edit`)
    } catch (err) {
      setError(err instanceof Error ? err.message : ru.statusPages.createError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        to="/status-pages"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {ru.statusPages.back}
      </Link>

      <div>
        <h1 className="text-xl font-extrabold text-ink">{ru.statusPages.createTitle}</h1>
        <p className="mt-1 text-sm text-muted">{ru.statusPages.createSubtitle}</p>
      </div>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-down">{error}</p>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4 p-6">
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.pageTitle}</span>
          <input
            className="input-field mt-1"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.slug}</span>
          <input
            className="input-field mt-1 font-mono text-sm"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true)
              setSlug(e.target.value.toLowerCase())
            }}
            pattern="[a-z0-9]([a-z0-9-]*[a-z0-9])?"
            required
          />
          <p className="mt-1 text-xs text-muted">
            {ru.statusPages.slugHint.replace('{slug}', slug || '…')}
          </p>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink">{ru.statusPages.pageDescription}</span>
          <textarea
            className="input-field mt-1 min-h-[80px]"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 rounded border-line"
          />
          <span className="text-sm text-ink">{ru.statusPages.publishedLabel}</span>
        </label>
        <div className="flex gap-3 pt-2">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? ru.monitor.saving : ru.statusPages.create}
          </button>
          <Link to="/status-pages" className="btn-secondary">
            {ru.common.cancel}
          </Link>
        </div>
      </form>
    </div>
  )
}
