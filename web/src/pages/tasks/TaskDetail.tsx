import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { api, type TaskDetail as TaskDetailType } from '../../lib/api'
import { PageHeader } from '../../components/PageHeader'
import { CommentThread } from '../../components/tasks/CommentThread'
import { TaskEditModal } from '../../components/tasks/TaskEditModal'

export function TaskDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { org } = useAuth()
  const [task, setTask] = useState<TaskDetailType | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!org || !id) return
    setTask(await api.task(org.id, id))
  }, [org, id])

  useEffect(() => {
    load()
  }, [load])

  async function saveTask(data: Partial<TaskDetailType>) {
    if (!org || !id) return
    setSaving(true)
    try {
      await api.updateTask(org.id, id, data)
      setEditing(false)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function deleteTask() {
    if (!org || !id || !task) return
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return
    await api.deleteTask(org.id, id)
    navigate('/tasks')
  }

  if (!task) return <div className="p-8 text-muted">Загрузка…</div>

  const logsLink =
    task.related_check_id && task.created_at
      ? `/logs?q=&service=&level=`
      : null

  return (
    <div className="space-y-6">
      <PageHeader
        title={task.title}
        description={`${task.status} · ${task.priority}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="btn-secondary inline-flex items-center gap-2 text-sm"
            >
              <Pencil className="h-4 w-4" />
              Редактировать
            </button>
            <button
              type="button"
              onClick={deleteTask}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              Удалить
            </button>
            <Link to="/tasks" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold">
              ← К доске
            </Link>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {task.description && (
            <div className="rounded-2xl border border-line bg-panel p-4 text-sm text-ink">
              {task.description}
            </div>
          )}
          <div className="rounded-2xl border border-line bg-panel p-4">
            <h2 className="mb-3 text-sm font-bold text-ink">Комментарии</h2>
            <CommentThread
              comments={task.comments}
              onSubmit={async (content) => {
                if (!org || !id) return
                await api.addTaskComment(org.id, id, content)
                await load()
              }}
            />
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-panel p-4 text-sm">
            <dl className="space-y-2">
              <div>
                <dt className="text-xs text-muted">SLA реакция</dt>
                <dd>{task.sla_reaction_deadline ? new Date(task.sla_reaction_deadline).toLocaleString() : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">SLA решение</dt>
                <dd>{task.sla_resolution_deadline ? new Date(task.sla_resolution_deadline).toLocaleString() : '—'}</dd>
              </div>
              {task.related_incident_id && (
                <div>
                  <dt className="text-xs text-muted">Инцидент</dt>
                  <dd>
                    <Link to="/incidents" className="text-emerald-600 hover:underline">
                      {task.related_incident_id.slice(0, 8)}…
                    </Link>
                  </dd>
                </div>
              )}
              {logsLink && (
                <div>
                  <dt className="text-xs text-muted">Логи</dt>
                  <dd>
                    <Link to={logsLink} className="text-emerald-600 hover:underline">
                      Поиск по времени инцидента
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          </div>
          {task.history.length > 0 && (
            <div className="rounded-2xl border border-line bg-panel p-4">
              <h3 className="mb-2 text-sm font-bold">История</h3>
              <ul className="space-y-1 text-xs text-muted">
                {task.history.map((h) => (
                  <li key={h.id}>
                    {h.action} {h.field_changed ? `(${h.field_changed})` : ''} —{' '}
                    {new Date(h.created_at).toLocaleString()}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <TaskEditModal
        open={editing}
        task={task}
        saving={saving}
        onClose={() => setEditing(false)}
        onSave={saveTask}
      />
    </div>
  )
}
