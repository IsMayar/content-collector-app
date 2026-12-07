import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { LiveRevisionReview } from '@/features/review/components/LiveReviewPanel'
import {
  decisionResultSchema,
  clientCommentSchema,
} from '@/features/review/schemas/reviewSchema'
import { apiProblem, errorMessage } from '@/shared/utils/apiError'
const mocks = vi.hoisted(() => ({
  run: vi.fn(),
  selected: '',
  error: '',
  decisions: [] as unknown[],
  comments: [] as unknown[],
}))
const id = '77777777-7777-4777-8777-777777777777',
  revisionId = '88888888-8888-4888-8888-888888888888'
const item = {
  id,
  sectionId: id,
  key: 'intro',
  label: 'Introduction',
  type: 'SHORT_TEXT' as const,
  instructions: '',
  example: '',
  required: true,
  enabled: true,
  validation: {},
  sortOrder: 0,
  version: 4,
  state: 'SUBMITTED' as const,
  currentRevisionId: revisionId,
  visible: true,
}
const revision = {
  revisionId,
  itemId: id,
  itemKey: 'intro',
  revisionNo: 2,
  submittedAt: '2026-11-01T10:00:00Z',
  submittedByContactId: id,
  structureVersion: 1,
  schemaSnapshot: item,
  valueSnapshot: { text: 'Exact immutable submission' },
  assets: [],
}
const result = {
  item: { id, state: 'APPROVED', version: 5 },
  decision: {
    id,
    revisionId,
    decision: 'APPROVE',
    reason: null,
    reviewedAt: '2026-11-01T11:00:00Z',
    reviewerDisplayName: 'Reviewer',
  },
}
vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({
    run: mocks.run,
    pending: false,
    error: mocks.error,
    clear: vi.fn(),
  }),
}))
vi.mock('@/services/api/resourceApi', () => ({
  useData: (path: string) => ({
    data: path.endsWith('/comments')
      ? { data: mocks.comments }
      : path.endsWith('/revisions')
        ? { data: [revision] }
        : { revision, decisions: mocks.decisions },
    isFetching: false,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))
beforeEach(() => {
  mocks.run.mockReset()
  mocks.error = ''
  mocks.decisions = []
  mocks.comments = []
})
function mount(overrides: Partial<typeof item> = {}) {
  return render(
    <LiveRevisionReview
      root="workspaces/test/projects/test"
      item={{ ...item, ...overrides }}
      initialRevision={
        overrides.currentRevisionId === id ? revisionId : undefined
      }
    />,
  )
}
it('requires explicit confirmation and server acknowledgment for an exact approval', async () => {
  let finish!: (value: typeof result) => void
  mocks.run.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  mount()
  expect(screen.getByText('Exact immutable submission')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
  expect(mocks.run).not.toHaveBeenCalled()
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }),
  )
  expect(
    screen.queryByText('Exact submitted revision approved.'),
  ).not.toBeInTheDocument()
  expect(mocks.run.mock.calls[0][1]).toMatchObject({
    revisionId,
    expectedItemVersion: 4,
    decision: 'APPROVE',
  })
  finish(result)
  expect(
    await screen.findByText('Exact submitted revision approved.'),
  ).toBeVisible()
})
it('requires client-visible feedback and retains the same key on uncertain retries', async () => {
  mocks.run.mockResolvedValue(undefined)
  mount()
  await userEvent.click(screen.getByRole('button', { name: 'Request changes' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
  expect(mocks.run).not.toHaveBeenCalled()
  await userEvent.type(
    screen.getByLabelText('Feedback shared with the client'),
    'Please clarify your services.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
  expect(mocks.run).toHaveBeenCalledTimes(2)
  expect(mocks.run.mock.calls[0][3]).toEqual(mocks.run.mock.calls[1][3])
  expect(mocks.run.mock.calls[0][1].reason).toBe(
    'Please clarify your services.',
  )
  expect(
    screen.queryByText(/Changes requested. Your feedback/),
  ).not.toBeInTheDocument()
})
it('does not permit decisions on a historical revision or an approved item', () => {
  const view = mount({ currentRevisionId: id })
  expect(
    screen.queryByRole('button', { name: 'Approve' }),
  ).not.toBeInTheDocument()
  view.unmount()
  mount({ state: 'APPROVED' as typeof item.state })
  expect(
    screen.queryByRole('button', { name: 'Request changes' }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Reopen approved item' }),
  ).toBeEnabled()
})
it('rejects incompatible decision responses rather than claiming success', async () => {
  mocks.run.mockResolvedValue({
    ...result,
    decision: { ...result.decision, revisionId: id },
  })
  mount()
  await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }),
  )
  await waitFor(() =>
    expect(
      screen.getAllByText(/response could not be verified/).length,
    ).toBeGreaterThan(0),
  )
  expect(
    screen.queryByText('Exact submitted revision approved.'),
  ).not.toBeInTheDocument()
})
it('validates review response contracts and preserves safe error recovery', () => {
  expect(decisionResultSchema.safeParse(result).success).toBe(true)
  expect(
    decisionResultSchema.safeParse({
      ...result,
      item: { ...result.item, state: 'DRAFT' },
    }).success,
  ).toBe(false)
  expect(
    errorMessage({ status: 409, data: { code: 'ITEM_VERSION_CONFLICT' } }),
  ).toContain('Refresh the current revision')
  expect(
    apiProblem({ status: 403, data: { code: 'REVIEW_FORBIDDEN' } }).status,
  ).toBe(403)
  expect(
    clientCommentSchema.parse({
      id,
      body: 'Shared',
      authorDisplayName: 'Reviewer',
      createdAt: 'now',
      revisionId,
      visibility: 'INTERNAL',
    }),
  ).not.toHaveProperty('visibility')
})

it('rejects a response whose item state contradicts the confirmed decision', async () => {
  mocks.run.mockResolvedValue({
    ...result,
    item: { ...result.item, state: 'CHANGES_REQUESTED' },
  })
  mount()
  await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }),
  )
  await waitFor(() =>
    expect(
      screen.getAllByText(/response could not be verified/).length,
    ).toBeGreaterThan(0),
  )
  expect(
    screen.queryByText('Exact submitted revision approved.'),
  ).not.toBeInTheDocument()
})

