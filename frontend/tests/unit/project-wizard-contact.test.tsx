import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { CreateProjectPage } from '@/features/projects/pages/CreateProjectPage'

type CommandBody = { clientId?: string }

const fake = vi.hoisted(() => ({
  clients: [] as Array<{
    id: string
    businessName: string
    contactName: string | null
    email: string | null
  }>,
  run: vi.fn(),
}))

vi.mock('@/config/env', () => ({
  env: { mocksEnabled: false },
}))

vi.mock('@/shared/hooks/useWorkspace', () => ({
  useWorkspace: () => ({
    id: 'w-id',
    base: '/app/w/w-id',
    owner: true,
  }),
}))

vi.mock('@/services/api/resourceApi', () => ({
  useData: (path: string) => {
    if (path === 'workspaces/w-id')
      return { data: { entitlements: { canWrite: true } } }
    if (path === 'workspaces/w-id/clients')
      return { data: { data: fake.clients } }
    if (path === 'workspaces/w-id/templates')
      return {
        data: {
          data: [
            {
              versionId: 'tpl-1',
              title: 'Dentist website',
              projectType: 'WEBSITE',
              industry: 'Dental',
              version: 1,
            },
          ],
        },
      }
    if (path.endsWith('/template-versions/tpl-1'))
      return {
        data: {
          definition: {
            sections: [{ key: 'home', title: 'Home' }],
          },
        },
      }
    return { data: undefined }
  },
}))

vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({ run: fake.run, pending: false, error: '' }),
}))

vi.mock('@/features/templates/components/TemplateSymbol', () => ({
  TemplateSymbol: () => null,
}))

beforeEach(() => {
  fake.clients = []
  fake.run.mockReset()
  fake.run.mockImplementation(async (url: string, body?: CommandBody) => {
    if (url === 'workspaces/w-id/clients') {
      return { client: { id: 'new-customer' } }
    }
    if (url === 'workspaces/w-id/projects') {
      return {
        project: { id: 'project-1', clientId: body?.clientId, version: 0 },
      }
    }
    if (url === 'workspaces/w-id/projects/project-1/contacts') {
      return { contact: { id: 'contact-1' } }
    }
    if (url.endsWith('/publish')) return { projectState: 'ACTIVE' }
    if (url.endsWith('/invite')) return { jobId: 'invitation-1' }
    throw new Error(`Unexpected API call: ${url}`)
  })
})

function wizard() {
  render(
    <MemoryRouter initialEntries={['/app/w/w-id/projects/new?template=tpl-1']}>
      <Routes>
        <Route
          path="/app/w/w-id/projects/new"
          element={<CreateProjectPage />}
        />
        <Route
          path="/app/w/w-id/projects/:projectId"
          element={<p>Project opened</p>}
        />
      </Routes>
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByLabelText('Project name'), {
    target: { value: 'Dentist site' },
  })
  fireEvent.change(screen.getByLabelText('Due date'), {
    target: { value: '2026-12-15' },
  })
}

it('seeds a new customer contact without sending an invitation', async () => {
  wizard()
  fireEvent.click(screen.getByRole('radio', { name: /Add a new customer/i }))
  fireEvent.change(screen.getByLabelText('Business name'), {
    target: { value: 'Sample Dental' },
  })
  fireEvent.change(screen.getByLabelText('Contact name'), {
    target: { value: 'Sam Test' },
  })
  fireEvent.change(screen.getByLabelText('Customer email'), {
    target: { value: 'sam@example.test' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  expect(
    screen.getByText(/primary customer contact is saved automatically/i),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }))

  await screen.findByText('Project opened')
  expect(fake.run.mock.calls.map((call) => call[0])).toEqual([
    'workspaces/w-id/clients',
    'workspaces/w-id/projects',
    'workspaces/w-id/projects/project-1/contacts',
  ])
  expect(fake.run.mock.calls[2][1]).toEqual({
    clientId: 'new-customer',
    name: 'Sam Test',
    email: 'sam@example.test',
    accessExpiresAt: expect.any(String),
  })
  expect(
    fake.run.mock.calls.some((call) => /\/publish$|\/invite$/.test(call[0])),
  ).toBe(false)
})

it('seeds an existing customer contact without duplicate entry', async () => {
  fake.clients = [
    {
      id: 'existing',
      businessName: 'Original Dental',
      contactName: 'Jane',
      email: 'jane@example.test',
    },
  ]
  wizard()
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), {
    target: { value: 'existing' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))

  await screen.findByText('Project opened')
  expect(fake.run.mock.calls.map((call) => call[0])).toEqual([
    'workspaces/w-id/projects',
    'workspaces/w-id/projects/project-1/contacts',
  ])
  expect(fake.run.mock.calls[1][1]).toEqual({
    clientId: 'existing',
    name: 'Jane',
    email: 'jane@example.test',
    accessExpiresAt: expect.any(String),
  })
})

