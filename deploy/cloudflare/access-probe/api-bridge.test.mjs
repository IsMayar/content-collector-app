import test from 'node:test'
import assert from 'node:assert/strict'
import { createPagesBridge, createPrivateBridge, createPagesBindingProbe, createPrivateBindingProbe } from './api-bridge.mjs'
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


const probeUrl = 'https://staging.asanshare.com/api/v1/auth/csrf'
const marker = 'X-AsanShare-Bridge-Probe'
const pageProbe = createPagesBindingProbe(verify)
const privateProbe = createPrivateBindingProbe(verify)
function probeRequest(target = probeUrl, method = 'GET', edge = true) {
  const request = new Request(target, { method, headers: {
    'Cf-Access-Jwt-Assertion': access, 'CF-Connecting-IP': '2001:db8::1',
    Cookie: 'CF_Authorization=private; JSESSIONID=abc', Authorization: 'Bearer fixture',
    'X-AsanShare-Bridge-Token': 'spoof', 'X-AsanShare-Bridge-IP': '192.0.2.1',
    'X-AsanShare-Edge-Token': 'spoof',
  } })
  if (edge) Object.defineProperty(request, 'cf', { value: { colo: 'fixture' } })
  return request
}
function probeFixture() {
  const f = fixture()
  for (const e of [f.pagesEnv, f.workerEnv]) {
    e.ASANSHARE_API_FORWARDING_ENABLED = 'false'
    e.ASANSHARE_BRIDGE_PROBE_ENABLED = 'true'
  }
  let calls = 0
  f.pagesEnv.ASANSHARE_API_WORKER = { async fetch(request) {
    calls++
    assert.equal(request.url, probeUrl)
    assert.equal(request.method, 'GET')
    assert.equal(request.body, null)
    assert.deepEqual([...request.headers.keys()].sort(), [
      'cf-access-jwt-assertion', 'x-asanshare-bridge-ip', 'x-asanshare-bridge-token',
    ])
    assert.equal(request.headers.get('X-AsanShare-Bridge-Token'), bridgeToken)
    assert.equal(request.headers.get('X-AsanShare-Bridge-IP'), '2001:db8::1')
    return privateProbe.fetch(request, f.workerEnv)
  } }
  return { ...f, bindingCalls: () => calls }
}
test('disconnected two-hop probe authenticates both sides and exercises three limits without VPC traffic', async () => {
  const f = probeFixture()
  const response = await pageProbe.fetch(probeRequest(), f.pagesEnv)
  assert.equal(response.status, 503)
  assert.equal(response.headers.get(marker), 'verified')
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
  assert.equal(f.bindingCalls(), 1)
  assert.equal(f.limits.length, 3)
  assert.equal(f.calls(), 0)
})
test('probe is opt-in and scoped to exact GET with both forwarding flags false', async () => {
  const f = probeFixture()
  for (const [request, env] of [
    [probeRequest(), { ...f.pagesEnv, ASANSHARE_BRIDGE_PROBE_ENABLED: 'false' }],
    [probeRequest(), { ...f.pagesEnv, ASANSHARE_API_FORWARDING_ENABLED: 'true' }],
    [probeRequest(), { ...f.pagesEnv, ASANSHARE_API_FORWARDING_ENABLED: undefined }],
    [probeRequest(probeUrl + '?x=1'), f.pagesEnv],
    [probeRequest(probeUrl, 'POST'), f.pagesEnv],
    [probeRequest('https://asanshare.pages.dev/api/v1/auth/csrf'), f.pagesEnv],
    [probeRequest('https://staging.asanshare.com/api/v1/webhooks/stripe'), f.pagesEnv],
  ]) assert.equal((await pageProbe.fetch(request, env)).headers.get(marker), null)
  assert.equal((await pageProbe.fetch(probeRequest(probeUrl, 'GET', false), f.pagesEnv)).headers.get(marker), 'pages-auth')
  assert.equal(f.bindingCalls(), 0)
  const direct = await privateProbe.fetch(probeRequest(), f.workerEnv)
  assert.equal(direct.headers.get(marker), null)
  assert.equal(f.calls(), 0)
})
test('binding probe fails closed on mismatched secrets, disabled worker, denied limits and unsafe responses', async () => {
  const f = probeFixture()
  f.workerEnv.ASANSHARE_BRIDGE_TOKEN = Buffer.alloc(32, 3).toString('base64')
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'binding-unverified')
  f.workerEnv.ASANSHARE_BRIDGE_TOKEN = bridgeToken
  f.workerEnv.ASANSHARE_BRIDGE_PROBE_ENABLED = 'false'
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'binding-unverified')
  f.workerEnv.ASANSHARE_BRIDGE_PROBE_ENABLED = 'true'
  f.workerEnv.ASANSHARE_IP_LIMIT = { async limit() { return { success: false } } }
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'worker-rate')
  f.pagesEnv.ASANSHARE_API_WORKER = { async fetch() {
    return new Response('fixture', { status: 503, headers: {
      'Cache-Control': 'no-store', 'Set-Cookie': 'unexpected=value', [marker]: 'verified',
    } })
  } }
  const response = await pageProbe.fetch(probeRequest(), f.pagesEnv)
  assert.equal(response.headers.get(marker), 'binding-unverified')
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.equal(f.calls(), 0)
})