it('requires a reason and server confirmation before reopening an exact approved item', async () => {
  mocks.run.mockResolvedValue({ item: { id, state: 'DRAFT', version: 6 } })
  mount({ state: 'APPROVED' as typeof item.state })
  await userEvent.click(
    screen.getByRole('button', { name: 'Reopen approved item' }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Reopen item' }))
  expect(mocks.run).not.toHaveBeenCalled()
  await userEvent.type(
    screen.getByLabelText('Feedback shared with the client'),
    'Please update your approved answer.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Reopen item' }))
  expect(
    await screen.findByText(
      'Item reopened. Historical approvals remain unchanged.',
    ),
  ).toBeVisible()
  expect(mocks.run.mock.calls[0][0]).toMatch(/\/reopen$/)
  expect(mocks.run.mock.calls[0][1].expectedItemVersion).toBe(4)
})

it('keeps private and client comment drafts separate and sends the selected visibility', async () => {
  const user = userEvent.setup()
  mocks.run.mockResolvedValue({})
  mount()
  const client = screen.getByRole('button', { name: /Client comments/ })
  const internal = screen.getByRole('button', { name: /Internal notes/ })
  expect(
    screen.queryByRole('textbox', { name: 'Comment' }),
  ).not.toBeInTheDocument()
  await user.click(client)
  await user.type(
    screen.getByRole('textbox', { name: 'Comment' }),
    'Client message',
  )
  await user.click(internal)
  expect(internal).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveValue('')
  await user.type(
    screen.getByRole('textbox', { name: 'Comment' }),
    'Private note',
  )
  await user.click(client)
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveValue(
    'Client message',
  )
  await user.click(screen.getByRole('button', { name: 'Add comment' }))
  expect(mocks.run).toHaveBeenLastCalledWith(
    expect.stringMatching(/\/comments$/),
    { body: 'Client message', visibility: 'CLIENT' },
  )
  await user.click(internal)
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveValue(
    'Private note',
  )
  await user.click(screen.getByRole('button', { name: 'Add note' }))
  expect(mocks.run).toHaveBeenLastCalledWith(
    expect.stringMatching(/\/comments$/),
    { body: 'Private note', visibility: 'INTERNAL' },
  )
})

it('hides all decision actions when the reviewer lacks permission', async () => {
  render(
    <LiveRevisionReview
      root="workspaces/test/projects/test"
      item={{ ...item, state: 'APPROVED' }}
      canReview={false}
      canMutate={false}
    />,
  )
  expect(
    screen.queryByRole('button', { name: 'Approve' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Reopen approved item' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('textbox', { name: 'Comment' }),
  ).not.toBeInTheDocument()
  expect(screen.getByText('Approved · read-only')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: /Client comments/ }))
  expect(
    screen.queryByRole('textbox', { name: 'Comment' }),
  ).not.toBeInTheDocument()
})

