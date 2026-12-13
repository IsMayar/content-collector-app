// Disabled-by-default candidates for the two private API hops.
// No deployment configuration enables either entrypoint. All dependencies are
// mandatory when enabled. Provider webhooks remain blocked by apiTarget.
import { verifyAccess } from './access-probe.mjs'
import { apiTarget, applicationRequestHeaders, applicationResponse, safeUnavailable } from './forwarding-contract.mjs'

const callerHeader = 'X-AsanShare-Bridge-Token'
const ipHeader = 'X-AsanShare-Bridge-IP'
const jwtHeader = 'Cf-Access-Jwt-Assertion'

function tokenBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(value)) return null
  try {
    const decoded = atob(value)
    return decoded.length === 32 && btoa(decoded) === value ? Uint8Array.from(decoded, c => c.charCodeAt(0)) : null
  } catch { return null }
}
async function sameToken(expected, received) {
  const a = tokenBytes(expected), b = tokenBytes(received)
  if (!a || !b) return false
  const algorithm = { name: 'HMAC', hash: 'SHA-256' }
  const challenge = new TextEncoder().encode('asanshare-private-bridge-v1')
  const left = await crypto.subtle.importKey('raw', a, algorithm, false, ['verify'])
  const right = await crypto.subtle.importKey('raw', b, algorithm, false, ['sign'])
  return crypto.subtle.verify('HMAC', left, await crypto.subtle.sign('HMAC', right, challenge), challenge)
}
function literalIp(value) {
  if (typeof value !== 'string' || !value || value.length > 45) return null
  if (value.includes(':')) {
    if (!/^[0-9a-fA-F:.]+$/.test(value)) return null
    try { return new URL('http://[' + value + ']/').hostname.slice(1, -1) } catch { return null }
  }
  const parts = value.split('.')
  return parts.length === 4 && parts.every(p => /^(0|[1-9][0-9]{0,2})$/.test(p) && Number(p) <= 255) ? value : null
}
function requestTo(url, request, headers) {
  const init = { method: request.method, headers, redirect: 'manual', signal: AbortSignal.timeout(12000) }
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null) {
    init.body = request.body
    init.duplex = 'half'
  }
  return new Request(url, init)
}
function throttled() {
  return new Response(JSON.stringify({ error: 'RATE_LIMITED' }), { status: 429, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow',
    'Strict-Transport-Security': 'max-age=31536000',
  } })
}
async function permitted(limiter, key) {
  if (typeof limiter?.limit !== 'function') throw new Error('LIMITER_REQUIRED')
  const result = await limiter.limit({ key })
  if (typeof result?.success !== 'boolean') throw new Error('INVALID_LIMITER')
  return result.success
}
async function identityKey(subject) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subject))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

// Pages candidate: invoke only on the Access-protected, exact staging host.
// The CF-Connecting-IP source is trusted ONLY at the original Cloudflare edge.
// Prove this boundary and deny direct/sibling Worker invocation before activation.
export function createPagesBridge(verify = verifyAccess) {
  return { async fetch(request, env) {
    try {
      if (env?.ASANSHARE_API_FORWARDING_ENABLED !== 'true' ||
          !tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) || !env.ASANSHARE_API_WORKER ||
          !request.cf) return safeUnavailable()
      apiTarget(request)
      const ip = literalIp(request.headers.get('CF-Connecting-IP'))
      const subject = await verify(request, env)
      if (!ip || !subject) return safeUnavailable()
      const headers = applicationRequestHeaders(request)
      headers.set(callerHeader, env.ASANSHARE_BRIDGE_TOKEN)
      headers.set(ipHeader, ip)
      headers.set(jwtHeader, request.headers.get(jwtHeader))
      const response = await env.ASANSHARE_API_WORKER.fetch(requestTo(request.url, request, headers))
      return applicationResponse(response)
    } catch { return safeUnavailable() }
  } }
}

// Private Worker candidate: service binding only, no public routes or preview URLs.
// Verify the caller secret AND Access assertion before contacting the private VPC.
// Cloudflare rate bindings are location-local, not a global cost/volume ceiling.
export function createPrivateBridge(verify = verifyAccess) {
  return { async fetch(request, env) {
    try {
      if (env?.ASANSHARE_API_FORWARDING_ENABLED !== 'true' ||
          !tokenBytes(env.ASANSHARE_INGRESS_TOKEN) || !tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) ||
          env.ASANSHARE_INGRESS_TOKEN === env.ASANSHARE_BRIDGE_TOKEN || !env.ASANSHARE_API ||
          !await sameToken(env.ASANSHARE_BRIDGE_TOKEN, request.headers.get(callerHeader)))
        return safeUnavailable()
      const target = apiTarget(request)
      const ip = literalIp(request.headers.get(ipHeader))
      const subject = await verify(request, env)
      if (!ip || !subject) return safeUnavailable()
      // Each binding must use its own reviewed namespace and limits.
      if (!await permitted(env.ASANSHARE_AGGREGATE_LIMIT, 'staging') ||
          !await permitted(env.ASANSHARE_CLIENT_LIMIT, await identityKey(subject)) ||
          !await permitted(env.ASANSHARE_IP_LIMIT, ip)) return throttled()
      const headers = applicationRequestHeaders(request)
      headers.set('X-AsanShare-Edge-Token', env.ASANSHARE_INGRESS_TOKEN)
      headers.set('X-AsanShare-Edge-Client-IP', ip)
      headers.set('Accept-Encoding', 'identity')
      const response = await env.ASANSHARE_API.fetch(requestTo(target, request, headers))
      return applicationResponse(response)
    } catch { return safeUnavailable() }
  } }
}