const healthMarker = 'X-AsanShare-Private-Probe'
const modeHeader = 'X-AsanShare-VPC-Probe-Request'
function healthFixture() {
  const f = fixture()
  for (const env of [f.pagesEnv, f.workerEnv]) {
    env.ASANSHARE_API_FORWARDING_ENABLED = 'false'
    env.ASANSHARE_BRIDGE_PROBE_ENABLED = 'true'
    env.ASANSHARE_VPC_PROBE_ENABLED = 'true'
  }
  // Exercise the private probe entry path, not the disabled forwarding factory.
  f.pagesEnv.ASANSHARE_API_WORKER = { async fetch(request) {
    const expected = ['cf-access-jwt-assertion', 'x-asanshare-bridge-ip', 'x-asanshare-bridge-token']
    if (f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED === 'true') expected.push('x-asanshare-vpc-probe-request')
    assert.deepEqual([...request.headers.keys()].sort(), expected.sort())
    assert.equal(request.headers.get(modeHeader), f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED === 'true' ? 'health-v1' : null)
    return privateProbe.fetch(request, f.workerEnv)
  } }
  let calls = 0
  let reply = () => new Response('{"status":"UP","details":{"internal":"never exposed"}}', {
    headers: { 'Content-Type': 'application/json' },
  })
  f.workerEnv.ASANSHARE_API = { async fetch(request) {
    calls++
    assert.equal(request.url, 'http://staging.asanshare.com:8080/actuator/health')
    assert.equal(request.method, 'GET')
    assert.equal(request.redirect, 'manual')
    assert.equal(request.body, null)
    assert.deepEqual([...request.headers.keys()], [])
    return reply()
  } }
  return { ...f, healthCalls: () => calls, setReply: fn => { reply = fn } }
}
test('authenticated opt-in health probe returns only fixed markers and disconnected response', async () => {
  const f = healthFixture()
  const response = await pageProbe.fetch(probeRequest(), f.pagesEnv)
  assert.equal(response.status, 503)
  assert.equal(response.headers.get(marker), 'verified')
  assert.equal(response.headers.get(healthMarker), 'healthy')
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
  assert.equal(f.healthCalls(), 1)
  assert.equal(f.limits.length, 3)
})
test('health requires both opt-ins and authentication; a browser mode header cannot activate it', async () => {
  const f = healthFixture()
  f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED = 'false'
  const spoof = probeRequest()
  spoof.headers.set(modeHeader, 'health-v1')
  const response = await pageProbe.fetch(spoof, f.pagesEnv)
  assert.equal(response.headers.get(marker), 'verified')
  assert.equal(response.headers.get(healthMarker), null)
  f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED = 'true'
  f.workerEnv.ASANSHARE_VPC_PROBE_ENABLED = 'false'
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'vpc-unverified')
  f.workerEnv.ASANSHARE_VPC_PROBE_ENABLED = 'true'
  const badJwt = probeRequest()
  badJwt.headers.set('Cf-Access-Jwt-Assertion', 'invalid')
  assert.equal((await pageProbe.fetch(badJwt, f.pagesEnv)).headers.get(healthMarker), null)
  assert.equal((await pageProbe.fetch(probeRequest(probeUrl, 'GET', false), f.pagesEnv)).headers.get(healthMarker), null)
  const direct = probeRequest()
  direct.headers.set(modeHeader, 'health-v1')
  assert.equal((await privateProbe.fetch(direct, f.workerEnv)).headers.get(healthMarker), null)
  f.workerEnv.ASANSHARE_BRIDGE_TOKEN = Buffer.alloc(32, 3).toString('base64')
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(healthMarker), null)
  f.workerEnv.ASANSHARE_BRIDGE_TOKEN = bridgeToken
  f.workerEnv.ASANSHARE_IP_LIMIT = { async limit() { return { success: false } } }
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'worker-rate')
  for (const request of [probeRequest(probeUrl + '?x=1'), probeRequest(probeUrl, 'POST'),
    probeRequest('https://asanshare.pages.dev/api/v1/auth/csrf')]) {
    assert.equal((await pageProbe.fetch(request, f.pagesEnv)).headers.get(healthMarker), null)
  }
  assert.equal(f.healthCalls(), 0)
})
test('unhealthy, redirected, oversized or failed upstream never produces healthy marker', async () => {
  const f = healthFixture()
  for (const reply of [
    () => new Response('{"status":"DOWN"}', { headers: { 'Content-Type': 'application/json' } }),
    () => new Response(null, { status: 302, headers: { Location: 'https://example.invalid' } }),
    () => new Response('{"status":"UP"}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'unexpected=value' } }),
    () => new Response('x'.repeat(4097), { headers: { 'Content-Type': 'application/json' } }),
    () => { throw new Error('unavailable') },
  ]) {
    f.setReply(reply)
    const response = await pageProbe.fetch(probeRequest(), f.pagesEnv)
    assert.equal(response.status, 503)
    assert.equal(response.headers.get(marker), 'vpc-unverified')
    assert.equal(response.headers.get(healthMarker), null)
    assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
  }
  assert.equal(f.healthCalls(), 5)
})
test('Pages rejects unsolicited or unsafe health markers and conflicting forwarding flags', async () => {
  const f = healthFixture()
  f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED = 'false'
  f.pagesEnv.ASANSHARE_API_WORKER = { async fetch() {
    return new Response('fixture', { status: 503, headers: {
      'Cache-Control': 'no-store', [marker]: 'verified', [healthMarker]: 'healthy',
    } })
  } }
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(marker), 'binding-unverified')
  f.pagesEnv.ASANSHARE_VPC_PROBE_ENABLED = 'true'
  f.pagesEnv.ASANSHARE_API_WORKER = { async fetch() {
    return new Response('fixture', { status: 503, headers: {
      'Cache-Control': 'no-store', [marker]: 'verified', [healthMarker]: 'healthy', Location: 'https://example.invalid',
    } })
  } }
  assert.equal((await pageProbe.fetch(probeRequest(), f.pagesEnv)).headers.get(healthMarker), null)
  f.pagesEnv.ASANSHARE_API_FORWARDING_ENABLED = 'true'
  f.workerEnv.ASANSHARE_API_FORWARDING_ENABLED = 'true'
  assert.equal((await pages.fetch(incoming(), f.pagesEnv)).status, 503)
  assert.equal((await worker.fetch(incoming(), f.workerEnv)).status, 503)
  assert.equal(f.healthCalls(), 0)
})

