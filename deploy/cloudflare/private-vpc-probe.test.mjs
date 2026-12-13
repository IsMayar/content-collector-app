import test from 'node:test'
import assert from 'node:assert/strict'
import worker from './private-vpc-probe.mjs'

const url = 'https://staging.asanshare.com/api/v1/auth/csrf'
const enabled = 'true'
const healthy = () => new Response('{"status":"UP","details":{"fixture":"private"}}', {
  headers: { 'Content-Type': 'application/vnd.spring-boot.actuator.v3+json' },
})
test('only exact synthetic health request is sent, with no credentials or redirect following', async () => {
  let calls = 0
  const env = { ASANSHARE_VPC_PROBE_ENABLED: enabled, ASANSHARE_API: { async fetch(request) {
    calls++
    assert.equal(request.url, 'http://staging.asanshare.com:8080/actuator/health')
    assert.equal(request.method, 'GET')
    assert.equal(request.redirect, 'manual')
    assert.deepEqual([...request.headers], [])
    assert.equal(request.body, null)
    return healthy()
  } } }
  const result = await worker.fetch(new Request(url, { headers: {
    Cookie: 'synthetic=private', Authorization: 'Bearer synthetic', 'X-AsanShare-Edge-Token': 'synthetic',
  } }), env)
  assert.equal(result.status, 503)
  assert.equal(result.headers.get('X-AsanShare-Private-Probe'), 'healthy')
  assert.equal(result.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await result.json(), { error: 'STAGING_API_UNAVAILABLE' })
  for (const request of [
    new Request(url + '?q=1'),
    new Request(url, { method: 'POST' }),
    new Request('https://asanshare.pages.dev/api/v1/auth/csrf'),
    new Request('https://staging.asanshare.com/api/v1/webhooks/stripe', { method: 'POST' }),
    new Request('https://staging.asanshare.com/actuator/health'),
  ]) {
    const rejected = await worker.fetch(request, env)
    assert.ok([404, 503].includes(rejected.status))
    assert.equal(rejected.headers.get('X-AsanShare-Private-Probe'), null)
  }
  assert.equal(calls, 1)
  const disabled = await worker.fetch(new Request(url), { ...env, ASANSHARE_VPC_PROBE_ENABLED: 'false' })
  assert.equal(disabled.status, 503)
  assert.equal(disabled.headers.get('X-AsanShare-Private-Probe'), null)
  assert.equal(calls, 1)
})
test('missing binding, bad payloads, redirects, cookies and exceptions fail closed', async () => {
  const factories = [
    () => { throw new Error('synthetic failure') },
    () => new Response(null, { status: 302, headers: { Location: 'https://example.com' } }),
    () => new Response('{"status":"UP"}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'fixture=x' } }),
    () => new Response('{"status":"DOWN"}', { headers: { 'Content-Type': 'application/json' } }),
    () => new Response('x'.repeat(4097), { headers: { 'Content-Type': 'application/json' } }),
    () => new Response('malformed', { headers: { 'Content-Type': 'application/json' } }),
    () => new Response('{"status":"UP"}'),
    () => new Response('{"status":"UP"}', { status: 500, headers: { 'Content-Type': 'application/json' } }),
  ]
  for (const factory of factories) {
    const result = await worker.fetch(new Request(url), {
      ASANSHARE_VPC_PROBE_ENABLED: enabled, ASANSHARE_API: { fetch: factory },
    })
    assert.equal(result.status, 503)
    assert.equal(result.headers.get('X-AsanShare-Private-Probe'), null)
    assert.equal(result.headers.get('Location'), null)
    assert.equal(result.headers.get('Set-Cookie'), null)
    assert.deepEqual(await result.json(), { error: 'STAGING_API_UNAVAILABLE' })
  }
  assert.equal((await worker.fetch(new Request(url), {})).status, 503)
})
