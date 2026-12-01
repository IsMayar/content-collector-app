import {
  billingDestination,
  useBillingSubscriptionQuery,
  useBillingUsageQuery,
} from '@/features/billing/api/billingApi'
import { SubscriptionNotice } from '@/features/billing/components/SubscriptionNotice'
import { Notice } from '@/shared/components/Feedback'
import { Empty, ErrorNotice } from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { formatBytes, percent } from '@/shared/utils/domain'
import { errorMessage } from '@/shared/utils/apiError'
import { env } from '@/config/env'
import { useNavigate, useSearchParams } from 'react-router'
import { useRef, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  Info,
  Layers,
  Tag,
} from 'lucide-react'
import '@/features/settings/pages/SettingsPage.css'

type QuotaMeterProps = {
  label: string
  count: number
  limit: number | null
  description: string
  limitLabel: string
}

function QuotaMeter({
  label,
  count,
  limit,
  description,
  limitLabel,
}: QuotaMeterProps) {
  const ratio = limit !== null && limit > 0 ? percent(count, limit) : 0
  const preciseRatio =
    limit !== null && limit > 0 ? (count / limit) * 100 : 0
  const usageLabel =
    preciseRatio > 0 && preciseRatio < 1
      ? `${Math.max(0.1, Math.round(preciseRatio * 10) / 10)}%`
      : `${ratio}%`

  return (
    <div className="settings-quota min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
        <span className="text-xs font-semibold tabular-nums text-slate-500">
          {limit === null
            ? `${count} in use`
            : limit === 0
              ? 'Not included'
              : usageLabel}
        </span>
      </div>

      {limit !== null && limit > 0 ? (
        <progress
          className="mt-3 block h-2 w-full overflow-hidden rounded-full accent-blue-600"
          value={Math.min(count, limit)}
          max={limit}
          aria-label={`${label} usage`}
        />
      ) : limit === null ? (
        <div className="mt-3 border-t border-slate-200 pt-3 text-xs font-medium text-slate-500">
          No plan limit
        </div>
      ) : (
        <div
          className="mt-3 h-2 rounded-full bg-slate-200"
          aria-hidden="true"
        />
      )}

      <p className="mt-2 break-words text-xs leading-5 text-slate-600">
        {description}
        {limit !== null && ` · Limit ${limitLabel}`}
      </p>

      {limit === 0 && (
        <p className="mt-1 text-xs leading-5 text-slate-600">
          No allowance is included in your current plan.
        </p>
      )}

      {limit !== null && limit > 0 && count >= limit && (
        <p className="mt-1 text-xs font-medium text-amber-700">
          Limit reached. New reservations are paused.
        </p>
      )}
    </div>
  )
}

const planOptions = [
  {
    key: 'SOLO',
    title: 'Solo',
    price: 7,
    features: [
      '10 active projects · 50 client contacts',
      '1 workspace seat',
      '5 GB included storage',
    ],
  },
  {
    key: 'AGENCY',
    title: 'Agency',
    price: 19,
    features: [
      'Unlimited active projects and client contacts',
      '5 workspace seats',
      '25 GB included storage',
    ],
  },
] as const

const primaryButton =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50'

const currentPlanButton =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600 disabled:cursor-default'

type PlanSelection = { planKey: 'FREE' | 'SOLO' | 'AGENCY'; state: string }

function planActionLabel(
  current: PlanSelection | undefined,
  plan: (typeof planOptions)[number],
) {
  if (
    current?.planKey === plan.key &&
    ['ACTIVE', 'PAST_DUE', 'READ_ONLY', 'SUSPENDED'].includes(current.state)
  )
    return 'Current plan'
  if (
    current?.planKey === 'AGENCY' &&
    plan.key === 'SOLO' &&
    ['ACTIVE', 'PAST_DUE', 'READ_ONLY', 'SUSPENDED'].includes(current.state)
  )
    return 'Downgrade to Solo'
  return `Upgrade to ${plan.title}`
}

