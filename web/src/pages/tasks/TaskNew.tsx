import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../lib/api'
import { PageHeader } from '../../components/PageHeader'

export function TaskNew() {
  const { org } = useAuth()
  const nav = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('medium')
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!org || !title.trim()) return
    setSaving(true)
    try {
      const task = await api.createTask(org.id, {
        title: title.trim(),
        description: description || undefined,
        priority,
        type: 'incident',
      })
      nav(`/tasks/${task.id}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Новая задача" description="Шаблон: инцидент / улучшение / обслуживание" />
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-panel p-6">
        <label className="block text-sm font-semibold">
          Заголовок
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2"
            required
          />
        </label>
        <label className="block text-sm font-semibold">
          Описание
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2"
          />
        </label>
        <label className="block text-sm font-semibold">
          Приоритет
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2"
          >
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? 'Сохранение…' : 'Создать'}
        </button>
      </form>
    </div>
  )
}
