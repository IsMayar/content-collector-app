import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { CollectionPortal } from '@/features/client/components/CollectionPortal'
import { TypedValue } from '@/features/client/components/TypedValue'
import { collectionSchema } from '@/features/client/schemas/collectionSchema'
import {
  clearPendingClientUploads,
  setPendingClientUploads,
} from '@/features/client/hooks/pendingClientUploads'

const mocks = vi.hoisted(() => ({
  interaction: vi.fn(),
  run: vi.fn(),
  read: vi.fn(),
}))

vi.mock('@/features/client/api/clientAnswersApi', () => ({
  useLazyReadDraftQuery: () => [mocks.read],
}))

vi.mock('@/features/client/hooks/useInteraction', () => ({
  useInteraction: () => mocks.interaction,
}))
vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({ run: mocks.run, error: '', pending: false }),
}))
vi.mock('@/shared/components/Modal', () => ({
  Modal: ({ title, children }: { title: string; children: ReactNode }) => (
    <div role="dialog" aria-label={title}>
      {children}
    </div>
  ),
}))

vi.mock('@/features/client/components/ClientDraftField', () => ({
  ClientDraftField: ({ item }: { item: { label: string } }) => (
    <div>{item.label}</div>
  ),
}))
vi.mock('@/features/client/components/UnsavedDraftRecovery', () => ({
  UnsavedDraftRecovery: () => null,
}))
vi.mock('@/features/client/components/ClientPreferences', () => ({
  ClientPreferences: () => null,
}))
vi.mock('@/features/client/components/UploadQueue', () => ({
  UploadQueue: () => null,
}))

const id = '77777777-7777-4777-8777-777777777777'
const item = {
  id,
  key: 'intro',
  label: 'Introduction',
  type: 'LONG_TEXT' as const,
  instructions: '',
  example: '',
  required: true,
  enabled: true,
  validation: {},
  visible: true,
  version: 3,
  state: 'NOT_STARTED',
  canEdit: true,
  assets: [],
  answer: null,
  comments: [],
}

it('shows progress and sections without the missing-answer warning', () => {
  const data = collectionSchema.parse({
    collection: true,
    project: {
      id,
      title: 'Synthetic project',
      projectType: 'WEBSITE',
      state: 'ACTIVE',
      dueDate: '2026-12-01',
      structureVersion: 2,
      agencyDisplayName: 'Synthetic agency',
      aiEnabled: false,
    },
    sections: [{ id, key: 'home', title: 'Home', items: [item] }],
    capabilities: { canRespond: true, canUpload: false, canSubmit: true },
    progress: {
      requiredTotal: 1,
      submittedRequired: 0,
      approvedRequired: 0,
      clientActionRequired: 1,
      optionalApproved: 0,
    },
  })
  const { container } = render(
    <MemoryRouter>
      <CollectionPortal data={data} onRefresh={vi.fn()} />
    </MemoryRouter>,
  )
  expect(
    screen.getByRole('heading', { name: 'Synthetic project' }),
  ).toBeVisible()
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '0')
  expect(
    screen.getByRole('navigation', { name: 'Requested sections' }),
  ).toBeVisible()
  expect(container.querySelector('.client-readiness')).toBeNull()
  expect(
    screen.queryByText(/required answers without saved content/),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Reminder preferences' }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Leave project' })).toBeVisible()
  expect(screen.queryByLabelText('Project options')).not.toBeInTheDocument()
})

it('formats selected lines as plain text through the existing answer callback', () => {
  const onChange = vi.fn()
  render(
    <TypedValue
      item={item}
      value={{ text: 'First\nSecond' }}
      onChange={onChange}
      disabled={false}
      compact
      root="client/projects/example"
    />,
  )
  const input = screen.getByRole('textbox', {
    name: 'Introduction',
  }) as HTMLTextAreaElement
  input.setSelectionRange(0, input.value.length)
  fireEvent.click(screen.getByRole('button', { name: 'Bulleted list' }))
  expect(onChange).toHaveBeenCalledWith({ text: '• First\n• Second' })
})

