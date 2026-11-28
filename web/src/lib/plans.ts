/** Plan catalog — mirrors api/app/plans.py for UI and demo enforcement */

export type PlanId = 'starter' | 'pro' | 'business' | 'trial'

/** Effectively unlimited checks for Business (enforcement skipped until org override) */
export const BUSINESS_MAX_CHECKS = 999_999
export const BUSINESS_MAX_AGENTS = 999_999

export interface PlanCatalogEntry {
  id: PlanId
  name: string
  priceRub: number
  /** Shown instead of formatted RUB when customPricing or priceRub is 0 (Starter) */
  priceLabel: string
  /** Price is negotiated (Business) — not free */
  customPricing?: boolean
  maxChecks: number
  maxAgents: number
  /** Show «индивидуально» instead of a numeric cap */
  customChecksLimit?: boolean
  customAgentsLimit?: boolean
  /** Shown on Pro tier as lower bound (legacy; prefer fixed maxChecks) */
  minChecksDisplay?: number
  maxRacks: number
  maxStatusPages: number
  sms: boolean
  webhooks: boolean
  csvExport: boolean
  trialDays: number
  logRetentionDays: number
  minIntervalSeconds: number
  highlights: string[]
  featured?: boolean
}

export const PLAN_CATALOG: PlanCatalogEntry[] = [
  {
    id: 'starter',
    name: 'Starter',
    priceRub: 0,
    priceLabel: 'Бесплатно',
    maxChecks: 25,
    maxAgents: 1,
    maxRacks: 2,
    maxStatusPages: 1,
    sms: false,
    webhooks: false,
    csvExport: false,
    trialDays: 0,
    logRetentionDays: 30,
    minIntervalSeconds: 300,
    highlights: [
      '25 проверок',
      '1 агент',
      'Email и Telegram',
      'Хранение логов 1 месяц',
      'Интервал от 5 мин',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceRub: 1990,
    priceLabel: '1 990 ₽/мес',
    maxChecks: 1000,
    maxAgents: 20,
    maxRacks: 10,
    maxStatusPages: 3,
    sms: false,
    webhooks: false,
    csvExport: true,
    trialDays: 14,
    logRetentionDays: 365,
    minIntervalSeconds: 60,
    featured: true,
    highlights: [
      '1000 проверок',
      '20 агентов',
      '14 дней пробного периода',
      'Экспорт CSV',
      'Интервал от 1 мин',
      'Email и Telegram',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    priceRub: 0,
    priceLabel: 'По запросу',
    customPricing: true,
    maxChecks: BUSINESS_MAX_CHECKS,
    maxAgents: BUSINESS_MAX_AGENTS,
    customChecksLimit: true,
    customAgentsLimit: true,
    maxRacks: 50,
    maxStatusPages: 20,
    sms: false,
    webhooks: true,
    csvExport: true,
    trialDays: 0,
    logRetentionDays: 730,
    minIntervalSeconds: 30,
    highlights: [
      'Лимиты — индивидуально / по запросу',
      'Агенты — индивидуально',
      'Email, Telegram и вебхуки',
      'Приоритетная поддержка',
      'Экспорт CSV',
      'Интервал от 30 с',
    ],
  },
]

export function catalogById(id: PlanId): PlanCatalogEntry {
  if (id === 'trial') {
    return {
      ...PLAN_CATALOG[1],
      id: 'trial',
      name: 'Пробный Pro',
      priceRub: 0,
      priceLabel: 'Бесплатно',
      trialDays: 14,
    }
  }
  return PLAN_CATALOG.find((p) => p.id === id) ?? PLAN_CATALOG[0]
}

export function formatRub(n: number): string {
  return `${n.toLocaleString('ru-RU')} ₽`
}

export function formatPlanPrice(plan: PlanCatalogEntry): string {
  if (plan.customPricing) return plan.priceLabel
  if (plan.priceRub === 0) return plan.priceLabel
  return `${formatRub(plan.priceRub)}/мес`
}

export function formatPlanChecksLimit(plan: PlanCatalogEntry): string {
  if (plan.customChecksLimit) return 'индивидуально'
  if (plan.minChecksDisplay != null && plan.minChecksDisplay < plan.maxChecks) {
    return `от ${plan.minChecksDisplay.toLocaleString('ru-RU')} до ${plan.maxChecks.toLocaleString('ru-RU')}`
  }
  return plan.maxChecks.toLocaleString('ru-RU')
}

export function formatPlanAgentsLimit(plan: PlanCatalogEntry): string {
  if (plan.customAgentsLimit || plan.maxAgents >= BUSINESS_MAX_AGENTS) return 'индивидуально'
  return plan.maxAgents.toLocaleString('ru-RU')
}

export function isUnlimitedChecksPlan(planId: PlanId | string | undefined): boolean {
  return planId === 'business'
}

export function billingPlanDisplayName(planId: PlanId | string | undefined, name: string): string {
  if (planId === 'starter') {
    return name.toLowerCase().includes('бесплатно') ? name : 'Starter (бесплатно)'
  }
  return name
}