export function BillingPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate()
  const checkoutKeys = useRef<Record<string, string>>({})
  const [redirectError, setRedirectError] = useState('')
  const { id, owner } = useWorkspace()
  const [params] = useSearchParams()

  const subscription = useBillingSubscriptionQuery(id, {
    skip: !owner,
    pollingInterval: params.get('view') === 'status' ? 5000 : 0,
    refetchOnFocus: true,
  })

  const usage = useBillingUsageQuery(id, {
    // The status-only view should not request private resource counters.
    skip: !owner || params.get('view') === 'status',
  })

  const command = useCommand()

  function hosted(url: string) {
    const target = billingDestination(
      url,
      window.location.origin,
      env.mocksEnabled,
    )

    if (!target) {
      setRedirectError(
        'The service returned an invalid billing destination. Please contact support.',
      )
      return
    }

    if (target.origin === window.location.origin) {
      navigate(target.pathname + target.search)
    } else {
      window.location.assign(target.href)
    }
  }

  if (!owner) {
    return (
      <Empty
        title="Owner access required"
        description="Billing is managed by your workspace owner."
      />
    )
  }

  const current = subscription.data

  const planName =
    current?.planKey === 'SOLO'
      ? 'Solo'
      : current?.planKey === 'AGENCY'
        ? 'Agency'
        : current?.planKey === 'FREE'
          ? 'Free'
          : 'Loading…'

  const illustrativePrice =
    current?.planKey === 'SOLO'
      ? 7
      : current?.planKey === 'AGENCY'
        ? 19
        : current?.planKey === 'FREE'
          ? 0
          : null

  return (
    <div className="settings-billing min-w-0 space-y-3 text-[#0A1A2F]">
      {!embedded && (
        <header className="settings-page-header">
          <h1 className="settings-page-title">Billing &amp; usage</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your website-content plan, billing, and workspace usage.
          </p>
        </header>
      )}

      <SubscriptionNotice subscription={current} />

      {subscription.isLoading && (
        <p role="status" className="text-sm text-slate-500">
          Loading subscription details…
        </p>
      )}

      {params.get('hosted') === 'demo' && (
        <Notice>
          Mock hosted billing return. No payment was collected and no
          subscription was changed.
        </Notice>
      )}

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <section
          className="settings-card min-w-0 rounded-xl border border-slate-200 bg-white p-4"
          aria-labelledby="current-plan-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="settings-section-heading">
              <span className="settings-icon">
                <Layers size={18} aria-hidden="true" />
              </span>
              <h2 id="current-plan-heading">Current plan</h2>
            </div>

            {current && (
              <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                {current.state.replaceAll('_', ' ')}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-2xl font-semibold text-[#0A1A2F]">{planName}</p>

            {illustrativePrice !== null && (
              <p className="text-xl font-semibold tabular-nums text-[#0A1A2F]">
                ${illustrativePrice}
                <span className="ml-1 text-sm font-normal text-slate-500">
                  / month
                </span>
              </p>
            )}
          </div>

          <p className="mt-2 max-w-md text-xs leading-5 text-slate-500">
            Catalog rate shown. Your billing provider confirms the amount
            charged and any scheduled changes.
          </p>

          {usage.data && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              {usage.data.seatsLimit} team seats ·{' '}
              {usage.data.activeProjectLimit === null
                ? 'Unlimited active projects'
                : `${usage.data.activeProjectLimit ?? '—'} active projects`}
            </p>
          )}
        </section>

        <section
          className="settings-card min-w-0 rounded-xl border border-slate-200 bg-white p-4"
          aria-labelledby="subscription-heading"
        >
          <div className="settings-section-heading">
            <span className="settings-icon">
              <CalendarDays size={18} aria-hidden="true" />
            </span>
            <h2 id="subscription-heading">Subscription</h2>
          </div>

          {current && (
            <div className="mt-4 flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <CalendarDays size={18} aria-hidden="true" />
              </span>

              <div>
                <p className="text-xs text-slate-500">
                  {current.state === 'TRIALING'
                    ? 'Existing trial ends'
                    : current.state === 'FREE'
                      ? 'No expiration'
                      : 'Current billing period ends'}
                </p>

                <p className="mt-1 text-base font-semibold text-slate-900">
                  {current.currentPeriodEnd
                    ? new Date(current.currentPeriodEnd).toLocaleDateString()
                    : 'Free forever · No credit card required'}
                </p>

                {current.cancelAtPeriodEnd && (
                  <p className="mt-1 text-xs text-amber-700">
                    Cancellation scheduled at period end.
                  </p>
                )}
              </div>
            </div>
          )}

          {current?.state !== 'FREE' && (
            <details className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5">
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                What if a renewal payment fails?
              </summary>
              <p className="mt-2 text-xs leading-5 text-slate-600">
                Editing remains available for at least 7 days and through the
                paid billing period, whichever is later. Read-only access then
                lasts up to 30 days. Permitted reads and exports remain
                available during that period.
              </p>
            </details>
          )}

          {current?.state !== 'FREE' && (
            <button
              type="button"
              className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={command.pending}
              onClick={async () => {
                setRedirectError('')
                const result = await command.run<{ url: string }>(
                  `workspaces/${id}/billing/portal`,
                  {},
                  'POST',
                  {
                    'Idempotency-Key': (checkoutKeys.current[`${id}:portal`] ??=
                      crypto.randomUUID()),
                  },
                )
                if (result) hosted(result.url)
              }}
            >
              Manage subscription
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </section>
      </div>

        {current?.pendingChange && (
          <div
            role="status"
            className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900"
          >
            <p className="font-semibold">
              {current.pendingChange.state === 'SCHEDULED'
                ? 'Scheduled plan change'
                : 'Plan change awaiting confirmation'}
            </p>
            <p className="mt-1">
              {current.pendingChange.planKey === 'SOLO' ? 'Solo' : 'Agency'}{' '}
              from{' '}
              {new Date(current.pendingChange.effectiveAt).toLocaleDateString()}.
              Your current plan remains in place until the provider confirms
              the change.
            </p>
            {current.planKey === 'AGENCY' &&
              current.pendingChange.planKey === 'SOLO' && (
                <p className="mt-2 text-xs">
                  Agency features remain available during your paid period.
                  After confirmed renewal, teammate access pauses and Solo usage
                  limits apply. Existing content is preserved.
                </p>
              )}
            {current.pendingChange.state === 'REQUESTED' && (
              <button
                type="button"
                className="button-secondary mt-3"
                disabled={command.pending}
                onClick={async () => {
                  const result = await command.run(
                    `workspaces/${id}/billing/plan-change/retry`,
                    {},
                    'POST',
                  )
                  if (result) await subscription.refetch()
                }}
              >
                Retry confirmation
              </button>
            )}
          </div>
        )}

      <section
        className="settings-card min-w-0 rounded-xl border border-slate-200 bg-white p-4"
        aria-labelledby="billing-usage-heading"
      >
        <div className="settings-section-heading mb-3">
          <span className="settings-icon">
            <BarChart3 size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="billing-usage-heading">Resource usage</h2>
            <p className="mt-1 text-xs text-slate-500">
              Your current allowances and consumption.
            </p>
          </div>
        </div>

        {usage.isLoading && (
          <p role="status" className="text-sm text-slate-500">
            Loading usage…
          </p>
        )}

        <ErrorNotice error={usage.error ? errorMessage(usage.error) : ''} />

        {usage.data && (
          <div className="settings-usage-grid">
            {usage.data.activeProjects !== undefined &&
              usage.data.activeProjectLimit !== undefined && (
                <QuotaMeter
                  label="Active projects"
                  count={usage.data.activeProjects}
                  limit={usage.data.activeProjectLimit}
                  description={`${usage.data.activeProjects} draft, active, or paused projects`}
                  limitLabel={
                    usage.data.activeProjectLimit === null
                      ? 'Unlimited'
                      : String(usage.data.activeProjectLimit)
                  }
                />
              )}
            {usage.data.clientContacts !== undefined &&
              usage.data.clientContactLimit !== undefined && (
                <QuotaMeter
                  label="Client contacts"
                  count={usage.data.clientContacts}
                  limit={usage.data.clientContactLimit}
                  description={`${usage.data.clientContacts} active or reserved contacts`}
                  limitLabel={
                    usage.data.clientContactLimit === null
                      ? 'Unlimited'
                      : String(usage.data.clientContactLimit)
                  }
                />
              )}
            <QuotaMeter
              label="File storage"
              count={
                usage.data.storageUsedBytes + usage.data.storageReservedBytes
              }
              limit={usage.data.storageLimitBytes}
              description={`${formatBytes(
                usage.data.storageUsedBytes,
              )} stored + ${formatBytes(
                usage.data.storageReservedBytes,
              )} reserved for uploads`}
              limitLabel={formatBytes(usage.data.storageLimitBytes)}
            />

            <QuotaMeter
              label="Team seats"
              count={usage.data.seatsUsed + usage.data.seatsReserved}
              limit={usage.data.seatsLimit}
              description={`${usage.data.seatsUsed} active + ${usage.data.seatsReserved} reserved`}
              limitLabel={String(usage.data.seatsLimit)}
            />
          </div>
        )}

        <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
            <Info size={17} className="shrink-0 text-blue-600" aria-hidden="true" />
            How usage limits work
          </summary>
          <p className="mt-3 text-xs leading-5 text-slate-600">
            File storage is shared across all projects in this workspace.
            Reserved storage is set aside for pending uploads; it is not the
            same as already stored files. Invitations can temporarily reserve
            team seats, but clients do not use team seats.
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            Reaching a quota does not block manual text collection or
            permitted reads and exports.
          </p>
          {usage.data && (
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Usage period:{' '}
              {new Date(usage.data.periodStart).toLocaleDateString()}–
              {new Date(usage.data.periodEnd).toLocaleDateString()}.
            </p>
          )}
        </details>
      </section>

      <section
        className="settings-card min-w-0 rounded-xl border border-slate-200 bg-white p-4"
        aria-labelledby="compare-plans-heading"
      >
        <div className="settings-section-heading mb-3">
          <span className="settings-icon">
            <Tag size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="compare-plans-heading">Compare plans</h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose the right capacity for your website projects and team.
              Free remains available with its included limits.
            </p>
          </div>
        </div>

        {current && ['PAST_DUE', 'READ_ONLY'].includes(current.state) && (
          <p className="mb-4 text-sm text-amber-800">
            Resolve the overdue payment in the hosted billing portal before
            changing plans.
          </p>
        )}
        {current?.state === 'SUSPENDED' && (
          <p className="mb-4 text-sm text-amber-800">
            Contact support to restore this subscription before changing plans.
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {planOptions.map((plan) => (
            <article
              key={plan.key}
              className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-slate-50/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {plan.title}
                </h3>

                {current?.planKey === plan.key ? (
                  <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
                    Current plan
                  </span>
                ) : current?.pendingChange?.planKey === plan.key ? (
                  <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                    Change scheduled
                  </span>
                ) : null}
              </div>

              <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0A1A2F]">
                ${plan.price}
                <span className="ml-1 text-sm font-normal text-slate-500">
                  / month
                </span>
              </p>

              <ul className="my-3 flex-1 space-y-2 border-t border-slate-200 pt-3">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-sm leading-5 text-slate-700"
                  >
                    <Check
                      size={16}
                      className="mt-0.5 shrink-0 text-blue-600"
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                className={`${
                  planActionLabel(current, plan) === 'Current plan'
                    ? currentPlanButton
                    : primaryButton
                } w-full`}
                aria-label={planActionLabel(current, plan)}
                disabled={
                  !current ||
                  command.pending ||
                  !!current.pendingChange ||
                  !['FREE', 'TRIALING', 'ACTIVE'].includes(current.state) ||
                  (current.state === 'ACTIVE' &&
                    (current.planKey === plan.key || current.cancelAtPeriodEnd))
                }
                onClick={async () => {
                  if (
                    current?.state === 'ACTIVE' &&
                    current.planKey !== 'FREE' &&
                    current.currentPeriodEnd
                  ) {
                    if (
                      !window.confirm(
                        `Schedule ${plan.title} at $${plan.price}/month from ${new Date(current.currentPeriodEnd).toLocaleDateString()}? Your current paid plan continues until then.`,
                      )
                    )
                      return
                    const result = await command.run(
                      `workspaces/${id}/billing/plan-change`,
                      {
                        planKey: plan.key,
                        effectiveAt: current.currentPeriodEnd,
                      },
                      'POST',
                      {
                        'Idempotency-Key': (checkoutKeys.current[
                          `${id}:change:${plan.key}:${current.currentPeriodEnd}`
                        ] ??= crypto.randomUUID()),
                      },
                    )
                    if (result) await subscription.refetch()
                    return
                  }
                  const result = await command.run<{ url: string }>(
                    `workspaces/${id}/billing/checkout`,
                    { planKey: plan.key },
                    'POST',
                    {
                      'Idempotency-Key': (checkoutKeys.current[
                        `${id}:${plan.key}`
                      ] ??= crypto.randomUUID()),
                    },
                  )

                  if (result) hosted(result.url)
                }}
              >
                {planActionLabel(current, plan)}
                {planActionLabel(current, plan) === 'Current plan' ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <ArrowRight size={16} aria-hidden="true" />
                )}
              </button>
            </article>
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Storage is included in each plan and shared across the workspace.
          Paid plan changes take effect after your billing provider confirms
          them.
        </p>
      </section>

      <ErrorNotice error={command.error} />
      <ErrorNotice
        error={
          redirectError ||
          (subscription.error ? errorMessage(subscription.error) : '')
        }
      />
    </div>
  )
}
