import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Gauge, Mail } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type UserPlan } from '../lib/api'
import { ru } from '../lib/i18n'
import { billingPlanDisplayName, isUnlimitedChecksPlan } from '../lib/plans'
import { CabinetGreeting } from '../components/CabinetGreeting'

function PasskeyLink() {
  const { demoMode } = useAuth()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (demoMode) return
    void api.passkeysStatus().then((s) => setUrl(s.account_url)).catch(() => setUrl(null))
  }, [demoMode])
  if (demoMode) {
    return <p className="mt-2 text-xs text-muted">{ru.common.demoActive}</p>
  }
  if (!url) return null
  return (
    <a href={url} className="mt-3 inline-flex text-sm font-semibold text-cyan-600 hover:underline">
      {ru.account.openKeycloak}
    </a>
  )
}

export function Account() {
  const { user, org, demoMode } = useAuth()
  const [plan, setPlan] = useState<UserPlan | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!org) return
    api
      .plan(org.id)
      .then(setPlan)
      .catch((e) => setMessage(e instanceof Error ? e.message : ru.account.loadError))
  }, [org])

  if (!org) {
    return <p className="text-[var(--cabinet-muted)]">{ru.common.loading}</p>
  }
  if (!plan) {
    return (
      <div className="mx-auto max-w-[1080px] space-y-4">
        <CabinetGreeting
          eyebrow={ru.account.greetingEyebrow}
          title={ru.account.greetingTitle}
          lead={ru.account.greetingLead}
        />
        {message ? (
          <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-semibold text-down">{message}</p>
        ) : (
          <p className="text-[var(--cabinet-muted)]">{ru.common.loading}</p>
        )}
      </div>
    )
  }

  const isCommunity = (plan.edition ?? 'community') === 'community'
  const upgradeUrl = plan.upgrade_url?.trim() || 'https://monitra.ru'
  const showProUpgrade = plan.plan_id !== 'pro' && plan.plan_id !== 'business'

  return (
    <div className="mx-auto max-w-[1080px] space-y-8">
      <CabinetGreeting
        eyebrow={ru.account.greetingEyebrow}
        title={ru.account.greetingTitle}
        lead={ru.account.greetingLead}
        hint={ru.account.usageHint}
      />

      {message && (
        <p className="rounded-xl border border-[var(--cabinet-line)] bg-[var(--cabinet-panel)] px-4 py-3 text-sm font-semibold text-[var(--cabinet-accent)]">
          {message}
        </p>
      )}

      <section className="rounded-2xl border border-[var(--cabinet-line)] bg-[var(--cabinet-panel)] p-5">
        <h2 className="text-sm font-semibold text-ink">{ru.account.passkeys}</h2>
        <p className="mt-1 text-sm text-muted">{ru.account.passkeysHint}</p>
        <PasskeyLink />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="soft-panel space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--cabinet-muted)]">
                {ru.account.currentPlan}
              </p>
              <h2 className="mt-1 font-display text-3xl font-normal text-[var(--cabinet-ink)]">
                {billingPlanDisplayName(plan.plan_id, plan.name)}
              </h2>
              {plan.trial_days_left > 0 && (
                <p className="mt-2 text-sm font-semibold text-[var(--cabinet-accent)]">
                  {ru.account.trialLeft(plan.trial_days_left)}
                </p>
              )}
              <p className="mt-1 text-xs text-[var(--cabinet-muted)]">
                {isUnlimitedChecksPlan(plan.plan_id) || plan.price_rub_month == null
                  ? ru.account.priceOnRequest
                  : plan.price_rub_month === 0
                    ? ru.account.freePrice
                    : `${plan.price_rub_month.toLocaleString('ru-RU')} ₽/мес`}
              </p>
              {plan.checkout_message && !plan.checkout_available && (
                <p className="mt-2 text-xs text-[var(--cabinet-muted)]">{plan.checkout_message}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {showProUpgrade && isCommunity && (
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary inline-flex items-center gap-2"
                >
                  <ExternalLink className="h-4 w-4" />
                  {ru.account.upgradeCloud}
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="soft-panel">
          <h3 className="text-sm font-semibold text-[var(--cabinet-ink)]">Лимиты тарифа</h3>
          <p className="mt-1 text-xs text-[var(--cabinet-muted)]">{ru.account.usageHint}</p>
          <div className="mt-4 space-y-1">
            <UsageMeter
              label={ru.account.monitors}
              used={plan.monitors_used}
              limit={plan.monitors_limit}
              unit={ru.account.meterUnitChecks}
              limitDisplay={
                isUnlimitedChecksPlan(plan.plan_id) ? ru.account.checksIndividual : undefined
              }
            />
            <UsageMeter
              label={ru.account.statusPages}
              used={plan.status_pages_used}
              limit={plan.status_pages_limit}
              unit={ru.account.meterUnitPages}
            />
            {plan.racks_limit != null && plan.racks_used != null && (
              <UsageMeter
                label={ru.account.racks}
                used={plan.racks_used}
                limit={plan.racks_limit}
                unit={ru.account.meterUnitRacks}
              />
            )}
            {plan.members_limit != null && plan.members_used != null && (
              <UsageMeter
                label={ru.account.teamMembers}
                used={plan.members_used}
                limit={plan.members_limit}
                unit={ru.account.meterUnitMembers}
              />
            )}
            {plan.agents_limit != null && plan.agents_used != null && (
              <UsageMeter
                label="Агенты"
                used={plan.agents_used}
                limit={plan.agents_limit}
                unit={ru.account.meterUnitAgents}
              />
            )}
            {plan.sms_credits > 0 && (
              <UsageMeter
                label={ru.account.smsCredits}
                used={plan.sms_used}
                limit={plan.sms_credits}
                unit={ru.account.meterUnitSms}
              />
            )}
            <div className="rounded-xl border border-[var(--cabinet-line)] bg-[var(--cabinet-hover)]/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cabinet-muted)]">
                {ru.account.minInterval}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--cabinet-ink)]">
                {plan.interval_min_seconds} с
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="soft-panel">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--cabinet-ink)]">
            <Mail className="h-4 w-4" />
            {ru.account.profile}
          </h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-[var(--cabinet-muted)]">{ru.account.email}</dt>
              <dd className="font-semibold text-[var(--cabinet-ink)]">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-[var(--cabinet-muted)]">{ru.account.organization}</dt>
              <dd className="font-semibold text-[var(--cabinet-ink)]">{org?.name}</dd>
            </div>
            {demoMode && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                {ru.account.demoBilling}
              </p>
            )}
          </dl>
        </div>
        <div className="soft-panel">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--cabinet-ink)]">
            <Gauge className="h-4 w-4" />
            {ru.account.apiAccess}
          </h3>
          <p className="mt-2 text-sm text-[var(--cabinet-muted)]">{ru.account.apiDesc}</p>
          <Link to="/account/api-keys" className="btn-secondary mt-4 w-full">
            {ru.account.manageKeys}
          </Link>
        </div>
      </div>
    </div>
  )
}

function UsageMeter({
  label,
  used,
  limit,
  unit,
  limitDisplay,
}: {
  label: string
  used: number
  limit: number
  unit: string
  limitDisplay?: string
}) {
  const unlimited = limitDisplay != null
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100))
  const left = Math.max(0, limit - used)
  const fillClass = pct >= 90 ? 'bg-down' : pct >= 70 ? 'bg-degraded' : 'bg-[var(--cabinet-accent)]'
  const hint = unlimited
    ? `${used} / ${limitDisplay}`
    : ru.account.metersLeft(left, unit)

  return (
    <div className="mb-3" title={hint}>
      <div className="flex justify-between text-sm">
        <span className="font-medium text-[var(--cabinet-ink)]">{label}</span>
        <span className="text-[var(--cabinet-muted)]">
          {unlimited ? `${used} / ${limitDisplay}` : `${used} / ${limit}`}
        </span>
      </div>
      {!unlimited && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--cabinet-line)]">
          <div
            className={`h-full rounded-full transition-all ${fillClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      <p className="mt-1 text-[11px] text-[var(--cabinet-muted)]">{hint}</p>
    </div>
  )
}
