// Disabled-by-default candidates for the two private API hops.
// No deployment configuration enables either entrypoint. All dependencies are
// mandatory when enabled. Only the explicit signed email callback may use a separate route.
import { verifyAccess } from './access-probe.mjs'
import privateVpcProbe from '../private-vpc-probe.mjs'
import { apiTarget, applicationRequestHeaders, applicationResponse, safeUnavailable } from './forwarding-contract.mjs'

import { isEmailWebhook, verifyEmailWebhook, emailWebhookTarget, webhookResponse } from './email-webhook.mjs'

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
async function emailResponse(response) {
  // Never relay cookies, redirects, provider bodies or upstream details.
  const safe = !response.headers.has('Set-Cookie') && !response.headers.has('Location')
  const status = response.status
  try { await response.body?.cancel() } catch { return safeUnavailable() }
  if (!safe) return safeUnavailable()
  if (status === 200) return webhookResponse(200)
  if (status === 429) return throttled()
  if ([400, 401, 403, 413].includes(status)) return webhookResponse(status)
  return safeUnavailable()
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
          env.ASANSHARE_VPC_PROBE_ENABLED === 'true' ||
          !tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) || !env.ASANSHARE_API_WORKER ||
          !request.cf) return safeUnavailable()
      if (isEmailWebhook(request)) {
        const ip = literalIp(request.headers.get('CF-Connecting-IP'))
        if (!ip) return safeUnavailable()
        const verified = await verifyEmailWebhook(request, env)
        if (!verified) return webhookResponse(401)
        if (verified.ignored) return webhookResponse(200)
        const { headers, bytes } = verified
        headers.set(callerHeader, env.ASANSHARE_BRIDGE_TOKEN)
        headers.set(ipHeader, ip)
        const response = await env.ASANSHARE_API_WORKER.fetch(new Request(request.url, {
          method: 'POST', body: bytes, headers, redirect: 'manual', signal: AbortSignal.timeout(12000),
        }))
        return emailResponse(response)
      }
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
          env.ASANSHARE_VPC_PROBE_ENABLED === 'true' ||
          !tokenBytes(env.ASANSHARE_INGRESS_TOKEN) || !tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) ||
          env.ASANSHARE_INGRESS_TOKEN === env.ASANSHARE_BRIDGE_TOKEN || !env.ASANSHARE_API ||
          !await sameToken(env.ASANSHARE_BRIDGE_TOKEN, request.headers.get(callerHeader)))
        return safeUnavailable()
      if (isEmailWebhook(request)) {
        const ip = literalIp(request.headers.get(ipHeader))
        if (!ip) return safeUnavailable()
        const verified = await verifyEmailWebhook(request, env)
        if (!verified) return webhookResponse(401)
        if (verified.ignored) return webhookResponse(200)
        if (!await permitted(env.ASANSHARE_AGGREGATE_LIMIT, 'staging') ||
            !await permitted(env.ASANSHARE_CLIENT_LIMIT, await identityKey('resend-email-webhook')) ||
            !await permitted(env.ASANSHARE_IP_LIMIT, ip)) return throttled()
        const { headers, bytes } = verified
        headers.set('X-AsanShare-Edge-Token', env.ASANSHARE_INGRESS_TOKEN)
        headers.set('X-AsanShare-Edge-Client-IP', ip)
        headers.set('Accept-Encoding', 'identity')
        const response = await env.ASANSHARE_API.fetch(new Request(emailWebhookTarget, {
          method: 'POST', body: bytes, headers, redirect: 'manual', signal: AbortSignal.timeout(12000),
        }))
        return emailResponse(response)
      }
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