it('keeps draft creation available when the customer has no email', async () => {
  fake.clients = [
    {
      id: 'existing',
      businessName: 'Original Dental',
      contactName: 'Jane',
      email: null,
    },
  ]
  wizard()
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), {
    target: { value: 'existing' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  expect(
    screen.getByText(
      /Add a contact with an email in Client access before publishing/,
    ),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save as draft' }))

  await screen.findByText('Project opened')
  expect(fake.run).toHaveBeenCalledTimes(1)
})

it('preserves project-access recovery if contact creation fails', async () => {
  fake.clients = [
    {
      id: 'existing',
      businessName: 'Original Dental',
      contactName: 'Jane',
      email: 'jane@example.test',
    },
  ]
  fake.run.mockImplementation(async (url: string, body?: CommandBody) => {
    if (url.endsWith('/contacts')) return undefined
    if (url.endsWith('/projects')) {
      return {
        project: { id: 'project-1', clientId: body?.clientId, version: 0 },
      }
    }
    throw new Error(`Unexpected API call: ${url}`)
  })
  wizard()
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), {
    target: { value: 'existing' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  fireEvent.click(screen.getByRole('button', { name: 'Create project' }))

  await waitFor(() =>
    expect(screen.getByText('Your project was created')).toBeInTheDocument(),
  )
  expect(
    screen.getByRole('link', { name: 'Open project access' }),
  ).toHaveAttribute('href', '/app/w/w-id/projects/project-1?tab=access')
  expect(fake.run).toHaveBeenCalledTimes(2)
})
it('publishes before sending one invitation to the seeded customer contact', async () => {
  fake.clients = [
    {
      id: 'existing',
      businessName: 'Original Dental',
      contactName: 'Jane',
      email: 'jane@example.test',
    },
  ]
  wizard()
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), {
    target: { value: 'existing' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  fireEvent.click(
    screen.getByLabelText('Send client invitation after creating project'),
  )
  fireEvent.click(
    screen.getByRole('button', { name: 'Create project and send invitation' }),
  )
  await waitFor(() =>
    expect(screen.getByText('Project opened')).toBeInTheDocument(),
  )
  expect(fake.run.mock.calls.map((call) => call[0])).toEqual([
    'workspaces/w-id/projects',
    'workspaces/w-id/projects/project-1/contacts',
    'workspaces/w-id/projects/project-1/publish',
    'workspaces/w-id/projects/project-1/contacts/contact-1/invite',
  ])
  expect(fake.run.mock.calls[2][1]).toEqual({ expectedVersion: 0 })
})
it('keeps the created project recoverable and sends no invitation when publication fails', async () => {
  fake.clients = [
    {
      id: 'existing',
      businessName: 'Original Dental',
      contactName: 'Jane',
      email: 'jane@example.test',
    },
  ]
  const normalRun = fake.run.getMockImplementation()!
  fake.run.mockImplementation((url: string, ...args: unknown[]) =>
    url.endsWith('/publish')
      ? Promise.resolve(undefined)
      : normalRun(url, ...args),
  )
  wizard()
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), {
    target: { value: 'existing' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
  fireEvent.click(
    screen.getByLabelText('Send client invitation after creating project'),
  )
  fireEvent.click(
    screen.getByRole('button', { name: 'Create project and send invitation' }),
  )
  await waitFor(() =>
    expect(
      screen.getByRole('link', { name: 'Open project access' }),
    ).toBeVisible(),
  )
  expect(
    fake.run.mock.calls.filter((call) => call[0].endsWith('/projects')),
  ).toHaveLength(1)
  expect(
    fake.run.mock.calls.filter((call) => call[0].endsWith('/contacts')),
  ).toHaveLength(1)
  expect(fake.run.mock.calls.some((call) => call[0].endsWith('/invite'))).toBe(
    false,
  )
})
