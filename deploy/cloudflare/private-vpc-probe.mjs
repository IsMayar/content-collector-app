// Candidate for the private, service-binding-only staging Worker.
// No public routes, no API forwarding, no browser credentials or customer data.
const origin = 'https://staging.asanshare.com'
const health = 'http://staging.asanshare.com:8080/actuator/health'

function unavailable(status = 503, reachable = false) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
  }
  if (reachable) headers['X-AsanShare-Private-Probe'] = 'healthy'
  return new Response(JSON.stringify({ error: status === 404 ? 'NOT_FOUND' : 'STAGING_API_UNAVAILABLE' }), { status, headers })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.origin !== origin || !url.pathname.startsWith('/api/v1/')) return unavailable(404)
    if (env?.ASANSHARE_VPC_PROBE_ENABLED !== 'true' ||
        !env.ASANSHARE_API || request.method !== 'GET' ||
        url.pathname !== '/api/v1/auth/csrf' || url.search) return unavailable()
    try {
      // VPC binding fixes the actual target and port. The URL controls Host only.
      // Fresh request, no incoming headers, body, cookies or credentials.
      const response = await env.ASANSHARE_API.fetch(new Request(health, { redirect: 'manual', signal: AbortSignal.timeout(8000) }))
      // Expose only a fixed success marker, never the origin response or health detail.
      const healthy = response.status === 200 &&
        !response.headers.has('Set-Cookie') && !response.headers.has('Location') &&
        /^application\/(?:json|vnd\.spring-boot\.actuator\.v3\+json)(?:;|$)/i.test(response.headers.get('Content-Type') || '')
      if (!healthy) {
        await response.body?.cancel()
        return unavailable()
      }
      // Read bounded health JSON; never log or return it.
      const reader = response.body?.getReader()
      if (!reader) return unavailable()
      let bytes = 0
      const chunks = []
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          bytes += value.byteLength
          if (bytes > 4096) {
            await reader.cancel()
            return unavailable()
          }
          chunks.push(value)
        }
      } finally {
        reader.releaseLock()
      }
      const combined = new Uint8Array(bytes)
      let offset = 0
      for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength }
      const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(combined))
      return unavailable(503, data?.status === 'UP')
    } catch {
      return unavailable()
    }
  },
}
