import { env } from '@/config/env'
import type { AiDraftJob } from '@/features/ai/types/ai.types'
import { clientProject } from '@/mocks/collection'
import { mockState } from '@/mocks/handlers'
import { now, productDb, touch, uid } from '@/mocks/productDb'
import {
  agencyActor,
  agencyProject,
  checkVersion,
  itemIn,
  registerProductResolver,
  requireRule,
  response,
} from '@/mocks/productHandlers'
import { progressFor } from '@/shared/utils/domain'

const jobs = new Map<
  string,
  AiDraftJob & { projectId: string; polls: number }
>()
const digestPreferences = new Map<
  string,
  { enabled: boolean; version: number }
>()
const shares = new Map<
  string,
  {
    projectId: string
    token: string
    readToken: string
    expiresAt: number
    revoked: boolean
    origins: string[]
    alias: string
  }
>()
registerProductResolver((request, path, _search, body) => {
  const [domain, wid, resource, pid, area, id] = path
  const method = request.method
  if (
    domain === 'workspaces' &&
    resource === 'analytics' &&
    pid === 'templates' &&
    method === 'GET'
  ) {
    agencyActor(request, wid, true)
    return response({ data: [] })
  }
  if (domain === 'demo' && wid === 'scenario') {
    requireRule(env.development || env.test, 404, 'NOT_FOUND', 'Unavailable.')
    const scenario = String(body.scenario)
    requireRule(
      [
        'normal',
        'empty',
        'list-failure',
        'quota',
        'read-only',
        'ai-failure',
        'export-failure',
        'conflict',
        'expired-client',
        'grace',
        'limit-reached',
      ].includes(scenario),
      422,
      'VALIDATION',
      'Unknown scenario.',
    )
    productDb.scenario = scenario
    for (const w of Object.values(productDb.workspaces)) {
      w.entitlements.canWrite = scenario !== 'read-only'
      w.workspace.state = scenario === 'read-only' ? 'READ_ONLY' : 'ACTIVE'
      w.subscription.state =
        scenario === 'read-only'
          ? 'READ_ONLY'
          : scenario === 'grace'
            ? 'PAST_DUE'
            : w.entitlements.planKey === 'FREE'
              ? 'FREE'
              : 'ACTIVE'
      w.subscription.graceEndsAt =
        scenario === 'grace'
          ? new Date(Date.now() + 7 * 864e5).toISOString()
          : null
      w.usage.aiDraftsUsed =
        scenario === 'limit-reached' ? w.usage.aiDraftAllowance : 0
      if (scenario === 'limit-reached')
        w.usage.storageUsedBytes = w.usage.storageLimitBytes
    }
    if (scenario === 'expired-client' && productDb.client)
      productDb.client.expiresAt = 0
    if (scenario === 'conflict')
      for (const r of Object.values(productDb.projects))
        for (const a of Object.values(r.answers)) a.version++
    return response({ scenario })
  }
  if (domain === 'me' && ['profile', 'password'].includes(wid)) {
    const account = mockState.activeEmail
      ? mockState.accounts[mockState.activeEmail]
      : undefined
    requireRule(
      account &&
        request.headers.get('Authorization') === `Bearer ${mockState.token}`,
      401,
      'SESSION_EXPIRED',
      'Sign in again.',
    )
    if (wid === 'profile' && method === 'PATCH') {
      requireRule(
        typeof body.displayName === 'string' &&
          body.displayName.trim().length > 0 &&
          body.displayName.length <= 100,
        422,
        'VALIDATION',
        'Enter your name.',
      )
      account.user.displayName = body.displayName.trim()
      for (const w of Object.values(productDb.workspaces))
        for (const m of w.members)
          if (m.user.id === account.user.id)
            m.user.displayName = account.user.displayName
      return response({ user: account.user })
    }
    if (wid === 'password' && method === 'POST') {
      requireRule(
        account.password === body.currentPassword,
        403,
        'REAUTH_REQUIRED',
        'Your current password is incorrect.',
      )
      requireRule(
        typeof body.newPassword === 'string' &&
          body.newPassword.length >= 12 &&
          body.newPassword.length <= 128,
        422,
        'VALIDATION',
        'Use 12–128 characters.',
      )
      account.password = body.newPassword
      productDb.revokedSessions.add(`${account.user.id}:other`)
      return response({ updated: true })
    }
    return null
  }
  if (domain === 'me' && wid === 'sessions') {
    const account =
      mockState.activeEmail && mockState.accounts[mockState.activeEmail]
    requireRule(
      account &&
        request.headers.get('Authorization') === `Bearer ${mockState.token}`,
      401,
      'SESSION_EXPIRED',
      'Sign in again.',
    )
    if (method === 'GET')
      return response({
        data: [
          {
            id: 'current',
            label: 'This browser',
            current: true,
            createdAt: now(),
            lastSeenAt: now(),
            expiresAt: new Date(Date.now() + 8 * 36e5).toISOString(),
          },
          {
            id: 'other',
            label: 'Demo other device',
            current: false,
            createdAt: now(),
            lastSeenAt: now(),
            expiresAt: new Date(Date.now() + 36e5).toISOString(),
          },
        ].filter(
          (s) => !productDb.revokedSessions.has(`${account.user.id}:${s.id}`),
        ),
      })
    requireRule(
      resource !== 'current',
      409,
      'CURRENT_SESSION',
      'Use Sign out for your current session.',
    )
    productDb.revokedSessions.add(`${account.user.id}:${resource}`)
    return response({ revoked: true })
  }
  if (domain === 'status-shares') {
    const share = shares.get(wid === 'exchange' ? String(body.shareId) : wid)
    requireRule(
      share && !share.revoked && share.expiresAt > Date.now(),
      410,
      'SHARE_UNAVAILABLE',
      'This status share has expired or was revoked.',
    )
    if (wid === 'exchange' && method === 'POST') {
      requireRule(
        body.token === share.token,
        403,
        'INVALID_TOKEN',
        'Invalid share token.',
      )
      return response({ readToken: share.readToken })
    }
    requireRule(
      request.headers.get('X-Status-Token') === share.readToken,
      403,
      'INVALID_TOKEN',
      'Status access required.',
    )
    const r = productDb.projects[share.projectId]
    const counts = progressFor(r.structure, r.answers)
    return response({
      alias: share.alias,
      approved: counts.approvedRequired,
      submitted: counts.submittedRequired,
      requiredTotal: counts.requiredTotal,
      updatedAt: r.project.updatedAt,
    })
  }

  if (domain === 'client' && wid === 'projects') {
    if (resource && area === 'ai-drafts') {
      return null
    }
    const projectId = resource
    const { record: r } = clientProject(projectId, method !== 'GET')
    const w = productDb.workspaces[r.project.workspaceId]
    if (pid === 'items' && area && id === 'ai-drafts') {
      const item = itemIn(r, area)
      requireRule(
        item.type === 'LONG_TEXT' && item.ai?.enabled && r.project.aiEnabled,
        403,
        'AI_DISABLED',
        'Assistance is not enabled for this item.',
      )
      checkVersion(r.answers[item.id].version, body.baseAnswerVersion)
      requireRule(
        body.consent === true &&
          Array.isArray(body.facts) &&
          body.facts.length > 0 &&
          (body.facts as unknown[]).every(
            (f) => typeof f === 'string' && f.trim().length > 0,
          ),
        422,
        'FACTS_REQUIRED',
        'Add facts and explicitly consent before generating.',
      )
      requireRule(
        w.usage.aiDraftsUsed < w.usage.aiDraftAllowance,
        409,
        'AI_ALLOWANCE',
        'No AI drafts remain this period. You can keep writing normally.',
      )
      w.usage.aiDraftsUsed++
      const facts = (body.facts as string[]).map((f) => f.trim()).slice(0, 20)
      const j = {
        id: uid(),
        itemId: item.id,
        projectId,
        state: 'QUEUED' as const,
        baseAnswerVersion: r.answers[item.id].version,
        result: {
          draft: facts.join(' '),
          factsUsed: facts,
          missingFacts: [
            'Review and add any missing details before submitting.',
          ],
          warnings: [
            'Synthetic draft assembled only from your facts. Verify all statements.',
          ],
        },
        failureCode: null,
        polls: 0,
      }
      jobs.set(j.id, j)
      return response({ jobId: j.id, state: 'QUEUED' }, 202)
    }
    if (pid === 'ai-drafts' && area) {
      const j = jobs.get(area)
      requireRule(
        j && j.projectId === projectId,
        404,
        'NOT_FOUND',
        'Suggestion unavailable.',
      )
      if (id === 'accept') {
        const item = itemIn(r, j.itemId)
        requireRule(
          !['APPROVED', 'SUBMITTED'].includes(item.state) &&
            j.state === 'SUCCEEDED',
          409,
          'ITEM_LOCKED',
          'This suggestion cannot be accepted now.',
        )
        checkVersion(r.answers[item.id].version, body.expectedAnswerVersion)
        checkVersion(
          r.answers[item.id].version,
          j.baseAnswerVersion,
          'STALE_SUGGESTION',
        )
        r.answers[item.id] = {
          itemId: item.id,
          value: { text: j.result!.draft },
          version: r.answers[item.id].version + 1,
          savedAt: now(),
        }
        item.state = 'DRAFT'
        item.version++
        j.state = 'ACCEPTED'
        touch(r, 'AI suggestion explicitly accepted')
        return response({ answer: r.answers[item.id] })
      }
      if (['QUEUED', 'RUNNING'].includes(j.state))
        j.state =
          ++j.polls >= 2
            ? productDb.scenario === 'ai-failure'
              ? 'FAILED'
              : 'SUCCEEDED'
            : 'RUNNING'
      if (j.state === 'FAILED') j.failureCode = 'PROVIDER_UNAVAILABLE'
      return response({ job: j })
    }
    return null
  }
  if (domain !== 'workspaces') return null
  if (
    resource === 'projects' &&
    pid &&
    ['analytics', 'status-shares'].includes(area)
  ) {
    const { record: r } = agencyProject(
      request,
      wid,
      pid,
      area === 'analytics' ? 'read' : 'owner',
      method !== 'GET',
    )
    if (area === 'analytics')
      return response({
        metrics: {
          progress: progressFor(r.structure, r.answers),
          sections: r.structure
            .filter((s) => s.enabled)
            .map((s) => ({
              id: s.id,
              title: s.title,
              progress: progressFor([s], r.answers),
            })),
          generatedAt: now(),
          friction: r.structure
            .flatMap((s) => s.items)
            .slice(0, 5)
            .map((i, index) => ({
              itemKey: i.key,
              templateVersionId: 'synthetic',
              eligibleStarts: index === 0 ? 18 : 4,
              completedObservationWindows: index === 0 ? 12 : 3,
              startsWithoutSubmission: index === 0 ? 3 : 1,
              rate: index === 0 ? 0.25 : null,
              insufficientData: index !== 0,
              medianFirstSubmissionSeconds: index === 0 ? 3600 : null,
              completedSubmissions: index === 0 ? 9 : 0,
            })),
        },
      })
    if (!id && method === 'POST') {
      requireRule(
        body.alias &&
          Date.parse(String(body.expiresAt)) > Date.now() &&
          Date.parse(String(body.expiresAt)) <= Date.now() + 30 * 864e5,
        422,
        'VALIDATION',
        'Enter a public alias and future expiry.',
      )
      const shareId = uid()
      const token = uid()
      shares.set(shareId, {
        projectId: pid,
        token,
        readToken: uid(),
        expiresAt: Date.parse(String(body.expiresAt)),
        revoked: false,
        origins: Array.isArray(body.allowedOrigins)
          ? (body.allowedOrigins as string[])
          : [],
        alias: String(body.alias),
      })
      return response(
        {
          shareId,
          fragmentToken: token,
          url: `/status/${shareId}#token=${token}`,
        },
        201,
      )
    }
    if (id && method === 'DELETE') {
      const share = shares.get(id)
      requireRule(
        share?.projectId === pid,
        404,
        'NOT_FOUND',
        'Share unavailable.',
      )
      share.revoked = true
      return response({ revoked: true })
    }
  }
  if (
    domain === 'workspaces' &&
    ['digest-preferences', 'digest-preview'].includes(resource)
  ) {
    const actor = agencyActor(request, wid)
    const key = `${wid}/${actor.membership.memberId}`
    const preference = digestPreferences.get(key) || {
      enabled: false,
      version: 0,
    }
    if (resource === 'digest-preferences') {
      if (method === 'PUT') {
        checkVersion(preference.version, body.expectedVersion)
        preference.enabled = body.enabled === true
        preference.version++
        digestPreferences.set(key, preference)
      }
      return response({
        ...preference,
        timezone: actor.workspace.workspace.timezone,
        sendTime: '09:00',
      })
    }
    const rows = Object.values(productDb.projects).filter(
      (r) =>
        r.project.workspaceId === wid &&
        ['ACTIVE', 'PAUSED'].includes(r.project.state) &&
        (actor.membership.role === 'OWNER' ||
          r.assignments.some((a) => a.memberId === actor.membership.memberId)),
    )
    return response({
      timezone: actor.workspace.workspace.timezone,
      sendTime: '09:00',
      projects: rows.map((r) => {
        const counts = progressFor(r.structure, r.answers)
        return {
          alias: `Project ${r.project.id.slice(0, 8)}`,
          awaitingReview: r.structure
            .flatMap((s) => s.items)
            .filter((item) => item.state === 'SUBMITTED').length,
          clientAction: counts.clientActionRequired,
          url: `/app/w/${wid}/projects/${r.project.id}`,
        }
      }),
    })
  }
  const actor = agencyActor(request, wid, true, method !== 'GET')
  const w = actor.workspace
  if (path.length === 2 && method === 'PATCH') {
    requireRule(
      typeof body.logo !== 'string' || w.entitlements.planKey !== 'FREE',
      403,
      'PLAN_FEATURE_UNAVAILABLE',
      'Custom branding is available on paid plans.',
    )
    checkVersion(w.workspace.version, body.expectedVersion)
    requireRule(
      body.name && body.timezone,
      422,
      'VALIDATION',
      'Name and timezone are required.',
    )
    w.workspace.name = String(body.name)
    w.workspace.timezone = String(body.timezone)
    w.workspace.version++
    w.digestEnabled = body.digestEnabled === true
    if (typeof body.logo === 'string') w.logo = body.logo
    return response({
      workspace: w.workspace,
      logo: w.logo,
      digestEnabled: w.digestEnabled,
    })
  }
  if (resource === 'settings' && method === 'GET')
    return response({
      workspace: w.workspace,
      logo: w.logo,
      digestEnabled: w.digestEnabled,
    })
  if (resource === 'subscription')
    return response({
      subscription: w.subscription,
      entitlements: {
        planKey: w.subscription.planKey,
        seats: w.usage.seatsLimit,
      },
    })
  if (resource === 'usage')
    return response({
      usage: {
        ...w.usage,
        aiDraftsReserved: 0,
        smsSegmentsReserved: 0,
        aiPeriodStart: w.usage.periodStart,
        aiPeriodEnd: w.usage.periodEnd,
        activeProjects: Object.values(productDb.projects).filter(
          (r) =>
            r.project.workspaceId === wid &&
            ['DRAFT', 'ACTIVE', 'PAUSED'].includes(r.project.state),
        ).length,
        activeProjectLimit:
          w.subscription.planKey === 'FREE'
            ? 2
            : w.subscription.planKey === 'SOLO'
              ? 10
              : null,
        clientContacts: new Set(
          Object.values(productDb.projects)
            .filter((r) => r.project.workspaceId === wid)
            .flatMap((r) =>
              r.contacts
                .filter(
                  (c) =>
                    c.state === 'ACTIVE' &&
                    Date.parse(c.accessExpiresAt) > Date.now(),
                )
                .map((c) => c.email.trim().toLowerCase()),
            ),
        ).size,
        clientContactLimit:
          w.subscription.planKey === 'FREE'
            ? 5
            : w.subscription.planKey === 'SOLO'
              ? 50
              : null,
      },
    })
  if (resource === 'billing' && pid === 'plan-change') {
    if (area === 'retry') {
      requireRule(
        !!w.subscription.pendingChange,
        409,
        'BILLING_PLAN_CHANGE_NOT_FOUND',
        'No plan change is pending.',
      )
      w.subscription.pendingChange!.state = 'SCHEDULED'
      return response(w.subscription.pendingChange)
    }
    requireRule(
      w.subscription.state === 'ACTIVE' &&
        !w.subscription.cancelAtPeriodEnd &&
        ['SOLO', 'AGENCY'].includes(String(body.planKey)) &&
        body.planKey !== w.subscription.planKey &&
        body.effectiveAt === w.subscription.currentPeriodEnd &&
        !w.subscription.pendingChange,
      409,
      'BILLING_SUBSCRIPTION_CHANGED',
      'Refresh billing before changing your plan.',
    )
    w.subscription.pendingChange = {
      planKey: body.planKey as 'SOLO' | 'AGENCY',
      effectiveAt: String(body.effectiveAt),
      state: 'SCHEDULED',
    }
    return response(w.subscription.pendingChange)
  }
  if (resource === 'billing' && ['checkout', 'portal'].includes(pid)) {
    requireRule(
      pid !== 'checkout' || ['SOLO', 'AGENCY'].includes(String(body.planKey)),
      422,
      'VALIDATION',
      'Choose a plan.',
    )
    return response({
      url:
        pid === 'portal'
          ? 'https://billing.stripe.com/test-fixture'
          : 'https://checkout.stripe.com/test-fixture',
    })
  }
  if (resource === 'deletion-request') {
    requireRule(
      body.currentPassword === 'ContentDemo!2026' &&
        body.confirmation === w.workspace.name,
      422,
      'CONFIRMATION_REQUIRED',
      'Enter your password and exact workspace name.',
    )
    w.workspace.state = 'DELETION_PENDING'
    w.entitlements.canWrite = false
    return response({
      deleteAfter: new Date(Date.now() + 30 * 864e5).toISOString(),
    })
  }
  return null
})
