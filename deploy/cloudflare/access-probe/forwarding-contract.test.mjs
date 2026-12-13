import test from 'node:test'
import assert from 'node:assert/strict'
import { apiTarget, applicationRequestHeaders, applicationResponse } from './forwarding-contract.mjs'
const base = 'https://staging.asanshare.com'
const csrf = base + '/api/v1/auth/csrf'

test('fixed private destination, preserved query, blocked callbacks and unrelated routes', () => {
  assert.equal(apiTarget(new Request(csrf + '?q=x%20y')), 'http://staging.asanshare.com:8080/api/v1/auth/csrf?q=x%20y')
  for (const url of [
    'https://asanshare.pages.dev/api/v1/auth/csrf',
    base + '/actuator/health',
    base + '/api/v1/webhooks/stripe',
    base + '/api/v1/webhooks/email',
    base + '/api/v1/webhooks',
    base + '/api/v1/%2Fwebhooks/stripe',
    base + '/api/v1/auth//csrf',
    base + '/api/v1/auth;other',
    base + '/api/v1/',
  ]) assert.throws(() => apiTarget(new Request(url)), /API_ROUTE_DENIED/)
})
test('preserves application credentials, removes Access credentials and spoofed ingress headers', async () => {
  const body = new Uint8Array([0, 255, 2, 13, 10])
  const request = new Request(base + '/api/v1/branding/image', { method: 'PUT', body, headers: {
    'Content-Type': 'image/png', Authorization: 'Bearer synthetic',
    'X-XSRF-TOKEN': 'csrf-fixture', 'Idempotency-Key': 'id-fixture',
    Cookie: 'CF_Authorization=private; JSESSIONID=abc; __Secure-collector_refresh=refresh; __Secure-collector_client=client; other=x',
    'Cf-Access-Jwt-Assertion': 'private', 'CF-Connecting-IP': '192.0.2.1',
    'X-AsanShare-Edge-Token': 'spoof', 'X-AsanShare-Edge-Client-IP': '192.0.2.2',
    'X-Forwarded-For': '192.0.2.3', Connection: 'close', Host: 'other.test', Origin: base,
  } })
  const headers = applicationRequestHeaders(request)
  assert.equal(headers.get('cookie'), 'JSESSIONID=abc; __Secure-collector_refresh=refresh; __Secure-collector_client=client')
  assert.equal(headers.get('authorization'), 'Bearer synthetic')
  assert.equal(headers.get('x-xsrf-token'), 'csrf-fixture')
  assert.equal(headers.get('idempotency-key'), 'id-fixture')
  assert.equal(headers.get('content-type'), 'image/png')
  assert.equal(headers.get('origin'), base)
  for (const name of ['cf-access-jwt-assertion', 'cf-connecting-ip', 'x-asanshare-edge-token', 'x-asanshare-edge-client-ip', 'x-forwarded-for', 'connection', 'host']) assert.equal(headers.get(name), null)
  assert.deepEqual(new Uint8Array(await request.arrayBuffer()), body)
  assert.throws(() => applicationRequestHeaders(new Request(csrf, { headers: { Cookie: 'JSESSIONID=a; JSESSIONID=b' } })), /API_COOKIE_DENIED/)
  assert.throws(() => applicationRequestHeaders(new Request(csrf, { headers: { Origin: 'https://evil.test' } })), /API_ORIGIN_DENIED/)
})
const session = 'JSESSIONID=abc; Path=/; Secure; HttpOnly; SameSite=Lax'
const refresh = '__Secure-collector_refresh=x; Path=/api/v1/auth; Secure; HttpOnly; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
const client = '__Secure-collector_client=y; Path=/api/v1; Secure; HttpOnly; SameSite=Lax'
test('all separate cookies survive with exact attributes, bytes and safe no-store response', async () => {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=999', 'X-AsanShare-Edge-Token': 'private' })
  for (const value of [session, refresh, client]) headers.append('Set-Cookie', value)
  const response = await applicationResponse(new Response('{"fixture":true}', { status: 200, headers }))
  assert.equal(response.status, 200)
  assert.deepEqual(response.headers.getSetCookie(), [session, refresh, client])
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('x-asanshare-edge-token'), null)
  assert.deepEqual(await response.json(), { fixture: true })
})
test('redirects, server failures and insecure or foreign cookies fail closed', async () => {
  for (const upstream of [
    new Response(null, { status: 302, headers: { Location: 'https://evil.test' } }),
    new Response('private', { status: 500 }),
    new Response('private', { headers: { 'Set-Cookie': session + '; Domain=asanshare.com' } }),
    new Response('private', { headers: { 'Set-Cookie': session.replace('; Secure', '') } }),
    new Response('private', { headers: { 'Set-Cookie': session.replace('; HttpOnly', '') } }),
    new Response('private', { headers: { 'Set-Cookie': session.replace('SameSite=Lax', 'SameSite=None') } }),
    new Response('private', { headers: { 'Set-Cookie': refresh.replace('Path=/api/v1/auth', 'Path=/') } }),
    new Response('private', { headers: { 'Set-Cookie': 'CF_Authorization=secret' } }),
  ]) {
    const response = await applicationResponse(upstream)
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('location'), null)
    assert.deepEqual(response.headers.getSetCookie(), [])
    assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
  }
  assert.equal((await applicationResponse(new Response('{"error":"UNAUTHORIZED"}', { status: 401 }))).status, 401)
  assert.equal((await applicationResponse(new Response(null, { status: 204 }))).status, 204)
})