it('does not expose text formatting for locked answers', () => {
  render(
    <TypedValue
      item={item}
      value={{ text: 'Approved content' }}
      onChange={vi.fn()}
      disabled
      compact
      root="client/projects/example"
    />,
  )
  expect(screen.getByRole('textbox', { name: 'Introduction' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Bulleted list' })).toBeNull()
})

function sectionFixture() {
  const other = '88888888-8888-4888-8888-888888888888'
  return collectionSchema.parse({
    collection: true,
    project: {
      id,
      title: 'Section test',
      projectType: 'WEBSITE',
      state: 'ACTIVE',
      dueDate: '2026-12-01',
      structureVersion: 2,
      agencyDisplayName: 'Synthetic agency',
      aiEnabled: false,
    },
    sections: [
      {
        id,
        key: 'home',
        title: 'Home',
        items: [
          {
            ...item,
            state: 'DRAFT',
            answer: {
              itemId: id,
              value: { text: 'First answer' },
              version: 1,
              savedAt: '2026-11-30T12:00:00Z',
            },
          },
          {
            ...item,
            id: other,
            key: 'headline',
            label: 'Headline',
            state: 'DRAFT',
            answer: {
              itemId: other,
              value: { text: 'Second answer' },
              version: 1,
              savedAt: '2026-11-30T12:00:00Z',
            },
          },
        ],
      },
      { id: other, key: 'contact', title: 'Contact', items: [] },
    ],
    capabilities: { canRespond: true, canUpload: false, canSubmit: true },
    progress: {
      requiredTotal: 2,
      submittedRequired: 0,
      approvedRequired: 0,
      clientActionRequired: 2,
      optionalApproved: 0,
    },
  })
}

it('reviews saved answers before submitting and reports partial confirmation', async () => {
  mocks.run.mockReset()
  mocks.read.mockReset()
  const data = sectionFixture()
  for (const question of data.sections[0].items) {
    mocks.read.mockReturnValueOnce({
      unwrap: async () => ({ answer: question.answer }),
    })
  }
  mocks.run
    .mockResolvedValueOnce({
      revisionId: id,
      revisionNo: 1,
      itemVersion: 4,
      state: 'SUBMITTED',
    })
    .mockResolvedValueOnce(undefined)
  const refresh = vi.fn()
  render(
    <MemoryRouter>
      <CollectionPortal data={data} onRefresh={refresh} />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Review section' }))
  await screen.findByRole('dialog', { name: 'Review section' })
  expect(screen.getByText('First answer')).toBeVisible()
  expect(screen.getByText('Second answer')).toBeVisible()
  expect(mocks.run).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Submit section' }))
  await screen.findByText(/1 answer\(s\) confirmed submitted/)
  expect(mocks.run).toHaveBeenCalledTimes(2)
  expect(mocks.run.mock.calls[0][1]).toEqual({
    expectedAnswerVersion: 1,
    expectedStructureVersion: 2,
  })
  expect(refresh).toHaveBeenCalledOnce()
})

it('navigates between sections without a question accordion', async () => {
  render(
    <MemoryRouter>
      <CollectionPortal data={sectionFixture()} onRefresh={vi.fn()} />
    </MemoryRouter>,
  )
  expect(screen.getByText('Introduction')).toBeVisible()
  expect(screen.getByText('Headline')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Next section' }))
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Contact' })).toBeVisible(),
  )
  expect(screen.getByText('Introduction')).not.toBeVisible()
})

it('blocks section review while local uploads are pending', async () => {
  const tracker = Symbol('test')
  setPendingClientUploads(tracker, 'client/projects/' + id, true)
  try {
    render(
      <MemoryRouter>
        <CollectionPortal data={sectionFixture()} onRefresh={vi.fn()} />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Review section' }))
    expect(
      await screen.findByText(/Wait until your files finish uploading/),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  } finally {
    clearPendingClientUploads(tracker)
  }
})
