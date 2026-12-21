export type PaidPlan = 'solo' | 'agency'

const storageKey = 'collector-plan-intent'
const lifetime = 24 * 60 * 60 * 1000

// Production is Free-only unless the release explicitly opts into paid plans.
export function paidPlansEnabled() {
  const configured = import.meta.env.VITE_PAID_PLANS_ENABLED
  if (configured !== undefined) return configured === 'true'
  return (
    import.meta.env.MODE === 'test' || import.meta.env.MODE === 'browser-test'
  )
}

export function paidPlan(value: string | null): PaidPlan | null {
  if (!paidPlansEnabled()) return null
  return value === 'solo' || value === 'agency' ? value : null
}

export function planName(plan: PaidPlan) {
  return plan === 'solo' ? 'Solo' : 'Agency'
}

// A short-lived, non-sensitive preference only. Never store identities or tokens.
export function rememberPlan(plan: PaidPlan | null) {
  try {
    if (plan && paidPlansEnabled()) {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ plan, expires: Date.now() + lifetime }),
      )
    } else {
      localStorage.removeItem(storageKey)
    }
  } catch {
    // Query parameters preserve same-tab navigation when storage is unavailable.
  }
}

export function pendingPlan(params: URLSearchParams): PaidPlan | null {
  if (params.has('plan')) return paidPlan(params.get('plan'))
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (
      stored &&
      typeof stored.expires === 'number' &&
      stored.expires > Date.now() &&
      stored.expires <= Date.now() + lifetime
    ) {
      return paidPlan(stored.plan)
    }
  } catch {
    // Invalid or unavailable storage must not block sign-in.
  }
  return null
}

export function withPlan(path: string, plan: PaidPlan | null) {
  if (!plan || !paidPlansEnabled()) return path
  const url = new URL(path, 'https://collector.invalid')
  url.searchParams.set('plan', plan)
  return url.pathname + url.search + url.hash
}

export function workspaceDestination(id: string, plan: PaidPlan | null) {
  return plan && paidPlansEnabled()
    ? withPlan(`/app/w/${id}/settings?view=billing`, plan)
    : `/app/w/${id}/overview`
}
