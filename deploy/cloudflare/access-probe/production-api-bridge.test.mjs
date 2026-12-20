import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { productionPages, productionPrivateWorker } from './production-api-bridge.mjs'
const origin = 'https://asanshare.com'
const route = origin + '/api/v1/auth/csrf'
const callback = origin + '/api/v1/webhooks/email'
const bridge = Buffer.alloc(32, 1).toString('base64')
const ingress = Buffer.alloc(32, 2).toString('base64')
const secret = Buffer.alloc(32, 3)
const allow = { async limit() { return { success: true } } }
function edge(url = route, init = {}) {
  const headers = new Headers(init.headers)
  headers.set('CF-Connecting-IP', '192.0.2.1')
  const request = new Request(url, { ...init, headers })
  Object.defineProperty(request, 'cf', { value: { colo: 'TEST' } })
  return request
}
function signed(from = 'AsanShare <no-reply@asanshare.com>', override = {}) {
  const body = JSON.stringify({ type: 'email.delivered', data: { from, email_id: 'fixture' } })
  const timestamp = String(Math.floor(Date.now()/1000))
  const id = 'msg_fixture'
  const signature = createHmac('sha256', secret).update(id + '.' + timestamp + '.' + body).digest('base64')
  return { method: 'POST', body, headers: { 'Content-Type': 'application/json',
    'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': 'v1,' + signature, ...override } }
}
function harness(backend = async () => new Response('{}', { status: 200, headers: {'Content-Type':'application/json'} })) {
  const calls = []
  let innerCalls = 0
  const common = {
    ASANSHARE_PRODUCTION_API_ENABLED: 'true', ASANSHARE_PRODUCTION_BRIDGE_TOKEN: bridge,
    ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED: 'true',
    ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_SECRET: 'whsec_' + secret.toString('base64'),
  }
  const privateEnv = { ...common, ASANSHARE_PRODUCTION_INGRESS_TOKEN: ingress,
    ASANSHARE_PRODUCTION_AGGREGATE_LIMIT: allow, ASANSHARE_PRODUCTION_IP_LIMIT: allow,
    ASANSHARE_PRODUCTION_EMAIL_LIMIT: allow,
    ASANSHARE_PRODUCTION_API: { async fetch(r) { calls.push(r); return backend(r) } } }
  const publicEnv = { ...common, ASANSHARE_PRODUCTION_API_WORKER: {
    async fetch(r) { innerCalls++; return productionPrivateWorker.fetch(r, privateEnv) }
  }, ASSETS: { async fetch() { return new Response('asset') } } }
  return { calls, privateEnv, publicEnv, innerCalls: () => innerCalls }
}
test('default-deny and only exact canonical production API forwarded', async () => {
  const h = harness()
  for (const req of [edge('https://staging.asanshare.com/api/v1/auth/csrf'),
    edge('https://asanshare-production.pages.dev/api/v1/auth/csrf'), edge(origin + '/actuator/health'),
    edge(origin + '/api/v1/webhooks/stripe', { method: 'POST' }),
    edge(origin + '/api/v1/webhooks/email?x=1', signed()),
    new Request(route, { headers: {'CF-Connecting-IP':'192.0.2.1'} })])
    assert.equal((await productionPages.fetch(req, h.publicEnv)).status, 503)
  assert.equal((await productionPages.fetch(edge(), {})).status, 503)
  assert.equal((await productionPrivateWorker.fetch(edge(), h.privateEnv)).status, 503)
  assert.equal(h.calls.length, 0)
  assert.equal(await (await productionPages.fetch(edge(origin+'/'), h.publicEnv)).text(), 'asset')
})
test('two hops strip spoofed headers and only forward canonical credentials and client IP', async () => {
  const h = harness()
  const req = edge(route+'?x=1', { headers: { cookie:'JSESSIONID=x; CF_Authorization=bad', authorization:'Bearer test',
    'X-AsanShare-Edge-Token': 'bad', 'X-AsanShare-Bridge-Token':'bad', 'X-AsanShare-Bridge-IP':'192.0.2.9',
    'X-Forwarded-For':'192.0.2.8', 'Cf-Access-Jwt-Assertion':'bad', origin } })
  const response = await productionPages.fetch(req, h.publicEnv)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal(h.calls.length, 1)
  const actual = h.calls[0]
  assert.equal(actual.url, 'http://asanshare.com:8080/api/v1/auth/csrf?x=1')
  assert.equal(actual.headers.get('x-asanshare-edge-token'), ingress)
  assert.equal(actual.headers.get('x-asanshare-edge-client-ip'), '192.0.2.1')
  assert.equal(actual.headers.get('cookie'), 'JSESSIONID=x')
  assert.equal(actual.headers.get('authorization'), 'Bearer test')
  for (const name of ['x-forwarded-for','cf-access-jwt-assertion','x-asanshare-bridge-token','x-asanshare-bridge-ip'])
    assert.equal(actual.headers.get(name), null)
})
test('missing limit or reused credential denies private dispatch', async () => {
  const h = harness()
  h.privateEnv.ASANSHARE_PRODUCTION_IP_LIMIT = undefined
  assert.equal((await productionPages.fetch(edge(), h.publicEnv)).status, 503)
  h.privateEnv.ASANSHARE_PRODUCTION_IP_LIMIT = { async limit() { return { success: false } } }
  assert.equal((await productionPages.fetch(edge(), h.publicEnv)).status, 429)
  h.privateEnv.ASANSHARE_PRODUCTION_INGRESS_TOKEN = bridge
  assert.equal((await productionPages.fetch(edge(), h.publicEnv)).status, 503)
  assert.equal(h.calls.length, 0)
})
test('production signed callbacks isolate sender, raw body and headers at both hops', async () => {
  const h = harness()
  const wrong = signed('no-reply@mail.staging.asanshare.com')
  assert.equal((await productionPages.fetch(edge(callback, wrong), h.publicEnv)).status, 200)
  assert.equal(h.innerCalls(), 0)
  const invalid = signed(undefined, {'svix-signature':'v1,AAAA'})
  assert.equal((await productionPages.fetch(edge(callback, invalid), h.publicEnv)).status, 401)
  assert.equal(h.innerCalls(), 0)
  const valid = signed(undefined, { cookie:'JSESSIONID=x', authorization:'Bearer bad' })
  const response = await productionPages.fetch(edge(callback, valid), h.publicEnv)
  assert.equal(response.status, 200)
  assert.equal(h.calls.length, 1)
  const actual = h.calls[0]
  assert.equal(actual.url, 'http://asanshare.com:8080/api/v1/webhooks/email')
  assert.equal(await actual.text(), valid.body)
  assert.equal(actual.headers.get('svix-signature'), valid.headers['svix-signature'])
  assert.equal(actual.headers.get('cookie'), null)
  assert.equal(actual.headers.get('authorization'), null)
  assert.equal(actual.headers.get('x-asanshare-edge-token'), ingress)
  h.privateEnv.ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_SECRET = 'whsec_' + Buffer.alloc(32,4).toString('base64')
  assert.equal((await productionPages.fetch(edge(callback, signed()), h.publicEnv)).status, 401)
  assert.equal(h.calls.length, 1)
})
test('webhook independent enable and rate limits, never returns provider cookie or redirect', async () => {
  const h = harness(async () => new Response('{}',{headers:{'Set-Cookie':'JSESSIONID=x'}}))
  h.publicEnv.ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED = 'false'
  assert.equal((await productionPages.fetch(edge(callback, signed()), h.publicEnv)).status, 401)
  h.publicEnv.ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED = 'true'
  h.privateEnv.ASANSHARE_PRODUCTION_EMAIL_LIMIT = {async limit(){return {success:false}}}
  assert.equal((await productionPages.fetch(edge(callback, signed()), h.publicEnv)).status,429)
  h.privateEnv.ASANSHARE_PRODUCTION_EMAIL_LIMIT = allow
  const response = await productionPages.fetch(edge(callback, signed()),h.publicEnv)
  assert.equal(response.status,503)
  assert.equal(response.headers.get('set-cookie'),null)
})
