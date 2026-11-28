import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'
import type { Task } from '../../lib/api'

const statusColumns = ['new', 'in_progress', 'review', 'done'] as const

const statusLabels: Record<string, string> = {
  new: 'Новые',
  in_progress: 'В работе',
  review: 'Review',
  done: 'Готово',
}

const priorityClass: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-emerald-100 text-emerald-700',
}

export function TaskCard({
  task,
  onEdit,
  onDelete,
}: {
  task: Task
  onEdit?: (task: Task) => void
  onDelete?: (task: Task) => void
}) {
  return (
    <div className="group rounded-xl border border-line bg-panel p-3 shadow-sm transition hover:border-emerald-300">
      <div className="mb-2 flex items-start justify-between gap-2">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${priorityClass[task.priority] || priorityClass.medium}`}
        >
          {task.priority}
        </span>
        <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
          <button
            type="button"
            draggable={false}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onEdit?.(task)
            }}
            className="rounded-lg p-1 text-muted hover:bg-[var(--cabinet-hover)] hover:text-ink"
            title="Редактировать"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            draggable={false}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onDelete?.(task)
            }}
            className="rounded-lg p-1 text-muted hover:bg-red-50 hover:text-red-600"
            title="Удалить"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <span className="cursor-grab rounded-lg p-1 text-muted active:cursor-grabbing" title="Перетащить">
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
      <Link to={`/tasks/${task.id}`} className="block text-sm font-semibold text-ink hover:text-emerald-600">
        {task.title}
      </Link>
      {task.due_date && (
        <p className="mt-2 text-xs text-muted">Срок: {new Date(task.due_date).toLocaleDateString()}</p>
      )}
    </div>
  )
}

export function KanbanBoard({
  tasks,
  onMove,
  onEdit,
  onDelete,
}: {
  tasks: Task[]
  onMove: (taskId: string, status: string, position: number) => void
  onEdit?: (task: Task) => void
  onDelete?: (task: Task) => void
}) {
  const grouped = useMemo(() => {
    const map: Record<string, Task[]> = {}
    for (const col of statusColumns) map[col] = []
    for (const t of tasks) {
      const key = statusColumns.includes(t.status as (typeof statusColumns)[number]) ? t.status : 'new'
      map[key].push(t)
    }
    for (const col of statusColumns) {
      map[col].sort((a, b) => a.position - b.position)
    }
    return map
  }, [tasks])

  function handleDrop(e: React.DragEvent, col: string, position: number) {
    e.preventDefault()
    const taskId = e.dataTransfer.getData('taskId')
    if (taskId) onMove(taskId, col, position)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-4">
      {statusColumns.map((col) => (
        <div key={col} className="rounded-2xl border border-line bg-[var(--cabinet-hover)] p-3">
          <h3 className="mb-3 text-sm font-bold text-ink">{statusLabels[col]}</h3>
          <div
            className="min-h-[120px] space-y-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(e, col, grouped[col].length)}
          >
            {grouped[col].map((task, idx) => (
              <div
                key={task.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('taskId', task.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.stopPropagation()
                  handleDrop(e, col, idx)
                }}
              >
                <TaskCard task={task} onEdit={onEdit} onDelete={onDelete} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
