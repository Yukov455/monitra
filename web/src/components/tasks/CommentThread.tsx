import { useState } from 'react'

export function CommentThread({
  comments,
  onSubmit,
}: {
  comments: { id: string; author_name?: string | null; author_email?: string | null; content: string; created_at: string }[]
  onSubmit: (content: string) => Promise<void>
}) {
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setSaving(true)
    try {
      await onSubmit(text.trim())
      setText('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {comments.map((c) => (
          <div key={c.id} className="rounded-xl border border-line bg-panel p-3">
            <div className="mb-1 text-xs font-semibold text-muted">
              {c.author_name || c.author_email || 'User'} · {new Date(c.created_at).toLocaleString()}
            </div>
            <p className="whitespace-pre-wrap text-sm text-ink">{c.content}</p>
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Комментарий… (@mentions в Markdown)"
          className="w-full rounded-xl border border-line px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? '…' : 'Отправить'}
        </button>
      </form>
    </div>
  )
}
