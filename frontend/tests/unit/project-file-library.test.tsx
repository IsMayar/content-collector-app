import { createAppStore } from '@/app/store/store'
import { ProjectFileLibrary } from '@/features/projects/components/ProjectFileLibrary'
import type { Project } from '@/features/projects/types/project.types'
import { workspaceApi } from '@/services/api/resourceApi'
import { downloadFile } from '@/shared/utils/download'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { server } from './setup'

vi.mock('@/shared/utils/download', () => ({
  downloadFile: vi.fn().mockResolvedValue(undefined),
}))
const root = 'workspaces/workspace/projects/project'
const base = 'http://localhost:5173/api/v1/' + root
const asset = {
  id: '11111111-1111-4111-8111-111111111111',
  itemId: '22222222-2222-4222-8222-222222222222',
  originalName: 'notes.txt',
  contentType: 'text/plain',
  state: 'READY',
  sourceBytes: 12,
  retainedBytes: 12,
  keepOriginal: true,
  availableVariants: ['ORIGINAL'],
  rejectionCode: null,
}
function show() {
  const store = createAppStore()
  const project = { permissions: { canManageAccess: true } } as Project
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ProjectFileLibrary root={root} project={project} />
      </MemoryRouter>
    </Provider>,
  )
  return () => store.dispatch(workspaceApi.util.resetApiState())
}
it('lists backend files and downloads the available document variant', async () => {
  server.use(
    http.get(base + '/assets', () =>
      HttpResponse.json({
        data: [{ asset, itemLabel: 'Documents', canRemove: false }],
        page: { page: 0, size: 25, totalElements: 1 },
      }),
    ),
    http.post(base + `/assets/${asset.id}/download`, async ({ request }) => {
      expect(await request.json()).toEqual({ variant: 'ORIGINAL' })
      expect(request.headers.get('X-XSRF-TOKEN')).toBeTruthy()
      return HttpResponse.json({
        url: 'https://storage.example.test/private-download',
      })
    }),
  )
  const clean = show()
  try {
    await screen.findByText('notes.txt')
    expect(
      screen.queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Download' }))
    await waitFor(() =>
      expect(downloadFile).toHaveBeenCalledWith(
        'https://storage.example.test/private-download',
        'notes.txt',
      ),
    )
  } finally {
    clean()
  }
})
it('keeps the removal confirmation open when the backend reports a saved-file conflict', async () => {
  server.use(
    http.get(base + '/assets', () =>
      HttpResponse.json({
        data: [{ asset, itemLabel: 'Documents', canRemove: true }],
        page: { page: 0, size: 25, totalElements: 1 },
      }),
    ),
    http.delete(base + `/assets/${asset.id}`, () =>
      HttpResponse.json(
        {
          code: 'ASSET_IN_USE',
          detail: 'This file is now used by a saved answer.',
        },
        { status: 409 },
      ),
    ),
  )
  const clean = show()
  try {
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove file' }))
    expect(
      await screen.findAllByText(/This file is now used by a saved answer/),
    ).not.toHaveLength(0)
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.getByText('notes.txt')).toBeVisible()
  } finally {
    clean()
  }
})
