// Isolated staging Access proof only. Not wired to Pages or a deployed Worker.
// Never forwards browser credentials, calls Railway, or authorizes an application user.
import { createRemoteJWKSet, jwtVerify } from 'jose'

const origin = 'https://staging.asanshare.com'
const caches = new Map()

function settings(env) {
  const issuer = env?.ASANSHARE_ACCESS_ISSUER
  const audience = env?.ASANSHARE_ACCESS_AUDIENCE
  if (typeof issuer !== 'string' ||
      !/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(issuer) ||
      typeof audience !== 'string' || !/^[a-f0-9]{64}$/.test(audience)) return null
  return { issuer, audience }
}

function remoteKeys(issuer) {
  if (!caches.has(issuer)) {
    // Issuer comes from deployment configuration, never an unverified JWT claim.
    // An isolate needs at most one configured issuer; bound cache size defensively.
    caches.clear()
    caches.set(issuer, createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'), {
      timeoutDuration: 3000, cooldownDuration: 30000, cacheMaxAge: 600000,
    }))
  }
  return caches.get(issuer)
}

// Shared verifier. The returned identity is used internally for a rate-limit key
// only; it must never substitute for the application's own user authorization.
export async function verifyAccess(request, env, keysForIssuer = remoteKeys) {
  const config = settings(env)
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!config || !token || token.length > 8192 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const { payload } = await jwtVerify(token, keysForIssuer(config.issuer), {
      issuer: config.issuer, audience: config.audience, algorithms: ['RS256'],
      requiredClaims: ['exp', 'nbf', 'iat', 'sub'],
    })
    const now = Math.floor(Date.now() / 1000)
    if (payload.type !== 'app' ||
        typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 256 ||
        typeof payload.email !== 'string' || !payload.email ||
        !Number.isSafeInteger(payload.iat) || payload.iat > now ||
        !Number.isSafeInteger(payload.nbf) || !Number.isSafeInteger(payload.exp)) return null
    return payload.sub
  } catch {
    return null
  }
}

export function createAccessProbe(keysForIssuer = remoteKeys) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url)
      let verified = false
      let diagnostic = null
      if (url.origin === origin && url.pathname === '/api/v1/auth/csrf' &&
          !url.search && request.method === 'GET' &&
          env?.ASANSHARE_API_FORWARDING_ENABLED !== 'true') {
        // Fixed staging-only status categories. Never return token contents,
        // claims, configuration values, exception details or key identifiers.
        if (env?.ASANSHARE_ACCESS_PROBE_ENABLED !== 'true') diagnostic = 'probe-disabled'
        else if (!settings(env)) diagnostic = 'configuration-invalid'
        else if (!request.headers.get('Cf-Access-Jwt-Assertion')) diagnostic = 'assertion-missing'
        else {
          verified = (await verifyAccess(request, env, keysForIssuer)) !== null
          diagnostic = verified ? 'verified' : 'assertion-rejected'
        }
      }
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Strict-Transport-Security': 'max-age=31536000',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'no-referrer',
      }
      if (verified) headers['X-AsanShare-Access-Probe'] = 'verified'
      if (diagnostic) headers['X-AsanShare-Access-Diagnostic'] = diagnostic
      return new Response(JSON.stringify({ error: 'STAGING_API_UNAVAILABLE' }), { status: 503, headers })
    },
  }
}
export default createAccessProbe()
