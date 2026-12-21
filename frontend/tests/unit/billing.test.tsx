import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { BillingPage } from '@/features/billing/pages/BillingPage'
import { WorkspaceBillingNotice } from '@/features/billing/components/WorkspaceBillingNotice'
import { errorMessage } from '@/shared/utils/apiError'
import {
  billingDestination,
  subscriptionResponse,
  usageResponse,
} from '@/features/billing/api/billingApi'

const fake = vi.hoisted(() => ({
  run: vi.fn(),
  owner: true,
  read: vi.fn(),
  usage: vi.fn(),
}))
vi.mock('@/features/billing/api/billingApi', async (original) => ({
  ...(await original<typeof import('@/features/billing/api/billingApi')>()),
  useBillingSubscriptionQuery: fake.read,
  useBillingUsageQuery: fake.usage,
}))
vi.mock('@/shared/hooks/useWorkspace', () => ({
  useWorkspace: () => ({
    id: 'workspace',
    owner: fake.owner,
    base: '/app/w/workspace',
  }),
}))
vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({
    run: fake.run,
    error: '',
    pending: false,
    clear: vi.fn(),
  }),
}))
const subscription = {
  planKey: 'SOLO',
  state: 'TRIALING',
  currentPeriodStart: '2026-11-04T00:00:00Z',
  currentPeriodEnd: '2026-11-18T00:00:00Z',
  cancelAtPeriodEnd: false,
  graceEndsAt: null,
  readOnlyEndsAt: null,
}
beforeEach(() => {
  fake.owner = true
  fake.run.mockReset().mockResolvedValue(undefined)
  fake.read
    .mockReset()
    .mockReturnValue({ data: subscription, refetch: vi.fn() })
  fake.usage.mockReset().mockReturnValue({})
})
it('schedules a paid change only after confirmation and refreshes server state', async () => {
  const refresh = vi.fn()
  fake.read.mockReturnValue({
    data: { ...subscription, state: 'ACTIVE' },
    refetch: refresh,
  })
  fake.run.mockResolvedValue({ state: 'SCHEDULED' })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
  await userEvent.click(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  )
  expect(fake.run).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  await userEvent.click(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Schedule change' }))
  expect(fake.run).toHaveBeenCalledWith(
    'workspaces/workspace/billing/plan-change',
    { planKey: 'AGENCY', effectiveAt: subscription.currentPeriodEnd },
    'POST',
    expect.any(Object),
  )
  expect(refresh).toHaveBeenCalledOnce()
})
it('labels Agency to Solo as a downgrade', async () => {
  const refresh = vi.fn()
  fake.read.mockReturnValue({
    data: { ...subscription, planKey: 'AGENCY', state: 'ACTIVE' },
    refetch: refresh,
  })
  fake.run.mockResolvedValue({ state: 'SCHEDULED' })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  const downgrade = screen.getByRole('button', { name: 'Downgrade to Solo' })
  expect(downgrade).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
  await userEvent.click(downgrade)
  await userEvent.click(screen.getByRole('button', { name: 'Schedule change' }))
  expect(fake.run).toHaveBeenCalledWith(
    'workspaces/workspace/billing/plan-change',
    { planKey: 'SOLO', effectiveAt: subscription.currentPeriodEnd },
    'POST',
    expect.any(Object),
  )
  expect(refresh).toHaveBeenCalledOnce()
})
it.each(['PAST_DUE', 'READ_ONLY', 'SUSPENDED'])(
  'recognizes Solo as the current plan and prevents new checkout in %s',
  (state) => {
    fake.read.mockReturnValue({
      data: {
        ...subscription,
        state,
        graceEndsAt: '2026-12-23T00:00:00Z',
      },
      refetch: vi.fn(),
    })
    render(
      <MemoryRouter>
        <BillingPage />
      </MemoryRouter>,
    )
    const solo = screen.getByRole('button', { name: 'Current plan' })
    const agency = screen.getByRole('button', { name: 'Upgrade to Agency' })
    expect(solo).toBeDisabled()
    expect(agency).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Upgrade to Solo' }),
    ).not.toBeInTheDocument()
    expect(fake.run).not.toHaveBeenCalled()
  },
)
it('recognizes Agency as the current plan when past due and disables downgrade', () => {
  fake.read.mockReturnValue({
    data: { ...subscription, planKey: 'AGENCY', state: 'PAST_DUE' },
    refetch: vi.fn(),
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Downgrade to Solo' }),
  ).toBeDisabled()
})
it('disables plan actions until the subscription is loaded', () => {
  fake.read.mockReturnValue({ data: undefined, isLoading: true })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Upgrade to Solo' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  ).toBeDisabled()
})
it('retries a pending provider confirmation without creating a new checkout', async () => {
  const refresh = vi.fn()
  fake.read.mockReturnValue({
    data: {
      ...subscription,
      state: 'ACTIVE',
      pendingChange: {
        planKey: 'AGENCY',
        effectiveAt: subscription.currentPeriodEnd,
        state: 'REQUESTED',
      },
    },
    refetch: refresh,
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  ).toBeDisabled()
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry confirmation' }),
  )
  expect(fake.run).toHaveBeenCalledWith(
    'workspaces/workspace/billing/plan-change/retry',
    {},
    'POST',
  )
  expect(refresh).not.toHaveBeenCalled()
  fake.run.mockResolvedValue({ state: 'SCHEDULED' })
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry confirmation' }),
  )
  expect(refresh).toHaveBeenCalledOnce()
})
it('shows permanent Free without a paid portal or expiry', () => {
  fake.read.mockReturnValue({
    data: {
      ...subscription,
      planKey: 'FREE',
      state: 'FREE',
      currentPeriodStart: null,
      currentPeriodEnd: null,
    },
    refetch: vi.fn(),
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(
    screen.getByText('Free forever · No credit card required'),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Upgrade to Solo' })).toBeEnabled()
  expect(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  ).toBeEnabled()
  expect(
    screen.queryByRole('button', { name: /Manage in hosted billing portal/ }),
  ).not.toBeInTheDocument()
  expect(
    subscriptionResponse.safeParse({
      subscription: {
        ...subscription,
        planKey: 'FREE',
        state: 'FREE',
        currentPeriodStart: null,
        currentPeriodEnd: null,
      },
      entitlements: { planKey: 'FREE', seats: 1 },
    }).success,
  ).toBe(true)
})
it('disables paid checkout in Free-only mode', async () => {
  vi.stubEnv('VITE_PAID_PLANS_ENABLED', 'false')
  try {
    fake.read.mockReturnValue({
      data: { ...subscription, planKey: 'FREE', state: 'FREE' },
      refetch: vi.fn(),
    })
    render(
      <MemoryRouter initialEntries={['/billing?plan=solo']}>
        <BillingPage />
      </MemoryRouter>,
    )
    for (const plan of ['Solo', 'Agency']) {
      const action = screen.getByRole('button', {
        name: plan + ' — Coming soon',
      })
      expect(action).toBeDisabled()
      await userEvent.click(action)
    }
    expect(fake.run).not.toHaveBeenCalled()
    expect(screen.queryByText(/You selected/)).not.toBeInTheDocument()
  } finally {
    vi.unstubAllEnvs()
  }
})
it('validates the original wrapped subscription contract', () => {
  expect(
    subscriptionResponse.safeParse({
      subscription,
      entitlements: { planKey: 'SOLO', seats: 1 },
    }).success,
  ).toBe(true)
  expect(
    subscriptionResponse.safeParse({
      subscription: { ...subscription, planKey: 'AGENCY' },
      entitlements: { planKey: 'AGENCY', seats: null },
    }).success,
  ).toBe(true)
  expect(subscriptionResponse.safeParse(subscription).success).toBe(false)
  expect(
    subscriptionResponse.safeParse({
      subscription: { ...subscription, state: 'PAID' },
      entitlements: {},
    }).success,
  ).toBe(false)
})
it('restricts hosted destinations to the exact HTTPS payment provider hosts', () => {
  for (const host of ['checkout.stripe.com', 'billing.stripe.com'])
    expect(billingDestination(`https://${host}/session`)).toBeTruthy()
  for (const url of [
    'javascript:alert(1)',
    'https://checkout.stripe.com.evil.test/',
    'https://evil.test/',
    'http://checkout.stripe.com/',
    'https://user@billing.stripe.com/',
    'https://billing.stripe.com:8443/',
    '/app/w/test/billing?hosted=demo',
  ])
    expect(billingDestination(url)).toBeNull()
})
it('does not activate a plan from return parameters or request T33 usage on billing', () => {
  render(
    <MemoryRouter
      initialEntries={['/billing?view=status&plan=AGENCY&success=true']}
    >
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getAllByText('trialing').length).toBeGreaterThan(0)
  expect(fake.run).not.toHaveBeenCalled()
  expect(fake.usage).toHaveBeenCalledWith('workspace', {
    skip: true,
  })
})
it('keeps a stable in-memory checkout retry key and sends only the selected plan', async () => {
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  const button = screen.getByRole('button', { name: 'Upgrade to Solo' })
  await userEvent.click(button)
  await userEvent.click(button)
  expect(fake.run).toHaveBeenCalledTimes(2)
  const first = fake.run.mock.calls[0]
  expect(first.slice(0, 3)).toEqual([
    'workspaces/workspace/billing/checkout',
    { planKey: 'SOLO' },
    'POST',
  ])
  expect(first[3]['Idempotency-Key']).toBe(
    fake.run.mock.calls[1][3]['Idempotency-Key'],
  )
})
it('shows invalid hosted destinations as an error instead of navigating', async () => {
  fake.run.mockResolvedValue({ url: 'https://evil.test/session' })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  await userEvent.click(
    screen.getByRole('button', { name: 'Manage subscription' }),
  )
  expect(screen.getByText(/invalid billing destination/)).toBeInTheDocument()
})
it('keeps owner-only billing controls unavailable to members', () => {
  fake.owner = false
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByText('Owner access required')).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Upgrade to Solo' }),
  ).not.toBeInTheDocument()
  expect(fake.read).toHaveBeenCalledWith(
    'workspace',
    expect.objectContaining({ skip: true }),
  )
})

const usage = {
  periodStart: '2026-11-04T00:00:00Z',
  periodEnd: '2026-12-04T00:00:00Z',
  storageUsedBytes: 1000,
  storageReservedBytes: 1000,
  storageLimitBytes: 2000,
  aiDraftsUsed: 0,
  aiDraftAllowance: 0,
  aiDraftsReserved: 0,
  smsSegmentsUsed: 2,
  smsSegmentAllowance: 25,
  smsSegmentsReserved: 1,
  seatsUsed: 1,
  seatsReserved: 1,
  seatsLimit: 2,
  aiPeriodStart: '2026-11-01T00:00:00Z',
  aiPeriodEnd: '2026-12-01T00:00:00Z',
}
it('validates the usage envelope and rejects negative counters', () => {
  expect(usageResponse.safeParse({ usage }).success).toBe(true)
  expect(usageResponse.safeParse(usage).success).toBe(false)
  expect(
    usageResponse.safeParse({ usage: { ...usage, seatsReserved: -1 } }).success,
  ).toBe(false)
})
it('shows unlimited Agency seats without a finite quota meter', () => {
  const unlimited = { ...usage, seatsUsed: 8, seatsLimit: null }
  expect(usageResponse.safeParse({ usage: unlimited }).success).toBe(true)
  fake.read.mockReturnValue({
    data: { ...subscription, planKey: 'AGENCY', state: 'ACTIVE' },
    refetch: vi.fn(),
  })
  fake.usage.mockReturnValue({ data: unlimited })
  render(
    <MemoryRouter initialEntries={['/billing?view=usage']}>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByText('Unlimited', { exact: true })).toBeVisible()
  expect(screen.getByText('8 active + 1 reserved')).toBeVisible()
  expect(
    screen.queryByRole('progressbar', { name: 'Team seats usage' }),
  ).not.toBeInTheDocument()
})
it('discloses visible reservations and hides AI and SMS allowances', () => {
  fake.usage.mockReturnValue({ data: usage })
  render(
    <MemoryRouter initialEntries={['/billing?view=usage']}>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(fake.usage).toHaveBeenCalledWith('workspace', { skip: false })
  expect(
    screen.queryByRole('progressbar', { name: 'AI drafts usage' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText('AI drafts')).not.toBeInTheDocument()
  expect(screen.queryByText(/SMS segments/i)).not.toBeInTheDocument()
  expect(screen.getByText(/1 active \+ 1 reserved/)).toBeInTheDocument()
  expect(screen.queryByText(/2 used \+ 1 reserved/)).not.toBeInTheDocument()
  expect(screen.getAllByText(/Limit reached/)).toHaveLength(2)
  expect(
    screen.queryByText(/AI resets on the UTC calendar month/),
  ).not.toBeInTheDocument()
})
it('shows renewal failure policy without requiring a click', () => {
  fake.read.mockReturnValue({
    data: { ...subscription, state: 'ACTIVE' },
    refetch: vi.fn(),
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  const heading = screen.getByText('What if a renewal payment fails?')
  expect(heading).toBeVisible()
  expect(heading.closest('details')).toBeNull()
  expect(
    screen.getByText(/Editing remains available for at least 7 days/),
  ).toBeVisible()
})

it('explains grace using the server state and deadline', () => {
  fake.read.mockReturnValue({
    data: {
      ...subscription,
      state: 'PAST_DUE',
      graceEndsAt: '2026-11-11T00:00:00Z',
    },
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(
    screen.getByText(
      /Payment needs attention. Editing remains available until/,
    ),
  ).toBeInTheDocument()
})
it('explains read-only restrictions and the access deadline', () => {
  fake.read.mockReturnValue({
    data: {
      ...subscription,
      state: 'READ_ONLY',
      readOnlyEndsAt: '2026-12-04T00:00:00Z',
    },
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(
    screen.getByText(/Editing, reminders and new invitations are paused/),
  ).toBeInTheDocument()
  expect(
    screen.getByText(/Authorized reads and exports remain available until/),
  ).toBeInTheDocument()
})
it('does not promise read or export access when Stripe sends a future-dated period', () => {
  const futurePeriod = {
    ...subscription,
    state: 'READ_ONLY',
    currentPeriodStart: '2099-01-01T00:00:00Z',
    currentPeriodEnd: '2099-02-01T00:00:00Z',
    readOnlyEndsAt: '2099-03-03T00:00:00Z',
  }
  fake.read.mockReturnValue({
    data: futurePeriod,
    refetch: vi.fn(),
  })
  render(
    <MemoryRouter>
      <BillingPage />
      <WorkspaceBillingNotice workspace="workspace" owner />
    </MemoryRouter>,
  )
  expect(screen.getAllByText(/This subscription period starts/)).toHaveLength(2)
  expect(
    screen.queryByText(/Authorized reads and exports/),
  ).not.toBeInTheDocument()
  expect(screen.getAllByText(/Workspace access is paused/)).toHaveLength(2)
})

it('explains billing-related access denial', () => {
  const expired = { status: 403, data: { code: 'WORKSPACE_ACCESS_EXPIRED' } }
  const forbidden = { status: 403, data: { code: 'ACCESS_DENIED' } }
  expect(errorMessage(expired)).toContain('subscription period')
  expect(errorMessage(forbidden)).toContain('permission')
})

it('explains scheduled cancellation without claiming editing has already stopped', () => {
  fake.read.mockReturnValue({
    data: { ...subscription, state: 'ACTIVE', cancelAtPeriodEnd: true },
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByText(/Cancellation is scheduled for/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Upgrade to Agency' }),
  ).toBeDisabled()
})
it('does not expose billing state notices or make an owner query for a member', () => {
  fake.read.mockReturnValue({ data: { ...subscription, state: 'PAST_DUE' } })
  render(
    <MemoryRouter>
      <WorkspaceBillingNotice workspace="workspace" owner={false} />
    </MemoryRouter>,
  )
  expect(screen.queryByText(/Payment needs attention/)).not.toBeInTheDocument()
  expect(fake.read).toHaveBeenCalledWith(
    'workspace',
    expect.objectContaining({ skip: true }),
  )
})

it('shows precise small storage usage and explains shared workspace storage', async () => {
  fake.usage.mockReturnValue({
    data: {
      ...usage,
      storageUsedBytes: 0,
      storageReservedBytes: 101_100_000,
      storageLimitBytes: 25_000_000_000,
      activeProjects: 5,
      activeProjectLimit: null,
      clientContacts: 3,
      clientContactLimit: null,
    },
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(
    screen.getByRole('progressbar', { name: 'File storage usage' }),
  ).toHaveAttribute('max', '25000000000')
  expect(screen.getByText('0.4%')).toBeInTheDocument()
  expect(screen.getByText('5 in use')).toBeInTheDocument()
  expect(screen.getByText('3 in use')).toBeInTheDocument()
  expect(screen.getByText(/reserved for uploads/)).toBeInTheDocument()
  expect(screen.getByText('How usage limits work')).toBeInTheDocument()
  await userEvent.click(screen.getByText('How usage limits work'))
  expect(
    screen.getByText(/File storage is shared across all projects/),
  ).toBeVisible()
})

it('keeps an upcoming plan change prominent without activating it early', () => {
  fake.read.mockReturnValue({
    data: {
      ...subscription,
      planKey: 'AGENCY',
      state: 'ACTIVE',
      pendingChange: {
        planKey: 'SOLO',
        effectiveAt: '2026-12-23T00:00:00Z',
        state: 'SCHEDULED',
      },
    },
    refetch: vi.fn(),
  })
  render(
    <MemoryRouter>
      <BillingPage />
    </MemoryRouter>,
  )
  expect(screen.getByText('Scheduled plan change')).toBeVisible()
  expect(screen.getByText('Change scheduled')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Downgrade to Solo' }),
  ).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Current plan' })).toBeDisabled()
})
