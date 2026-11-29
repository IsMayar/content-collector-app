import { useEffect, useState } from 'react'
import { apiBaseUrl } from '@/services/api/baseQuery'

// Keep the invitation secret out of URLs, Redux caches and persisted state.
export function useInvitationLogo(token: string, purpose: 'CLIENT_INVITE' | 'TEAM_INVITE') {
  const [result, setResult] = useState<{ token: string; image: string | null }>({ token: '', image: null })
  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return
    const controller = new AbortController()
    const base = new URL(apiBaseUrl.endsWith('/') ? apiBaseUrl : apiBaseUrl + '/', window.location.origin)
    const options = { credentials: 'include' as const, cache: 'no-store' as const, signal: controller.signal }
    async function load() {
      try {
        const csrf = await fetch(new URL('auth/csrf', base), options)
        if (!csrf.ok) return
        const protection = await csrf.json() as { token?: string }
        if (!protection.token) return
        const response = await fetch(new URL('branding/invitation', base), {
          ...options, method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': protection.token },
          body: JSON.stringify({ token, purpose }),
        })
        if (!response.ok) return
        const data = await response.json() as { image?: unknown }
        if (!controller.signal.aborted) {
          const image = typeof data.image === 'string' && data.image.length <= 2_000_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(data.image) ? data.image : null
          setResult({ token, image })
        }
      } catch {
        // Branding is optional; an unavailable logo must not block accepting an invitation.
      }
    }
    void load()
    return () => controller.abort()
  }, [token, purpose])
  return token && result.token === token ? result.image : null
}
