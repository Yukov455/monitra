import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const TOUR_KEY = 'monitra-demo-tour-v1'

const steps = [
  {
    target: '[data-demo-tour="summary"]',
    title: 'Общий аптайм',
    body: 'Здесь видно, сколько проверок работает, сколько упало и что на паузе — картина за секунду.',
    path: '/dashboard',
  },
  {
    target: '[data-demo-tour="overview-chart"]',
    title: '30 суток истории',
    body: 'На графике уже отмечены реальные сценарии: падение БД, пик нагрузки и текущие проблемы.',
    path: '/dashboard',
  },
  {
    target: '[data-demo-tour="monitors"]',
    title: 'Все проверки',
    body: 'Список сервисов, агентов и стоек. Клик по строке — детали, графики и инциденты.',
    path: '/dashboard',
  },
  {
    target: '[data-demo-tour="simulate-failure"]',
    title: 'Попробуйте сбой',
    body: 'Безопасная кнопка для демо: система покажет алерт так же быстро, как в бою.',
    path: '/dashboard',
  },
  {
    target: '[data-demo-tour="nav-alerts"]',
    title: 'Уведомления',
    body: 'Email, Telegram и SMS — настройте, куда слать алерты при падении проверок.',
    path: '/dashboard',
  },
    {
      target: '[data-demo-tour="nav-reports"]',
      title: 'Отчёты для руководства',
      body: 'Выгрузка CSV по всем проверкам — готовый отчёт для соз созвона или аудита.',
      path: '/dashboard',
    },
]

export function DemoProductTour() {
  const { demoMode } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [open, setOpen] = useState(false)
  const [rect, setRect] = useState<DOMRect | null>(null)

  const current = steps[step]

  const updateRect = useCallback(() => {
    if (!current) return
    const el = document.querySelector(current.target)
    if (el) setRect(el.getBoundingClientRect())
    else setRect(null)
  }, [current])

  useEffect(() => {
    if (!demoMode) return
    if (sessionStorage.getItem(TOUR_KEY) === '1') return
    if (location.pathname !== '/dashboard') return
    const t = window.setTimeout(() => setOpen(true), 800)
    return () => window.clearTimeout(t)
  }, [demoMode, location.pathname])

  useEffect(() => {
    if (!open) return
    updateRect()
    window.addEventListener('resize', updateRect)
    window.addEventListener('scroll', updateRect, true)
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect, true)
    }
  }, [open, step, updateRect])

  function close(finished = false) {
    setOpen(false)
    if (finished) sessionStorage.setItem(TOUR_KEY, '1')
  }

  function next() {
    if (step >= steps.length - 1) {
      close(true)
      return
    }
    const nextStep = steps[step + 1]
    if (nextStep.path && location.pathname !== nextStep.path) {
      navigate(nextStep.path)
    }
    setStep((s) => s + 1)
  }

  if (!demoMode || !open || !current) return null

  const tooltipStyle: React.CSSProperties = rect
    ? {
        position: 'fixed',
        top: Math.min(rect.bottom + 12, window.innerHeight - 220),
        left: Math.min(Math.max(16, rect.left), window.innerWidth - 340),
        zIndex: 120,
        maxWidth: 320,
      }
    : { position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 120, maxWidth: 320 }

  return (
    <>
      <div className="fixed inset-0 z-[110] bg-ink/50" aria-hidden />
      {rect && (
        <div
          className="pointer-events-none fixed z-[115] rounded-xl ring-4 ring-accent-400 ring-offset-2 ring-offset-transparent"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: '0 0 0 9999px rgba(15, 23, 41, 0.55)',
          }}
        />
      )}
      <div
        style={tooltipStyle}
        className="rounded-2xl border border-line bg-panel p-4 shadow-2xl"
        role="dialog"
        aria-labelledby="demo-tour-title"
      >
        <div className="mb-2 flex items-start justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-accent-600">
            Знакомство · {step + 1}/{steps.length}
          </p>
          <button
            type="button"
            onClick={() => close(true)}
            className="rounded-lg p-1 text-muted hover:bg-[var(--cabinet-hover)]"
            aria-label="Закрыть тур"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h3 id="demo-tour-title" className="text-base font-bold text-ink">
          {current.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">{current.body}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" className="text-xs font-semibold text-muted" onClick={() => close(true)}>
            Пропустить
          </button>
          <button type="button" className="btn-primary text-sm" onClick={next}>
            {step >= steps.length - 1 ? 'Готово' : 'Далее →'}
          </button>
        </div>
      </div>
    </>
  )
}