const emailUrl = 'https://staging.asanshare.com/api/v1/webhooks/email'
const signingKey = Buffer.alloc(32, 9)
const signingSecret = 'whsec_' + signingKey.toString('base64')
const emailBody = JSON.stringify({ type: 'email.delivered', data: {
  from: 'AsanShare <no-reply@mail.staging.asanshare.com>', email_id: 'synthetic',
} })
async function signedEmail({
  target = emailUrl, method = 'POST', payload = emailBody,
  timestamp = String(Math.floor(Date.now() / 1000)), edge = true,
  headers = {}, corrupt = false,
} = {}) {
  const { createHmac } = await import('node:crypto')
  const id = 'msg_fixture'
  const signature = createHmac('sha256', signingKey).update(id + '.' + timestamp + '.').update(payload).digest('base64')
  const request = new Request(target, { method, ...(method === 'GET' ? {} : { body: payload }), headers: {
    'Content-Type': 'application/json', 'svix-id': id, 'svix-timestamp': timestamp,
    'svix-signature': 'v1,' + (corrupt ? Buffer.alloc(32).toString('base64') : signature),
    'CF-Connecting-IP': '2001:db8::1', Cookie: 'secret=spoof', Authorization: 'Bearer spoof',
    'Cf-Access-Jwt-Assertion': 'spoof', 'X-AsanShare-Edge-Token': 'spoof',
    'X-AsanShare-Bridge-Token': 'spoof', 'X-AsanShare-Bridge-IP': '192.0.2.1', ...headers,
  } })
  if (edge) Object.defineProperty(request, 'cf', { value: { colo: 'fixture' } })
  return request
}
function emailFixture() {
  const f = fixture()
  for (const e of [f.pagesEnv, f.workerEnv]) {
    e.ASANSHARE_EMAIL_WEBHOOK_ENABLED = 'true'
    e.ASANSHARE_EMAIL_WEBHOOK_SECRET = signingSecret
  }
  let calls = 0
  f.workerEnv.ASANSHARE_API = { async fetch(request) {
    calls++
    assert.equal(request.url, 'http://staging.asanshare.com:8080/api/v1/webhooks/email')
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.get('X-AsanShare-Edge-Token'), ingressToken)
    assert.equal(request.headers.get('X-AsanShare-Edge-Client-IP'), '2001:db8::1')
    for (const name of ['Cookie', 'Authorization', 'Cf-Access-Jwt-Assertion',
      'X-AsanShare-Bridge-Token', 'X-AsanShare-Bridge-IP', 'CF-Connecting-IP'])
      assert.equal(request.headers.get(name), null)
    assert.equal(request.headers.get('svix-id'), 'msg_fixture')
    assert.match(request.headers.get('svix-signature'), /^v1,/)
    assert.equal(await request.text(), emailBody)
    return new Response('{"accepted":true}')
  } }
  return { ...f, calls: () => calls }
}
test('exact email route works without Access JWT only after both signatures and bridge authentication', async () => {
  const f = emailFixture()
  const response = await pages.fetch(await signedEmail(), f.pagesEnv)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { accepted: true })
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(f.calls(), 1)
  assert.equal(f.limits.length, 3)
})
test('email route rejects disabled gates, missing key, wrong path or verb, tampering, stale signatures and oversized input', async () => {
  const f = emailFixture()
  for (const options of [
    { corrupt: true }, { timestamp: '1' }, { timestamp: String(Math.floor(Date.now() / 1000) + 600) },
    { target: emailUrl + '?a=1' }, { target: emailUrl + '/' },
    { target: emailUrl.replace('email', 'stripe') }, { target: emailUrl.replace('staging.asanshare.com', 'asanshare.pages.dev') },
    { method: 'GET' }, { edge: false }, { payload: 'x'.repeat(65537) },
    { headers: { 'Content-Type': 'text/plain' } }, { headers: { 'Content-Encoding': 'gzip' } },
    { headers: { 'svix-id': '' } }, { headers: { 'Content-Length': '65537' } },
  ]) assert.ok((await pages.fetch(await signedEmail(options), f.pagesEnv)).status >= 400)
  for (const options of [
    { ASANSHARE_EMAIL_WEBHOOK_ENABLED: 'false' }, { ASANSHARE_EMAIL_WEBHOOK_SECRET: '' },
  ]) {
    assert.ok((await pages.fetch(await signedEmail(), { ...f.pagesEnv, ...options })).status >= 400)
  }
  f.workerEnv.ASANSHARE_EMAIL_WEBHOOK_ENABLED = 'false'
  assert.ok((await pages.fetch(await signedEmail(), f.pagesEnv)).status >= 400)
  f.workerEnv.ASANSHARE_EMAIL_WEBHOOK_ENABLED = 'true'
  f.workerEnv.ASANSHARE_EMAIL_WEBHOOK_SECRET = 'whsec_' + Buffer.alloc(32, 8).toString('base64')
  assert.ok((await pages.fetch(await signedEmail(), f.pagesEnv)).status >= 400)
  assert.equal(f.calls(), 0)
})
test('valid but unrelated sender is ignored; private route and denied limiter cannot reach origin', async () => {
  const f = emailFixture()
  assert.equal((await pages.fetch(await signedEmail({ payload: emailBody.replace('mail.staging.asanshare.com', 'example.com') }), f.pagesEnv)).status, 200)
  assert.equal((await worker.fetch(await signedEmail(), f.workerEnv)).status, 503)
  f.workerEnv.ASANSHARE_IP_LIMIT = { async limit() { return { success: false } } }
  assert.equal((await pages.fetch(await signedEmail(), f.pagesEnv)).status, 429)
  assert.equal(f.calls(), 0)
})
