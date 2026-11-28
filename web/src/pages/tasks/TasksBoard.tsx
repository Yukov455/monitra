import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckSquare, CalendarDays, LayoutGrid, Pencil, Table2, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { api, type Task } from '../../lib/api'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { KanbanBoard } from '../../components/tasks/KanbanBoard'
import { TaskCalendar } from '../../components/tasks/TaskCalendar'
import { TaskEditModal } from '../../components/tasks/TaskEditModal'

type ViewMode = 'kanban' | 'table' | 'calendar'

export function TasksBoard() {
  const { org } = useAuth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [view, setView] = useState<ViewMode>('kanban')
  const [search, setSearch] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!org) return
    const data = await api.tasks(org.id, { search: search || undefined })
    setTasks(data.items)
  }, [org, search])

  useEffect(() => {
    load()
  }, [load])

  async function moveTask(taskId: string, status: string, position: number) {
    if (!org) return
    await api.updateTask(org.id, taskId, { status, position })
    await load()
  }

  async function saveTask(data: Partial<Task>) {
    if (!org || !editingTask) return
    setSaving(true)
    try {
      await api.updateTask(org.id, editingTask.id, data)
      setEditingTask(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function deleteTask(task: Task) {
    if (!org) return
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return
    await api.deleteTask(org.id, task.id)
    await load()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Дела"
        description="Kanban, таблица и SLA по задачам из инцидентов"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск…"
              className="rounded-xl border border-line px-3 py-2 text-sm"
            />
            <Link to="/tasks/new" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              Новая задача
            </Link>
            <Link to="/tasks/reports" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold">
              Отчёты
            </Link>
            <div className="flex rounded-xl border border-line bg-panel p-0.5">
              <button
                type="button"
                onClick={() => setView('kanban')}
                className={`rounded-lg px-3 py-1.5 ${view === 'kanban' ? 'bg-ink text-[var(--cabinet-bg)]' : 'text-muted'}`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                className={`rounded-lg px-3 py-1.5 ${view === 'table' ? 'bg-ink text-[var(--cabinet-bg)]' : 'text-muted'}`}
              >
                <Table2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView('calendar')}
                className={`rounded-lg px-3 py-1.5 ${view === 'calendar' ? 'bg-ink text-[var(--cabinet-bg)]' : 'text-muted'}`}
              >
                <CalendarDays className="h-4 w-4" />
              </button>
            </div>
          </div>
        }
      />

      {tasks.length === 0 ? (
        <EmptyState icon={CheckSquare} title="Нет задач" description="Создайте задачу или откройте из инцидента" />
      ) : view === 'kanban' ? (
        <KanbanBoard
          tasks={tasks}
          onMove={moveTask}
          onEdit={setEditingTask}
          onDelete={deleteTask}
        />
      ) : view === 'calendar' ? (
        <TaskCalendar tasks={tasks} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-[var(--cabinet-hover)]">
              <tr>
                <th className="table-th pl-6">Задача</th>
                <th className="table-th">Статус</th>
                <th className="table-th">Приоритет</th>
                <th className="table-th">SLA</th>
                <th className="table-th pr-6 text-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className="border-b border-line">
                  <td className="table-td pl-6">
                    <Link to={`/tasks/${t.id}`} className="font-semibold text-ink hover:text-emerald-600">
                      {t.title}
                    </Link>
                  </td>
                  <td className="table-td">{t.status}</td>
                  <td className="table-td">{t.priority}</td>
                  <td className="table-td text-xs text-muted">
                    {t.sla_resolution_deadline
                      ? new Date(t.sla_resolution_deadline).toLocaleString()
                      : '—'}
                  </td>
                  <td className="table-td pr-6 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingTask(t)}
                        className="rounded-lg p-2 text-muted hover:bg-[var(--cabinet-hover)] hover:text-ink"
                        title="Редактировать"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTask(t)}
                        className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600"
                        title="Удалить"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TaskEditModal
        open={!!editingTask}
        task={editingTask}
        saving={saving}
        onClose={() => setEditingTask(null)}
        onSave={saveTask}
      />
    </div>
  )
}
