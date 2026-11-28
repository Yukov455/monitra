import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { Task } from '../../lib/api'

const priorityColors: Record<string, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-emerald-500',
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function daysInMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

export function TaskCalendar({ tasks }: { tasks: Task[] }) {
  const today = useMemo(() => new Date(), [])
  const monthStart = startOfMonth(today)
  const totalDays = daysInMonth(today)
  const startWeekday = monthStart.getDay() === 0 ? 6 : monthStart.getDay() - 1

  const byDay = useMemo(() => {
    const map: Record<number, Task[]> = {}
    for (const t of tasks) {
      const dateStr = t.due_date || t.sla_resolution_deadline || t.created_at
      const d = new Date(dateStr)
      if (d.getMonth() !== today.getMonth() || d.getFullYear() !== today.getFullYear()) continue
      const day = d.getDate()
      map[day] = map[day] || []
      map[day].push(t)
    }
    return map
  }, [tasks, today])

  const cells: (number | null)[] = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= totalDays; d++) cells.push(d)

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <h3 className="mb-4 text-sm font-bold text-ink">
        {today.toLocaleString('ru-RU', { month: 'long', year: 'numeric' })}
      </h3>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, idx) => (
          <div
            key={idx}
            className={`min-h-[72px] rounded-lg border p-1 text-left ${
              day === today.getDate() ? 'border-emerald-400 bg-emerald-50/40' : 'border-line'
            }`}
          >
            {day && <span className="text-xs font-semibold text-muted">{day}</span>}
            {day &&
              (byDay[day] || []).slice(0, 3).map((t) => (
                <Link
                  key={t.id}
                  to={`/tasks/${t.id}`}
                  className={`mt-0.5 block truncate rounded px-1 py-0.5 text-[10px] text-white ${priorityColors[t.priority] || priorityColors.medium}`}
                  title={t.title}
                >
                  {t.title}
                </Link>
              ))}
          </div>
        ))}
      </div>
    </div>
  )
}
