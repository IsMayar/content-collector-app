// Offline production ingress candidate. NOT deployed or enabled by this file.
// Only the canonical public Pages edge may invoke the separately bound Worker.
// Runtime proof of CF IP provenance and backend authentication is required before enabling.
import { productionApiTarget, productionApplicationRequestHeaders, applicationResponse } from './forwarding-contract.mjs'

import { isProductionEmailWebhook, productionEmailWebhookTarget, verifyProductionEmailWebhook, webhookResponse } from './email-webhook.mjs'

const callerHeader = 'X-AsanShare-Bridge-Token'
const ipHeader = 'X-AsanShare-Bridge-IP'
const canonicalOrigin = 'https://asanshare.com'
function unavailable() {
  return new Response(JSON.stringify({ error: 'API_UNAVAILABLE' }), { status: 503, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
  } })
}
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
  const challenge = new TextEncoder().encode('asanshare-production-bridge-v1')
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
  const safe = !response.headers.has('Set-Cookie') && !response.headers.has('Location')
  const status = response.status
  try { await response.body?.cancel() } catch { return unavailable() }
  if (!safe) return unavailable()
  if (status === 200) return webhookResponse(200)
  if (status === 429) return throttled()
  if ([400, 401, 403, 413].includes(status)) return webhookResponse(status)
  return unavailable()
}
function emailRequest(url, headers, bytes) {
  return new Request(url, { method: 'POST', headers, body: bytes,
    redirect: 'manual', signal: AbortSignal.timeout(12000) })
}
async function permitted(limiter, key) {
  if (typeof limiter?.limit !== 'function') throw new Error('LIMITER_REQUIRED')
  const result = await limiter.limit({ key })
  if (typeof result?.success !== 'boolean') throw new Error('INVALID_LIMITER')
  return result.success
}

export const productionPages = { async fetch(request, env) {
  try {
    const url = new URL(request.url)
    if (url.origin !== canonicalOrigin) return unavailable()
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api') {
      // Static assets only; never forward health or other backend routes.
      if (url.pathname.startsWith('/actuator') || !['GET', 'HEAD'].includes(request.method)) return unavailable()
      const asset = await env.ASSETS.fetch(request)
      const headers = new Headers(asset.headers)
      headers.set('X-Robots-Tag', 'noindex, nofollow')
      headers.set('Strict-Transport-Security', 'max-age=31536000')
      headers.set('X-Content-Type-Options', 'nosniff')
      headers.set('X-Frame-Options', 'DENY')
      headers.set('Referrer-Policy', 'no-referrer')
      headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
      headers.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
      return new Response(asset.body, { status: asset.status, headers })
    }
    if (env?.ASANSHARE_PRODUCTION_API_ENABLED !== 'true' ||
        !tokenBytes(env.ASANSHARE_PRODUCTION_BRIDGE_TOKEN) || !request.cf ||
        typeof env.ASANSHARE_PRODUCTION_API_WORKER?.fetch !== 'function') return unavailable()
    const ip = literalIp(request.headers.get('CF-Connecting-IP'))
    if (!ip) return unavailable()
    if (isProductionEmailWebhook(request)) {
      const verified = await verifyProductionEmailWebhook(request, env)
      if (!verified) return webhookResponse(401)
      if (verified.ignored) return webhookResponse(200)
      const { headers, bytes } = verified
      headers.set(callerHeader, env.ASANSHARE_PRODUCTION_BRIDGE_TOKEN)
      headers.set(ipHeader, ip)
      return emailResponse(await env.ASANSHARE_PRODUCTION_API_WORKER.fetch(emailRequest(request.url, headers, bytes)))
    }
    const headers = productionApplicationRequestHeaders(request)
    headers.set(callerHeader, env.ASANSHARE_PRODUCTION_BRIDGE_TOKEN)
    headers.set(ipHeader, ip)
    return applicationResponse(await env.ASANSHARE_PRODUCTION_API_WORKER.fetch(
      requestTo(request.url, request, headers)), unavailable)
  } catch { return unavailable() }
} }

export const productionPrivateWorker = { async fetch(request, env) {
  try {
    if (env?.ASANSHARE_PRODUCTION_API_ENABLED !== 'true' ||
        !tokenBytes(env.ASANSHARE_PRODUCTION_INGRESS_TOKEN) ||
        env.ASANSHARE_PRODUCTION_INGRESS_TOKEN === env.ASANSHARE_PRODUCTION_BRIDGE_TOKEN ||
        typeof env.ASANSHARE_PRODUCTION_API?.fetch !== 'function' ||
        !await sameToken(env.ASANSHARE_PRODUCTION_BRIDGE_TOKEN, request.headers.get(callerHeader))) return unavailable()
    const ip = literalIp(request.headers.get(ipHeader))
    if (!ip) return unavailable()
    if (isProductionEmailWebhook(request)) {
      const verified = await verifyProductionEmailWebhook(request, env)
      if (!verified) return webhookResponse(401)
      if (verified.ignored) return webhookResponse(200)
      if (!await permitted(env.ASANSHARE_PRODUCTION_AGGREGATE_LIMIT, 'production') ||
          !await permitted(env.ASANSHARE_PRODUCTION_IP_LIMIT, ip) ||
          !await permitted(env.ASANSHARE_PRODUCTION_EMAIL_LIMIT, 'resend')) return throttled()
      const { headers, bytes } = verified
      headers.set('X-AsanShare-Edge-Token', env.ASANSHARE_PRODUCTION_INGRESS_TOKEN)
      headers.set('X-AsanShare-Edge-Client-IP', ip)
      headers.set('Accept-Encoding', 'identity')
      return emailResponse(await env.ASANSHARE_PRODUCTION_API.fetch(emailRequest(productionEmailWebhookTarget, headers, bytes)))
    }
    const target = productionApiTarget(request)
    const headers = productionApplicationRequestHeaders(request)
    if (!await permitted(env.ASANSHARE_PRODUCTION_AGGREGATE_LIMIT, 'production') ||
        !await permitted(env.ASANSHARE_PRODUCTION_IP_LIMIT, ip)) return throttled()
    headers.set('X-AsanShare-Edge-Token', env.ASANSHARE_PRODUCTION_INGRESS_TOKEN)
    headers.set('X-AsanShare-Edge-Client-IP', ip)
    headers.set('Accept-Encoding', 'identity')
    return applicationResponse(await env.ASANSHARE_PRODUCTION_API.fetch(requestTo(target, request, headers)), unavailable)
  } catch { return unavailable() }
} }
