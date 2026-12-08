import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { OwnershipPanel } from '@/features/workspace/components/OwnershipPanel'
import { TeamPage } from '@/features/workspace/pages/TeamPage'
const fake = vi.hoisted(() => ({
  owner: true,
  seatLimit: null as number | null,
  activeSeats: 2,
  run: vi.fn(),
  dispatch: vi.fn(),
  clear: vi.fn(),
  pendingInvites: [] as Array<{
    id: string
    email: string
    state: 'PENDING'
    expiresAt: string
  }>,
}))
vi.mock('@/features/branding/brandImageApi', () => ({
  brandImageApi: { useReadBrandImageQuery: () => ({ currentData: undefined }) },
  memberPhotoPath: () => 'branding/workspaces/w/members/member/photo',
}))
vi.mock('@/shared/hooks/useWorkspace', () => ({
  useWorkspace: () => ({ id: 'w', owner: fake.owner }),
}))
vi.mock('@/shared/hooks/useAppStore', () => ({
  useAppDispatch: () => fake.dispatch,
}))
vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({
    run: fake.run,
    clear: fake.clear,
    pending: false,
    error: '',
  }),
}))
vi.mock('@/services/api/resourceApi', () => ({
  useData: (path: string) => {
    const params = new URLSearchParams(path.split('?')[1])
    const invitePage = Number(params.get('invitePage') || 0)
    return {
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: path.split('?')[0].endsWith('/members')
        ? {
            data: [
              {
                id: 'owner',
                role: 'OWNER',
                state: 'ACTIVE',
                user: { displayName: 'Alex', email: 'alex@example.test' },
              },
              {
                id: 'member',
                role: 'MEMBER',
                state: 'ACTIVE',
                user: { displayName: 'Sam', email: 'sam@example.test' },
              },
            ],
            pendingInvites: fake.pendingInvites.slice(
              invitePage * 25,
              (invitePage + 1) * 25,
            ),
            invitationPage: {
              page: invitePage,
              size: 25,
              totalElements: fake.pendingInvites.length,
            },
            seatUsage: {
              limit: fake.seatLimit,
              active: fake.activeSeats,
              reserved: fake.pendingInvites.length,
            },
          }
        : path.includes('/projects?')
          ? { data: [], page: { totalElements: 0 } }
          : path.split('?')[0].endsWith('/team-invitation-recovery')
            ? { data: [] }
            : { entitlements: { seats: fake.seatLimit } },
    }
  },
}))
beforeEach(() => {
  fake.owner = true
  fake.seatLimit = null
  fake.activeSeats = 2
  fake.pendingInvites = []
  fake.clear.mockReset()
  fake.run.mockReset().mockResolvedValue(undefined)
})
function show() {
  render(
    <MemoryRouter>
      <TeamPage />
    </MemoryRouter>,
  )
}
it('retains ownership password and confirmation before mutation', async () => {
  const user = userEvent.setup()
  render(<OwnershipPanel />)
  expect(
    screen.getByRole('region', { name: 'Workspace ownership' }),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Transfer ownership' }))
  await user.selectOptions(screen.getByLabelText('New owner'), 'member')
  await user.type(
    screen.getByLabelText('Confirm your password'),
    'local-fixture-password',
  )
  await user.click(
    screen.getByRole('button', { name: 'Transfer workspace ownership' }),
  )
  expect(fake.run).not.toHaveBeenCalled()
  const dialog = screen.getByRole('dialog', {
    name: 'Transfer workspace ownership?',
  })
  await user.click(
    within(dialog).getByRole('button', { name: 'Transfer ownership' }),
  )
  expect(fake.run).toHaveBeenCalledWith(
    'workspaces/w/ownership-transfer',
    { targetMemberId: 'member', currentPassword: 'local-fixture-password' },
    'POST',
    { 'Idempotency-Key': expect.any(String) },
  )
})
it('preserves the invitation form and member removal confirmation', async () => {
  const user = userEvent.setup()
  show()
  await user.click(screen.getByRole('button', { name: /Invite member/ }))
  const invite = screen.getByRole('dialog', { name: 'Invite team member' })
  expect(within(invite).getByLabelText('Teammate email')).toBeInTheDocument()
  await user.click(within(invite).getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Remove access' }))
  expect(
    screen.getByRole('dialog', { name: 'Remove team member?' }),
  ).toBeInTheDocument()
  expect(fake.run).not.toHaveBeenCalled()
})
it('denies member management and ownership controls to non-owners', () => {
  fake.owner = false
  show()
  expect(screen.getByText('Owner access required')).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'Workspace ownership' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: /Invite member/ }),
  ).not.toBeInTheDocument()
})

it('does not resend a pending team invitation and explains how to resolve it', async () => {
  fake.pendingInvites = [
    {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'ali1234@gmail.com',
      state: 'PENDING',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  ]
  const user = userEvent.setup()
  show()
  await user.click(screen.getByRole('button', { name: /Invite member/ }))
  const dialog = screen.getByRole('dialog', { name: 'Invite team member' })
  await user.type(
    within(dialog).getByLabelText('Teammate email'),
    'ali1234@gmail.com',
  )
  await user.click(
    within(dialog).getByRole('button', { name: 'Send invitation' }),
  )
  expect(fake.run).not.toHaveBeenCalled()
  expect(within(dialog).getByRole('alert')).toHaveTextContent('already pending')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(
    screen.getByRole('button', { name: 'Revoke invitation' }),
  ).toBeVisible()
})

it('allows Agency invitations after the former five-seat cap', async () => {
  fake.activeSeats = 8
  show()
  expect(screen.getByText('Unlimited seats', { exact: true })).toBeVisible()
  expect(
    screen.queryByRole('progressbar', { name: 'Workspace seats' }),
  ).not.toBeInTheDocument()
  const invite = screen.getByRole('button', { name: /Invite member/ })
  expect(invite).toBeEnabled()
  await userEvent.click(invite)
  expect(
    screen.getByRole('dialog', { name: 'Invite team member' }),
  ).toBeVisible()
})

it('continues blocking invitations when a finite seat limit is reached', () => {
  fake.seatLimit = 1
  fake.activeSeats = 1
  show()
  expect(screen.getByRole('button', { name: /Invite member/ })).toBeDisabled()
  expect(
    screen.getByRole('progressbar', { name: 'Workspace seats' }),
  ).toHaveAttribute('max', '1')
})

it('pages pending invitations without losing the total reserved seats', async () => {
  fake.pendingInvites = Array.from({ length: 28 }, (_, i) => ({
    id: String(i),
    email: `pending-${i}@example.test`,
    state: 'PENDING',
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  }))
  show()
  expect(screen.getByText('2 active · 28 pending')).toBeVisible()
  expect(
    screen.getAllByRole('button', { name: 'Revoke invitation' }),
  ).toHaveLength(25)
  await userEvent.click(
    screen.getByRole('button', { name: 'Next invitations' }),
  )
  expect(screen.getByText('pending-27@example.test')).toBeVisible()
  expect(
    screen.getAllByRole('button', { name: 'Revoke invitation' }),
  ).toHaveLength(3)
  expect(screen.getByText('2 active · 28 pending')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Next invitations' }),
  ).toBeDisabled()
})