it('keeps the review compact until a discussion is opened', async () => {
  mount()
  const client = screen.getByRole('button', { name: /Client comments/ })
  expect(client).toHaveAttribute('aria-expanded', 'false')
  expect(
    screen.queryByRole('textbox', { name: 'Comment' }),
  ).not.toBeInTheDocument()
  await userEvent.click(client)
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Comment' }),
    'Draft message',
  )
  await userEvent.click(client)
  expect(
    screen.queryByRole('textbox', { name: 'Comment' }),
  ).not.toBeInTheDocument()
  await userEvent.click(client)
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveValue(
    'Draft message',
  )
})

it('shows requested changes only in client comments, not in the revision card', async () => {
  const reason = 'Please clarify the business headline.'
  mocks.decisions = [
    { ...result.decision, decision: 'REQUEST_CHANGES', reason },
  ]
  mocks.comments = [
    {
      id,
      body: reason,
      visibility: 'CLIENT',
      authorDisplayName: 'Reviewer',
      createdAt: result.decision.reviewedAt,
      revisionId,
    },
  ]
  mount({ state: 'CHANGES_REQUESTED' as typeof item.state })
  expect(screen.queryByText(reason)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Client comments/ }))
  expect(screen.getAllByText(reason)).toHaveLength(1)
  expect(screen.getByText(reason)).toBeVisible()
})

it('retains an authorized comment photo while stripping internal identity fields', () => {
  const photo = 'iVBORw0KGgo='
  const parsed = clientCommentSchema.parse({
    id: '11111111-1111-4111-8111-111111111111',
    body: 'Shared',
    authorDisplayName: 'Reviewer',
    authorPhoto: photo,
    createdAt: 'now',
    revisionId: null,
    visibility: 'INTERNAL',
    authorMemberId: '11111111-1111-4111-8111-111111111111',
  })
  expect(parsed.authorPhoto).toBe(photo)
  expect(parsed).not.toHaveProperty('visibility')
  expect(parsed).not.toHaveProperty('authorMemberId')
})

it('approves and advances only after an exact server-confirmed decision in the workspace', async () => {
  const onDecision = vi.fn()
  mocks.run.mockResolvedValue(result)
  render(
    <LiveRevisionReview
      root="workspaces/test/projects/test"
      item={item}
      workspace
      onDecision={onDecision}
    />,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Approve & next' }))
  await waitFor(() =>
    expect(onDecision).toHaveBeenCalledWith(result.item, true),
  )
  expect(mocks.run.mock.calls[0][1]).toMatchObject({
    revisionId,
    expectedItemVersion: 4,
    decision: 'APPROVE',
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('does not advance after an unverified review response', async () => {
  const onDecision = vi.fn()
  mocks.run.mockResolvedValue({})
  render(
    <LiveRevisionReview
      root="workspaces/test/projects/test"
      item={item}
      workspace
      onDecision={onDecision}
    />,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Approve & next' }))
  await screen.findByText(/response could not be verified/)
  expect(onDecision).not.toHaveBeenCalled()
})

it('requires inline feedback before requesting changes and advancing', async () => {
  const onDecision = vi.fn()
  const changed = {
    ...result,
    item: { ...result.item, state: 'CHANGES_REQUESTED' },
    decision: {
      ...result.decision,
      decision: 'REQUEST_CHANGES',
      reason: 'Clarify the headline.',
    },
  }
  mocks.run.mockResolvedValue(changed)
  render(
    <LiveRevisionReview
      root="workspaces/test/projects/test"
      item={item}
      workspace
      onDecision={onDecision}
    />,
  )
  await userEvent.click(
    screen.getByRole('button', { name: 'Request changes & next' }),
  )
  expect(
    screen.getByRole('button', { name: 'Send feedback & next' }),
  ).toBeDisabled()
  expect(
    screen.getByText('Feedback for the client', { exact: true }),
  ).toBeVisible()
  expect(
    screen.queryByText('Feedback shared with the client', { exact: true }),
  ).not.toBeInTheDocument()
  await userEvent.type(
    screen.getByLabelText('Feedback for the client'),
    'Clarify the headline.',
  )
  await userEvent.click(
    screen.getByRole('button', { name: 'Send feedback & next' }),
  )
  await waitFor(() =>
    expect(onDecision).toHaveBeenCalledWith(changed.item, true),
  )
})
