import { useAppSelector } from '@/shared/hooks/useAppStore'
import { agencyApi } from '@/services/api/baseApi'
import { clientApi } from '@/services/api/clientApi'
import { validateProductRead } from '@/services/api/resourceSchemas'
import type { FetchArgs } from '@reduxjs/toolkit/query'
import type { ProjectSummary } from '@/features/projects/types/project.types'
import type { Paged } from '@/shared/types/common.types'

function commandHeaders(args: FetchArgs) {
  const headers = new Headers()
  if (args.headers instanceof Headers)
    args.headers.forEach((value, key) => headers.set(key, value))
  else
    for (const [key, value] of Array.isArray(args.headers)
      ? args.headers
      : Object.entries(args.headers || {}))
      if (key && value !== undefined) headers.set(key, value)
  if (!headers.has('Idempotency-Key'))
    headers.set('Idempotency-Key', crypto.randomUUID())
  return headers
}
const agency = agencyApi.enhanceEndpoints({ addTagTypes: ['Product'] })
const client = clientApi.enhanceEndpoints({ addTagTypes: ['ClientProduct'] })
export const workspaceApi = agency.injectEndpoints({
  endpoints: (build) => ({
    allProjects: build.query<Paged<ProjectSummary>, string>({
      async queryFn(workspace, _api, _extra, baseQuery) {
        const projects = new Map<string, ProjectSummary>()
        let page = 0
        let total: number
        do {
          const path = `workspaces/${workspace}/projects?size=100&page=${page}&sort=title`
          const result = await baseQuery(path)
          if (result.error) return { error: result.error }
          const parsed = validateProductRead(path, result.data)
          if (!parsed.success)
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Invalid project response.',
              },
            }
          const batch = parsed.data as Paged<ProjectSummary>
          if (
            batch.page.page !== page ||
            (batch.data.length === 0 && page * 100 < batch.page.totalElements)
          )
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Projects changed while loading. Retry.',
              },
            }
          batch.data.forEach((project) => projects.set(project.id, project))
          total = batch.page.totalElements
          page++
        } while (page * 100 < total)
        if (projects.size !== total)
          return {
            error: {
              status: 'CUSTOM_ERROR',
              error: 'Projects changed while loading. Retry.',
            },
          }
        return {
          data: {
            data: [...projects.values()],
            page: { page: 0, size: projects.size, totalElements: total },
          },
        }
      },
      providesTags: ['Product'],
    }),
    read: build.query<unknown, string>({
      async queryFn(path, _api, _extra, baseQuery) {
        const result = await baseQuery(path)
        if (result.error) return { error: result.error }
        const parsed = validateProductRead(path, result.data)
        return parsed.success
          ? { data: parsed.data }
          : {
              error: {
                status: 'CUSTOM_ERROR',
                error:
                  'The service returned an incompatible response. Try again or contact your agency.',
              },
            }
      },
      providesTags: ['Product'],
    }),
    command: build.mutation<unknown, FetchArgs>({
      query: (args) => ({
        ...args,
        headers: commandHeaders(args),
      }),
      invalidatesTags: ['Product'],
    }),
  }),
})
export const portalApi = client.injectEndpoints({
  endpoints: (build) => ({
    portalRead: build.query<unknown, string>({
      async queryFn(path, _api, _extra, baseQuery) {
        const result = await baseQuery(path)
        if (result.error) return { error: result.error }
        const parsed = validateProductRead(path, result.data)
        return parsed.success
          ? { data: parsed.data }
          : {
              error: {
                status: 'CUSTOM_ERROR',
                error:
                  'The service returned an incompatible response. Try again or contact your agency.',
              },
            }
      },
      providesTags: ['ClientProduct'],
    }),
    portalCommand: build.mutation<unknown, FetchArgs>({
      query: (args) => ({
        ...args,
        headers: commandHeaders(args),
      }),
      invalidatesTags: ['ClientProduct'],
    }),
  }),
})
export function useData<T>(
  path: string,
  options: { skip?: boolean; pollingInterval?: number } = {},
) {
  const query = workspaceApi.useReadQuery(path, {
    refetchOnMountOrArgChange: true,
    skip: !path || options.skip,
    pollingInterval: options.pollingInterval,
  })
  return { ...query, data: query.data as T | undefined }
}
export function usePortalData<T>(
  path: string,
  options: { skip?: boolean; pollingInterval?: number } = {},
) {
  const blocked = useAppSelector((s) => s.clientAccess.blocked)
  const query = portalApi.usePortalReadQuery(path, {
    refetchOnMountOrArgChange: true,
    skip: !path || options.skip || (blocked && path.startsWith('client/')),
    pollingInterval: options.pollingInterval,
  })
  return { ...query, data: query.currentData as T | undefined }
}
