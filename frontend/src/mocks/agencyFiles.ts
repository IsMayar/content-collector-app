import { fileOperation } from '@/mocks/collection'
import { uid } from '@/mocks/productDb'
import {
  agencyProject,
  apiRoot,
  failure,
  productHandlers,
  registerProductResolver,
  requireRule,
  response,
} from '@/mocks/productHandlers'
import { http, HttpResponse } from 'msw'

const grants = new Map<
  string,
  {
    request: Request
    expires: number
    assetId: string
    projectId: string
    workspaceId: string
  }
>()
registerProductResolver(async (request, path, search, body) => {
  if (path[0] === 'mock-agency-download') {
    const grant = grants.get(search.get('ticket') || '')
    requireRule(
      grant && grant.expires > Date.now(),
      403,
      'URL_EXPIRED',
      'Request a fresh download link.',
    )
    const { record } = agencyProject(
      grant.request,
      grant.workspaceId,
      grant.projectId,
      'read',
    )
    const asset = record.assets[grant.assetId]
    requireRule(
      asset?.state === 'READY' && asset.content,
      404,
      'NOT_FOUND',
      'File unavailable.',
    )
    return new HttpResponse(asset.content, {
      headers: {
        'Content-Type': asset.contentType || 'application/octet-stream',
        'Cache-Control': 'no-store',
      },
    })
  }
  if (
    path[0] !== 'workspaces' ||
    path[2] !== 'projects' ||
    !['assets', 'uploads'].includes(path[4])
  )
    return null
  const [, wid, , pid, , aid, action] = path
  const {
    record: r,
    workspace: w,
    project: scopedProject,
  } = agencyProject(
    request,
    wid,
    pid,
    path[4] === 'uploads' || request.method === 'DELETE' ? 'owner' : 'read',
    path[4] === 'uploads' || request.method === 'DELETE',
  )
  if (path[4] === 'uploads') {
    requireRule(
      ['DRAFT', 'ACTIVE'].includes(r.project.state),
      409,
      'PROJECT_LOCKED',
      'Uploads are paused for this project.',
    )
    const result = fileOperation(
      r,
      pid,
      'uploads',
      aid,
      action,
      request.method,
      body,
    )
    if (result && !aid && request.method === 'POST') {
      const data = (await result.json()) as { assetId: string; putUrl: string }
      const ticket = uid()
      grants.set(ticket, {
        request: new Request(request.url, { headers: request.headers }),
        expires: Date.now() + 15 * 60000,
        assetId: data.assetId,
        projectId: pid,
        workspaceId: wid,
      })
      return response(
        { ...data, putUrl: `${apiRoot}mock-agency-transfer/${ticket}` },
        201,
      )
    }
    return result
  }
  if (aid && request.method === 'GET')
    return fileOperation(r, pid, 'assets', aid, action, 'GET', body)
  const referenced = (id: string) =>
    Object.values(r.answers).some((answer) =>
      JSON.stringify(answer.value).includes(id),
    ) ||
    Object.values(r.revisions)
      .flat()
      .some(
        (revision) =>
          revision.assets.some((asset) => asset.id === id) ||
          JSON.stringify(revision.valueSnapshot).includes(id),
      )
  if (!aid && request.method === 'GET') {
    const page = Number(search.get('page') || 0),
      size = Number(search.get('size') || 25)
    requireRule(
      Number.isInteger(page) &&
        page >= 0 &&
        Number.isInteger(size) &&
        size >= 1 &&
        size <= 100,
      400,
      'VALIDATION_FAILED',
      'Invalid pagination.',
    )
    const term = (search.get('search') || '').toLowerCase(),
      type = search.get('type') || 'all',
      state = search.get('state') || 'all'
    const entries = Object.values(r.assets)
      .filter(
        (asset) =>
          asset.state !== 'DELETED' &&
          asset.originalName.toLowerCase().includes(term) &&
          (state === 'all' || state === asset.state) &&
          (type === 'all' ||
            (type === 'image'
              ? asset.contentType?.startsWith('image/')
              : !asset.contentType?.startsWith('image/'))),
      )
      .sort(
        (a, b) =>
          a.originalName.localeCompare(b.originalName) ||
          a.id.localeCompare(b.id),
      )
      .map(({ content, uploadId, expiresAt, transferred, polls, ...asset }) => {
        void content
        void uploadId
        void expiresAt
        void transferred
        void polls
        return {
          asset,
          itemLabel:
            r.structure
              .flatMap((section) => section.items)
              .find((item) => item.id === asset.itemId)?.label ||
            'Content item',
          canRemove:
            scopedProject.permissions.canManageAccess && !referenced(asset.id),
        }
      })
    return response({
      data: entries.slice(page * size, (page + 1) * size),
      page: { page, size, totalElements: entries.length },
    })
  }
  const a = r.assets[aid]
  requireRule(a && a.state !== 'DELETED', 404, 'NOT_FOUND', 'File unavailable.')
  if (action === 'download' && request.method === 'POST') {
    requireRule(
      a.state === 'READY',
      409,
      'FILE_NOT_READY',
      'This file is not ready.',
    )
    const ticket = uid(),
      expires = Date.now() + 60000
    grants.set(ticket, {
      request: new Request(request.url, { headers: request.headers }),
      expires,
      assetId: aid,
      projectId: pid,
      workspaceId: wid,
    })
    for (const [key, g] of grants)
      if (g.expires < Date.now()) grants.delete(key)
    return response({
      url: `${apiRoot}mock-agency-download?ticket=${ticket}`,
      expiresAt: new Date(expires).toISOString(),
    })
  }
  if (request.method === 'DELETE') {
    requireRule(
      !referenced(aid),
      409,
      'ASSET_IN_USE',
      'Saved answers and submitted files are retained.',
    )
    if (a.state === 'READY') w.usage.storageUsedBytes -= a.retainedBytes
    else if (['RESERVED', 'PROCESSING'].includes(a.state))
      w.usage.storageReservedBytes -= a.retainedBytes
    a.state = 'DELETED'
    a.content = undefined
    return response({ deleted: true })
  }
  return null
})
productHandlers.unshift(
  http.put(
    `${apiRoot}mock-agency-transfer/:ticket`,
    async ({ request, params }) => {
      try {
        const grant = grants.get(String(params.ticket))
        requireRule(
          grant && grant.expires > Date.now(),
          403,
          'URL_EXPIRED',
          'Upload reservation expired.',
        )
        const { record } = agencyProject(
          grant.request,
          grant.workspaceId,
          grant.projectId,
          'owner',
          true,
        )
        requireRule(
          ['DRAFT', 'ACTIVE'].includes(record.project.state),
          409,
          'PROJECT_LOCKED',
          'Project uploads are paused.',
        )
        const a = record.assets[grant.assetId]
        requireRule(
          a?.state === 'RESERVED',
          409,
          'UPLOAD_STATE',
          'Reserve a new upload.',
        )
        const content = await request.blob()
        requireRule(
          content.size === a.sourceBytes,
          422,
          'SIZE_MISMATCH',
          'Transferred size does not match reservation.',
        )
        a.content = content
        a.transferred = true
        return new HttpResponse(null, { status: 200 })
      } catch (e) {
        return failure(e)
      }
    },
  ),
)
