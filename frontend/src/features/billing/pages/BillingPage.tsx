import {
  paidPlan,
  paidPlansEnabled,
  planName as selectedPlanName,
} from '@/features/auth/utils/planIntent'
import {
  billingDestination,
  useBillingSubscriptionQuery,
  useBillingUsageQuery,
} from '@/features/billing/api/billingApi'
import { publicPlans } from '@/features/public/publicPlans'
import { SubscriptionNotice } from '@/features/billing/components/SubscriptionNotice'
import { ConfirmDialog } from '@/shared/components/Feedback'
import { Empty, ErrorNotice } from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { formatBytes, percent } from '@/shared/utils/domain'
import { errorMessage } from '@/shared/utils/apiError'
import { useSearchParams } from 'react-router'
import { useRef, useState } from 'react'
import { ArrowRight, BarChart3, Check, Info, Layers, Tag } from 'lucide-react'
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
  const preciseRatio = limit !== null && limit > 0 ? (count / limit) * 100 : 0
  const usageLabel =
    preciseRatio > 0 && preciseRatio < 1
      ? `${Math.max(0.1, Math.round(preciseRatio * 10) / 10)}%`
      : `${ratio}%`

  return (
    <div className="settings-quota min-w-0">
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
        <div className="mt-1 text-xs font-medium text-slate-500">Unlimited</div>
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
          Limit reached. Adding more is unavailable until capacity is freed.
        </p>
      )}
    </div>
  )
}

