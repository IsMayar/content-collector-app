import { createAppStore } from '@/app/store/store'
import { workspaceApi } from '@/services/api/resourceApi'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from './setup'

function project(index: number) {
  return {
    id: `project-${index}`,
    workspaceId: 'workspace',
    title: `Project ${index}`,
    clientBusinessName: 'Synthetic customer',
    projectType: 'WEBSITE',
    state: 'ACTIVE',
    dueDate: '2027-01-01',
    timezone: 'UTC',
    updatedAt: '2026-11-30T00:00:00Z',
    progress: {
      requiredTotal: 1,
      submittedRequired: 1,
      approvedRequired: 0,
      clientActionRequired: 0,
      optionalApproved: 0,
    },
  }
}
it('loads all authorized project pages for dashboard and Insights totals', async () => {
  const pages: number[] = []
  server.use(
    http.get(
      'http://localhost:5173/api/v1/workspaces/workspace/projects',
      ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'))
        pages.push(page)
        return HttpResponse.json({
          data:
            page === 0
              ? Array.from({ length: 100 }, (_, i) => project(i))
              : [project(100)],
          page: { page, size: 100, totalElements: 101 },
        })
      },
    ),
  )
  const store = createAppStore()
  try {
    const result = await store
      .dispatch(workspaceApi.endpoints.allProjects.initiate('workspace'))
      .unwrap()
    expect(result.data).toHaveLength(101)
    expect(
      result.data.reduce((sum, p) => sum + p.progress.requiredTotal, 0),
    ).toBe(101)
    expect(pages).toEqual([0, 1])
  } finally {
    store.dispatch(workspaceApi.util.resetApiState())
  }
})
it('reports a later-page failure without returning misleading partial totals', async () => {
  server.use(
    http.get(
      'http://localhost:5173/api/v1/workspaces/workspace/projects',
      ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'))
        return page === 0
          ? HttpResponse.json({
              data: Array.from({ length: 100 }, (_, i) => project(i)),
              page: { page: 0, size: 100, totalElements: 101 },
            })
          : HttpResponse.json({ code: 'UNAVAILABLE' }, { status: 503 })
      },
    ),
  )
  const store = createAppStore()
  try {
    const result = await store.dispatch(
      workspaceApi.endpoints.allProjects.initiate('workspace'),
    )
    expect(result.isError).toBe(true)
    expect(result.data).toBeUndefined()
  } finally {
    store.dispatch(workspaceApi.util.resetApiState())
  }
})
