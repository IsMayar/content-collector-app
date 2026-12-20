// Pure forwarding contract candidate, not a Worker entrypoint.
// These helpers confer NO Access authorization, client-IP trust or rate limit.
// A separately reviewed, authenticated private binding must invoke them.
const origin = 'https://staging.asanshare.com'
const upstream = 'http://staging.asanshare.com:8080'
const methods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
const appCookies = new Set(['JSESSIONID', '__Secure-collector_refresh', '__Secure-collector_client'])
const requestHeaders = ['accept', 'content-type', 'authorization', 'x-xsrf-token',
  'idempotency-key', 'origin', 'if-match', 'if-none-match', 'range']
const responseHeaders = ['content-type', 'content-disposition', 'content-language',
  'content-range', 'accept-ranges', 'etag', 'last-modified', 'retry-after',
  'www-authenticate', 'x-request-id', 'x-correlation-id', 'x-content-type-options',
  'x-frame-options', 'content-security-policy', 'referrer-policy', 'permissions-policy']

function apiTargetFor(request, origin, upstream) {
  const url = new URL(request.url)
  // Strict ASCII API segments for this candidate; validate every frontend route
  // before enabling. Provider callbacks have a separate, not-yet-approved ingress.
  if (url.origin !== origin || !methods.has(request.method) ||
      !/^\/api\/v1\/[A-Za-z0-9_~.\/-]+$/.test(url.pathname) ||
      url.pathname.includes('//') || url.pathname.split('/').some(p => p === '.' || p === '..') ||
      url.pathname.startsWith('/api/v1/webhooks/') || url.pathname === '/api/v1/webhooks' ||
      url.hash || url.username || url.password) throw new Error('API_ROUTE_DENIED')
  return upstream + url.pathname + url.search
}

export function apiTarget(request) { return apiTargetFor(request, origin, upstream) }
const productionOrigin = 'https://asanshare.com'
const productionUpstream = 'http://asanshare.com:8080'
export function productionApiTarget(request) { return apiTargetFor(request, productionOrigin, productionUpstream) }

function applicationCookieHeader(raw) {
  if (!raw) return ''
  const allowed = []
  const seen = new Set()
  for (const part of raw.split(';')) {
    const field = part.trim()
    const index = field.indexOf('=')
    if (index < 1) continue
    const name = field.slice(0, index).trim()
    if (!appCookies.has(name)) continue
    const value = field.slice(index + 1)
    if (seen.has(name) || !/^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*$/.test(value))
      throw new Error('API_COOKIE_DENIED')
    seen.add(name)
    allowed.push(name + '=' + value)
  }
  return allowed.join('; ')
}

function applicationRequestHeadersFor(request, origin, target) {
  target(request)
  const out = new Headers()
  const from = request.headers
  for (const name of requestHeaders) {
    const value = from.get(name)
    if (value === null) continue
    if (name === 'origin' && value !== origin) throw new Error('API_ORIGIN_DENIED')
    out.set(name, value)
  }
  const cookie = applicationCookieHeader(from.get('cookie'))
  if (cookie) out.set('cookie', cookie)
  // Access JWT, CF cookies, forwarding headers, ingress secrets and hop-by-hop
  // headers are deliberately excluded. A trusted caller adds ingress credentials
  // only after Access verification, edge IP attribution and rate limiting.
  return out
}

export function applicationRequestHeaders(request) {
  return applicationRequestHeadersFor(request, origin, apiTarget)
}
export function productionApplicationRequestHeaders(request) {
  return applicationRequestHeadersFor(request, productionOrigin, productionApiTarget)
}

function validateSetCookie(value) {
  const [first, ...attributes] = value.split(';')
  const index = first.indexOf('=')
  const name = first.slice(0, index).trim()
  if (index < 1 || !appCookies.has(name)) throw new Error('API_COOKIE_DENIED')
  const attrs = new Map()
  for (const attribute of attributes) {
    const [key, ...rest] = attribute.trim().split('=')
    const lower = key.toLowerCase()
    if (attrs.has(lower)) throw new Error('API_COOKIE_DENIED')
    attrs.set(lower, rest.join('='))
  }
  if (attrs.has('domain') || attrs.get('secure') !== '' || attrs.get('httponly') !== '' ||
      attrs.get('samesite')?.toLowerCase() !== 'lax') throw new Error('API_COOKIE_DENIED')
  const path = attrs.get('path')
  if ((name === 'JSESSIONID' && path !== '/') ||
      (name === '__Secure-collector_refresh' && path !== '/api/v1/auth') ||
      (name === '__Secure-collector_client' && path !== '/api/v1')) throw new Error('API_COOKIE_DENIED')
}

export function safeUnavailable() {
  return new Response(JSON.stringify({ error: 'STAGING_API_UNAVAILABLE' }), {
    status: 503, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
    },
  })
}

export async function applicationResponse(response, unavailable = safeUnavailable) {
  try {
    if (response.status < 200 || response.status >= 500 ||
        (response.status >= 300 && response.status < 400) || response.headers.has('location'))
      throw new Error('API_UPSTREAM_DENIED')
    // Never split a combined cookie string on commas (Expires contains commas).
    if (typeof response.headers.getSetCookie !== 'function') throw new Error('API_COOKIE_RUNTIME_UNSUPPORTED')
    const cookies = response.headers.getSetCookie()
    const out = new Headers()
    for (const name of responseHeaders) {
      const value = response.headers.get(name)
      if (value !== null) out.set(name, value)
    }
    for (const cookie of cookies) {
      validateSetCookie(cookie)
      out.append('Set-Cookie', cookie)
    }
    out.set('Cache-Control', 'no-store')
    out.set('Strict-Transport-Security', 'max-age=31536000')
    out.set('X-Content-Type-Options', 'nosniff')
    out.set('X-Robots-Tag', 'noindex, nofollow')
    out.set('Referrer-Policy', 'no-referrer')
    return new Response(response.body, { status: response.status, headers: out })
  } catch {
    try { await response.body?.cancel() } catch { /* no upstream error logging */ }
    return unavailable()
  }
}