const planOptions = [
  {
    key: 'SOLO',
    title: publicPlans[1][0],
    price: Number(publicPlans[1][1]),
    features: publicPlans[1].slice(3),
  },
  {
    key: 'AGENCY',
    title: publicPlans[2][0],
    price: Number(publicPlans[2][1]),
    features: publicPlans[2].slice(3),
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
  const checkoutKeys = useRef<Record<string, string>>({})
  const [redirectError, setRedirectError] = useState('')
  const [planChange, setPlanChange] = useState<{
    plan: (typeof planOptions)[number]
    effectiveAt: string
    fromPlan: string
  } | null>(null)
  const { id, owner } = useWorkspace()
  const [params] = useSearchParams()
  const paidEnabled = paidPlansEnabled()
  const selectedPlan = paidPlan(params.get('plan'))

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
    const target = billingDestination(url)

    if (!target) {
      setRedirectError(
        'The service returned an invalid billing destination. Please contact support.',
      )
      return
    }

    window.location.assign(target.href)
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
      ? planOptions[0].price
      : current?.planKey === 'AGENCY'
        ? planOptions[1].price
        : current?.planKey === 'FREE'
          ? Number(publicPlans[0][1])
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

      {selectedPlan && current?.planKey === 'FREE' && (
        <p
          role="status"
          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
        >
          You selected {selectedPlanName(selectedPlan)}. Review the plan below
          and choose whether to upgrade. Your current plan remains Free until
          payment is confirmed.
        </p>
      )}
      <SubscriptionNotice subscription={current} />

      {subscription.isLoading && (
        <p role="status" className="text-sm text-slate-500">
          Loading subscription details…
        </p>
      )}

      <div className="settings-subscription-summary settings-card">
        <section
          className="settings-subscription-main min-w-0"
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
              <span
                className={`settings-billing-status billing-${current.state.toLowerCase()}`}
              >
                {current.state.toLowerCase().replaceAll('_', ' ')}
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
            Plan price. Your billing provider confirms the actual charge.
          </p>

          {usage.data && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              {usage.data.seatsLimit === null
                ? 'Unlimited team seats'
                : `${usage.data.seatsLimit} team seats`}{' '}
              ·{' '}
              {usage.data.activeProjectLimit === null
                ? 'Unlimited active projects'
                : `${usage.data.activeProjectLimit ?? '—'} active projects`}
            </p>
          )}
        </section>

        <section
          className="settings-subscription-details min-w-0"
          aria-labelledby="subscription-heading"
        >
          <h2 id="subscription-heading">Billing details</h2>

          {current && (
            <div className="mt-4 flex items-start gap-3">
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
                    : current.state === 'FREE'
                      ? 'Free forever · No credit card required'
                      : 'Billing date unavailable'}
                </p>

                {current.cancelAtPeriodEnd && (
                  <p className="mt-1 text-xs text-amber-700">
                    Cancellation scheduled at period end.
                  </p>
                )}
              </div>
            </div>
          )}

          {current && current.state !== 'FREE' && (
            <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-3">
              <p className="text-xs font-semibold text-slate-800">
                What if a renewal payment fails?
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-600">
                Editing remains available for at least 7 days and through the
                paid billing period, whichever is later. Read-only access then
                lasts up to 30 days. Permitted reads and exports remain
                available during that period.
              </p>
            </div>
          )}

          {current && current.state !== 'FREE' && (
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
            {current.pendingChange.planKey === 'SOLO' ? 'Solo' : 'Agency'} from{' '}
            {new Date(current.pendingChange.effectiveAt).toLocaleDateString()}.
            Your current plan remains in place until the provider confirms the
            change.
          </p>
          {current.planKey === 'AGENCY' &&
            current.pendingChange.planKey === 'SOLO' && (
              <p className="mt-2 text-xs">
                Agency features remain available during your paid period. After
                confirmed renewal, teammate access pauses and Solo usage limits
                apply. Existing content is preserved.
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

      {params.get('view') !== 'status' && (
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
                Track projects, clients, team seats and file storage.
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
                limitLabel={usage.data.seatsLimit?.toString() ?? 'Unlimited'}
              />
            </div>
          )}

          <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
              <Info
                size={17}
                className="shrink-0 text-blue-600"
                aria-hidden="true"
              />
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
      )}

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
              {paidEnabled
                ? 'Choose the right capacity for your website projects and team. Free remains available with its included limits.'
                : 'Free is available now. Solo and Agency are coming soon.'}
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
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <article className="settings-plan-option">
            <h3 className="font-semibold">Free</h3>
            <p className="mt-2 text-2xl font-semibold">$0</p>
            <ul className="my-3 flex-1 space-y-2 border-t border-slate-200 pt-3">
              {publicPlans[0].slice(3).map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm">
                  <Check
                    size={16}
                    className="mt-0.5 shrink-0 text-blue-600"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-3 text-xs text-slate-500">
              {current?.planKey === 'FREE'
                ? 'Your current plan'
                : 'Manage cancellation from your subscription.'}
            </p>
          </article>
          {planOptions.map((plan) => (
            <article key={plan.key} className="settings-plan-option">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {plan.title}
                </h3>

                {current?.pendingChange?.planKey === plan.key ? (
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
                aria-label={
                  paidEnabled
                    ? planActionLabel(current, plan)
                    : plan.title + ' — Coming soon'
                }
                disabled={
                  !paidEnabled ||
                  !current ||
                  command.pending ||
                  !!current.pendingChange ||
                  !['FREE', 'TRIALING', 'ACTIVE'].includes(current.state) ||
                  (current.state === 'ACTIVE' && !current.currentPeriodEnd) ||
                  (current.state === 'ACTIVE' &&
                    (current.planKey === plan.key || current.cancelAtPeriodEnd))
                }
                onClick={async () => {
                  if (!paidEnabled) return
                  if (
                    current?.state === 'ACTIVE' &&
                    current.planKey !== 'FREE' &&
                    current.currentPeriodEnd
                  ) {
                    command.clear()
                    setPlanChange({
                      plan,
                      effectiveAt: current.currentPeriodEnd,
                      fromPlan: current.planKey,
                    })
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
                {paidEnabled ? planActionLabel(current, plan) : 'Coming soon'}
                {paidEnabled &&
                  (planActionLabel(current, plan) === 'Current plan' ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <ArrowRight size={16} aria-hidden="true" />
                  ))}
              </button>
            </article>
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Storage is shared across the workspace.{' '}
          {paidEnabled
            ? 'Paid plan changes take effect after your billing provider confirms them.'
            : 'Paid checkout is not available yet.'}
        </p>
      </section>

      <ConfirmDialog
        open={!!planChange}
        title="Schedule plan change?"
        description={
          <>
            <p>
              Switch to {planChange?.plan.title} at ${planChange?.plan.price}
              /month on{' '}
              {planChange
                ? new Date(planChange.effectiveAt).toLocaleDateString()
                : 'the next billing date'}
              . Your current paid plan continues until then.
            </p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel="Schedule change"
        neutral
        pending={command.pending}
        onCancel={() => setPlanChange(null)}
        onConfirm={() =>
          void (async () => {
            if (
              !paidEnabled ||
              !planChange ||
              current?.state !== 'ACTIVE' ||
              current.currentPeriodEnd !== planChange.effectiveAt ||
              current.planKey !== planChange.fromPlan ||
              current.pendingChange ||
              current.cancelAtPeriodEnd
            ) {
              setPlanChange(null)
              setRedirectError(
                'Billing details changed. Review the plan again.',
              )
              return
            }
            const result = await command.run(
              `workspaces/${id}/billing/plan-change`,
              {
                planKey: planChange.plan.key,
                effectiveAt: planChange.effectiveAt,
              },
              'POST',
              {
                'Idempotency-Key': (checkoutKeys.current[
                  `${id}:change:${planChange.plan.key}:${planChange.effectiveAt}`
                ] ??= crypto.randomUUID()),
              },
            )
            if (result) {
              setPlanChange(null)
              await subscription.refetch()
            }
          })()
        }
      />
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