// Read-only hosted proof: both forwarding flags must explicitly remain false.
// The default probe makes no VPC request. The separately opted-in health probe
// sends only a fresh, fixed health request after both authentication boundaries.
const probeUrl = 'https://staging.asanshare.com/api/v1/auth/csrf'
const probeHeader = 'X-AsanShare-Bridge-Probe'
const vpcRequestHeader = 'X-AsanShare-VPC-Probe-Request'
const vpcHeader = 'X-AsanShare-Private-Probe'
function probeEnabled(request, env) {
  return env?.ASANSHARE_API_FORWARDING_ENABLED === 'false' &&
    env.ASANSHARE_BRIDGE_PROBE_ENABLED === 'true' &&
    request.method === 'GET' && request.url === probeUrl
}
function probeResult(value, healthy = false) {
  const response = safeUnavailable()
  if (value) response.headers.set(probeHeader, value)
  if (healthy) response.headers.set(vpcHeader, 'healthy')
  return response
}
export function createPagesBindingProbe(verify = verifyAccess) {
  return { async fetch(request, env) {
    try {
      if (!probeEnabled(request, env)) return safeUnavailable()
      if (!tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) ||
          typeof env.ASANSHARE_API_WORKER?.fetch !== 'function') return probeResult('pages-config')
      const ip = literalIp(request.headers.get('CF-Connecting-IP'))
      if (!request.cf || !ip || !await verify(request, env)) return probeResult('pages-auth')
      const vpcRequested = env.ASANSHARE_VPC_PROBE_ENABLED === 'true'
      const headers = {
        [callerHeader]: env.ASANSHARE_BRIDGE_TOKEN,
        [ipHeader]: ip,
        [jwtHeader]: request.headers.get(jwtHeader),
      }
      if (vpcRequested) headers[vpcRequestHeader] = 'health-v1'
      const response = await env.ASANSHARE_API_WORKER.fetch(new Request(probeUrl, {
        redirect: 'manual', signal: AbortSignal.timeout(12000), headers,
      }))
      const marker = response.headers.get(probeHeader)
      const healthMarker = response.headers.get(vpcHeader)
      const safe = response.status === 503 && response.headers.get('Cache-Control') === 'no-store' &&
        !response.headers.has('Set-Cookie') && !response.headers.has('Location')
      await response.body?.cancel()
      if (!safe) return probeResult('binding-unverified')
      if (vpcRequested && marker === 'verified' && healthMarker === 'healthy')
        return probeResult('verified', true)
      if (healthMarker !== null) return probeResult('binding-unverified')
      if (vpcRequested && marker === 'verified') return probeResult('vpc-unverified')
      return probeResult(['verified', 'worker-auth', 'worker-config', 'worker-rate', 'vpc-unverified'].includes(marker)
        ? marker : 'binding-unverified')
    } catch { return probeResult('binding-unverified') }
  } }
}
export function createPrivateBindingProbe(verify = verifyAccess) {
  return { async fetch(request, env) {
    try {
      if (!probeEnabled(request, env)) return safeUnavailable()
      if (!tokenBytes(env.ASANSHARE_BRIDGE_TOKEN) ||
          !tokenBytes(env.ASANSHARE_INGRESS_TOKEN) ||
          env.ASANSHARE_BRIDGE_TOKEN === env.ASANSHARE_INGRESS_TOKEN ||
          typeof env.ASANSHARE_API?.fetch !== 'function') return probeResult('worker-config')
      if (!await sameToken(env.ASANSHARE_BRIDGE_TOKEN, request.headers.get(callerHeader))) return safeUnavailable()
      const ip = literalIp(request.headers.get(ipHeader))
      const subject = await verify(request, env)
      if (!ip || !subject) return probeResult('worker-auth')
      if (!await permitted(env.ASANSHARE_AGGREGATE_LIMIT, 'staging') ||
          !await permitted(env.ASANSHARE_CLIENT_LIMIT, await identityKey(subject)) ||
          !await permitted(env.ASANSHARE_IP_LIMIT, ip)) return probeResult('worker-rate')
      const vpcMode = request.headers.get(vpcRequestHeader)
      if (vpcMode === null) return probeResult('verified')
      if (vpcMode !== 'health-v1' || env.ASANSHARE_VPC_PROBE_ENABLED !== 'true')
        return probeResult('vpc-unverified')
      // Do not propagate the incoming headers, body or identity to the health helper.
      const health = await privateVpcProbe.fetch(new Request(probeUrl), env)
      const healthy = health.status === 503 && health.headers.get('Cache-Control') === 'no-store' &&
        health.headers.get(vpcHeader) === 'healthy' &&
        !health.headers.has('Set-Cookie') && !health.headers.has('Location')
      await health.body?.cancel()
      return healthy ? probeResult('verified', true) : probeResult('vpc-unverified')
    } catch { return safeUnavailable() }
  } }
}
