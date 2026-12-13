import test from 'node:test'
import assert from 'node:assert/strict'
import { createPagesBridge, createPrivateBridge } from './api-bridge.mjs'
const url = 'https://staging.asanshare.com/api/v1/auth/refresh'
const bridgeToken = Buffer.alloc(32, 1).toString('base64')
const ingressToken = Buffer.alloc(32, 2).toString('base64')
const access = 'synthetic-assertion'
const verify = async request => request.headers.get('Cf-Access-Jwt-Assertion') === access ? 'fixture-subject' : null
const pages = createPagesBridge(verify), worker = createPrivateBridge(verify)
const body = new Uint8Array([1, 255, 10, 0])
const session = 'JSESSIONID=abc; Path=/; Secure; HttpOnly; SameSite=Lax'
const refresh = '__Secure-collector_refresh=x; Path=/api/v1/auth; Secure; HttpOnly; SameSite=Lax'
function incoming(overrides = {}, target = url, edge = true) {
  const request = new Request(target, { method: 'POST', body, headers: {
    'Cf-Access-Jwt-Assertion': access, 'CF-Connecting-IP': '2001:db8::1',
    Authorization: 'Bearer fixture', 'X-XSRF-TOKEN': 'csrf',
    Cookie: 'CF_Authorization=private; JSESSIONID=abc',
    'X-AsanShare-Bridge-IP': '192.0.2.55', 'X-AsanShare-Bridge-Token': 'spoof',
    'X-AsanShare-Edge-Token': 'spoof', 'X-Forwarded-For': '192.0.2.56',
    ...overrides,
  } })
  if (edge) Object.defineProperty(request, 'cf', { value: { colo: 'fixture' } })
  return request
}
function fixture() {
  let calls = 0
  const limits = []
  const limiter = label => ({ async limit({ key }) { limits.push([label, key]); return { success: true } } })
  const workerEnv = {
    ASANSHARE_API_FORWARDING_ENABLED: 'true',
    ASANSHARE_BRIDGE_TOKEN: bridgeToken, ASANSHARE_INGRESS_TOKEN: ingressToken,
    ASANSHARE_AGGREGATE_LIMIT: limiter('aggregate'), ASANSHARE_CLIENT_LIMIT: limiter('client'),
    ASANSHARE_IP_LIMIT: limiter('ip'),
    ASANSHARE_API: { async fetch(request) {
      calls++
      assert.equal(request.url, 'http://staging.asanshare.com:8080/api/v1/auth/refresh')
      assert.equal(request.redirect, 'manual')
      assert.equal(request.headers.get('X-AsanShare-Edge-Token'), ingressToken)
      assert.equal(request.headers.get('X-AsanShare-Edge-Client-IP'), '2001:db8::1')
      assert.equal(request.headers.get('X-AsanShare-Bridge-Token'), null)
      assert.equal(request.headers.get('Cf-Access-Jwt-Assertion'), null)
      assert.equal(request.headers.get('CF-Connecting-IP'), null)
      assert.equal(request.headers.get('X-Forwarded-For'), null)
      assert.equal(request.headers.get('Cookie'), 'JSESSIONID=abc')
      assert.equal(request.headers.get('Authorization'), 'Bearer fixture')
      assert.equal(request.headers.get('X-XSRF-TOKEN'), 'csrf')
      assert.deepEqual(new Uint8Array(await request.arrayBuffer()), body)
      const headers = new Headers({ 'Content-Type': 'application/json' })
      headers.append('Set-Cookie', session)
      headers.append('Set-Cookie', refresh)
      return new Response('{"ok":true}', { headers })
    } },
  }
  const pagesEnv = {
    ASANSHARE_API_FORWARDING_ENABLED: 'true', ASANSHARE_BRIDGE_TOKEN: bridgeToken,
    ASANSHARE_API_WORKER: { fetch: request => worker.fetch(request, workerEnv) },
  }
  return { pagesEnv, workerEnv, limits, calls: () => calls }
}
test('two-hop candidate preserves body and application credentials but not edge secrets', async () => {
  const f = fixture()
  const response = await pages.fetch(incoming(), f.pagesEnv)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(response.headers.getSetCookie(), [session, refresh])
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(f.calls(), 1)
  assert.equal(f.limits.length, 3)
  assert.deepEqual(f.limits[0], ['aggregate', 'staging'])
  assert.match(f.limits[1][1], /^[a-f0-9]{64}$/)
  assert.deepEqual(f.limits[2], ['ip', '2001:db8::1'])
})
test('disabled, unauthenticated, non-edge, foreign host and webhook requests never contact origin', async () => {
  const f = fixture()
  for (const [request, env] of [
    [incoming(), { ...f.pagesEnv, ASANSHARE_API_FORWARDING_ENABLED: 'false' }],
    [incoming({ 'Cf-Access-Jwt-Assertion': 'bad' }), f.pagesEnv],
    [incoming({ 'CF-Connecting-IP': 'attacker.example' }), f.pagesEnv],
    [incoming({}, url, false), f.pagesEnv],
    [incoming({}, 'https://asanshare.pages.dev/api/v1/auth/refresh'), f.pagesEnv],
    [incoming({}, 'https://staging.asanshare.com/api/v1/webhooks/stripe'), f.pagesEnv],
  ]) assert.equal((await pages.fetch(request, env)).status, 503)
  assert.equal((await worker.fetch(incoming(), f.workerEnv)).status, 503)
  assert.equal(f.calls(), 0)
})
test('missing and denied rate limits fail closed before origin contact', async () => {
  const f = fixture()
  f.workerEnv.ASANSHARE_IP_LIMIT = undefined
  assert.equal((await pages.fetch(incoming(), f.pagesEnv)).status, 503)
  f.workerEnv.ASANSHARE_IP_LIMIT = { async limit() { return { success: false } } }
  const response = await pages.fetch(incoming(), f.pagesEnv)
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('Retry-After'), '60')
  f.workerEnv.ASANSHARE_INGRESS_TOKEN = bridgeToken
  assert.equal((await pages.fetch(incoming(), f.pagesEnv)).status, 503)
  assert.equal(f.calls(), 0)
})
