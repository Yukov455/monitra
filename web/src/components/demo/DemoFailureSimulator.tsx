import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, RotateCcw, Zap } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { DEMO_SIMULATE_CHECK_ID } from '../../lib/demoTimeline'
import { DEMO_DATA_CHANGED_EVENT, recoverDemoFailure, simulateDemoFailure } from '../../lib/demoStore'

type AlertToast = {
  id: number
  title: string
  body: string
  channel: 'telegram' | 'email'
}

export function DemoFailureSimulator({ onChanged }: { onChanged?: () => void }) {
  const { demoMode, org } = useAuth()
  const [busy, setBusy] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [toasts, setToasts] = useState<AlertToast[]>([])

  const pushToast = useCallback((toast: Omit<AlertToast, 'id'>) => {
    const id = Date.now()
    setToasts((t) => [...t, { ...toast, id }])
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id))
    }, 8000)
  }, [])

  const notifyChange = useCallback(() => {
    window.dispatchEvent(new Event(DEMO_DATA_CHANGED_EVENT))
    onChanged?.()
  }, [onChanged])

  const runFailure = useCallback(async () => {
    if (!org || busy) return
    setBusy(true)
    setSimulating(true)
    try {
      const { check, incident } = simulateDemoFailure(org.id)
      notifyChange()
      pushToast({
        channel: 'telegram',
        title: 'Monitra · Telegram',
        body: `Внимание! Критическая ошибка на узле ${check.name}. ${incident.message}`,
      })
      window.setTimeout(() => {
        pushToast({
          channel: 'email',
          title: 'Monitra · Email',
          body: `Проверка «${check.name}» недоступна. Время пропажи: ${new Date().toLocaleTimeString('ru-RU')}`,
        })
      }, 1200)
    } finally {
      setBusy(false)
    }
  }, [org, busy, notifyChange, pushToast])

  const runRecover = useCallback(async () => {
    if (!org || busy) return
    setBusy(true)
    try {
      recoverDemoFailure(org.id)
      setSimulating(false)
      notifyChange()
      pushToast({
        channel: 'telegram',
        title: 'Monitra · Telegram',
        body: 'Server-01 — API Gateway снова работает. Инцидент закрыт.',
      })
    } finally {
      setBusy(false)
    }
  }, [org, busy, notifyChange, pushToast])

  useEffect(() => {
    if (!demoMode || !org) return
    const checks = JSON.parse(localStorage.getItem('monitra-demo-checks') ?? '[]') as { id: string; status: string }[]
    const c = checks.find((x) => x.id === DEMO_SIMULATE_CHECK_ID)
    setSimulating(c?.status === 'down')
  }, [demoMode, org, busy])

  if (!demoMode) return null

  return (
    <>
      <div
        data-demo-tour="simulate-failure"
        className={`rounded-2xl border p-4 transition ${
          simulating
            ? 'border-red-300 bg-red-50/80 shadow-[0_0_24px_-4px_rgba(248,113,113,0.45)]'
            : 'border-accent-500/25 bg-gradient-to-r from-navy-900 to-navy-800 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-accent-300">Демо · интерактив</p>
            <h2 className="mt-1 text-lg font-extrabold">
              {simulating ? 'Тестовый сбой активен' : 'Спровоцировать тестовый сбой'}
            </h2>
            <p className={`mt-1 max-w-xl text-sm ${simulating ? 'text-red-800' : 'text-muted'}`}>
              {simulating
                ? 'График и дашборд показывают падение Server-01. Нажмите восстановление, чтобы закрыть инцидент.'
                : 'Безопасно для демо: имитация падения Server-01 и мгновенных алертов в Telegram и email.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!simulating ? (
              <button
                type="button"
                disabled={busy}
                onClick={runFailure}
                className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-red-600 disabled:opacity-50"
              >
                <Zap className="h-4 w-4" />
                Спровоцировать сбой
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={runRecover}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Восстановить
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="pointer-events-none fixed bottom-6 right-6 z-[130] flex max-w-sm flex-col gap-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-2xl border border-line bg-panel p-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  t.channel === 'telegram' ? 'bg-sky-100 text-sky-600' : 'bg-[var(--cabinet-hover)] text-muted'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-muted">{t.title}</p>
                <p className="mt-1 text-sm font-semibold text-ink">{t.body}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
