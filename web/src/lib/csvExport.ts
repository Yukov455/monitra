import type { Check, CheckStats } from './api'

function escapeCsv(value: string | number | null | undefined): string {
  if (value == null || value === '') return ''
  const s = String(value)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function row(values: (string | number | null | undefined)[]): string {
  return values.map(escapeCsv).join(',')
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function todayTag(): string {
  return new Date().toISOString().slice(0, 10)
}

export function buildCheckCsv(check: Check, stats: CheckStats): string {
  const lines = [
    row(['check_name', 'checked_at', 'status', 'response_ms']),
    ...stats.points.map((p) =>
      row([check.name, p.checked_at, p.status, p.response_ms ?? '']),
    ),
  ]
  return lines.join('\n')
}

export function buildAllChecksCsv(
  checks: Check[],
  statsById: Map<string, CheckStats>,
): string {
  const lines = [
    row(['check_id', 'check_name', 'checked_at', 'status', 'response_ms']),
  ]
  for (const check of checks) {
    const stats = statsById.get(check.id)
    if (!stats) continue
    for (const p of stats.points) {
      lines.push(
        row([check.id, check.name, p.checked_at, p.status, p.response_ms ?? '']),
      )
    }
  }
  return lines.join('\n')
}
