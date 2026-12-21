import { describe, expect, it, vi } from 'vitest'
import {
  paidPlan,
  pendingPlan,
  rememberPlan,
  withPlan,
  workspaceDestination,
} from '@/features/auth/utils/planIntent'
import { pageMetadata, publicOrigin, supportEmail } from '@/config/pageMetadata'

describe('plan intent', () => {
  it('preserves only approved paid plan hints without changing entitlements', () => {
    expect(paidPlan('free')).toBeNull()
    expect(paidPlan('javascript:alert(1)')).toBeNull()
    expect(withPlan('/verify-email', 'solo')).toBe('/verify-email?plan=solo')
    expect(workspaceDestination('workspace-id', 'agency')).toBe(
      '/app/w/workspace-id/settings?view=billing&plan=agency',
    )
    expect(workspaceDestination('workspace-id', null)).toBe(
      '/app/w/workspace-id/overview',
    )
    try {
      rememberPlan('agency')
      expect(pendingPlan(new URLSearchParams())).toBe('agency')
      expect(pendingPlan(new URLSearchParams('plan=solo'))).toBe('solo')
      expect(pendingPlan(new URLSearchParams('plan=free'))).toBeNull()
    } finally {
      rememberPlan(null)
    }
    expect(pendingPlan(new URLSearchParams())).toBeNull()
  })
})

it('ignores paid plan links and stored hints in Free-only mode', () => {
  rememberPlan('agency')
  vi.stubEnv('VITE_PAID_PLANS_ENABLED', 'false')
  try {
    expect(paidPlan('solo')).toBeNull()
    expect(pendingPlan(new URLSearchParams('plan=solo'))).toBeNull()
    expect(pendingPlan(new URLSearchParams())).toBeNull()
    expect(withPlan('/sign-up', 'solo')).toBe('/sign-up')
    expect(workspaceDestination('workspace-id', 'agency')).toBe(
      '/app/w/workspace-id/overview',
    )
  } finally {
    vi.unstubAllEnvs()
    rememberPlan(null)
  }
})

describe('public metadata', () => {
  it('indexes only known public pages with an approved origin', () => {
    const origin = publicOrigin('https://collector.example.com')
    expect(pageMetadata('/pricing', origin)).toMatchObject({
      indexable: true,
      canonical: 'https://collector.example.com/pricing',
    })
    for (const path of [
      '/app',
      '/client/access',
      '/sign-in',
      '/privacy',
      '/terms',
      '/unknown',
    ]) {
      expect(pageMetadata(path, origin)).toMatchObject({
        indexable: false,
        canonical: null,
      })
    }
    expect(pageMetadata('/', null).indexable).toBe(false)
    expect(publicOrigin('http://collector.example.com')).toBeNull()
    expect(publicOrigin('https://localhost')).toBeNull()
    expect(publicOrigin('https://collector.example.com/path')).toBeNull()
    expect(supportEmail('support@example.com')).toBe('support@example.com')
    expect(supportEmail('a@example.com?subject=bad')).toBeNull()
  })
})
