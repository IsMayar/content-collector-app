import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createAccessProbe } from './access-probe.mjs'

const issuer = 'https://fixture.cloudflareaccess.com'
const audience = 'a'.repeat(64)
const url = 'https://staging.asanshare.com/api/v1/auth/csrf'
const env = { ASANSHARE_ACCESS_PROBE_ENABLED: 'true', ASANSHARE_ACCESS_ISSUER: issuer, ASANSHARE_ACCESS_AUDIENCE: audience }
const { privateKey, publicKey } = await generateKeyPair('RS256')
const other = await generateKeyPair('RS256')
const jwk = { ...await exportJWK(publicKey), kid: 'fixture', alg: 'RS256', use: 'sig' }
const keys = createLocalJWKSet({ keys: [jwk] })
const worker = createAccessProbe((expected) => { assert.equal(expected, issuer); return keys })
const now = Math.floor(Date.now()/1000)
const payload = { iss: issuer, aud: [audience], iat: now, nbf: now-10, exp: now+300, type: 'app', sub: 'synthetic-user', email: 'fixture@example.test' }
async function token(overrides = {}, key = privateKey) {
  return new SignJWT({ ...payload, ...overrides }).setProtectedHeader({ alg: 'RS256', kid: 'fixture', typ: 'JWT' }).sign(key)
}
async function check(value, verified, options = {}) {
  const headers = value ? { 'Cf-Access-Jwt-Assertion': value } : {}
  const response = await worker.fetch(new Request(options.url || url, { method: options.method || 'GET', headers }), options.env || env)
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('X-AsanShare-Access-Probe'), verified ? 'verified' : null)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
}
test('valid human application assertion only produces a fixed marker', async () => {
  const signed = await token()
  await check(signed, true)
  for (const options of [
    { url: url + '?q=1' }, { url: 'https://asanshare.pages.dev/api/v1/auth/csrf' },
    { url: 'https://staging.asanshare.com/api/v1/webhooks/stripe' }, { method: 'POST' },
    { env: { ...env, ASANSHARE_ACCESS_PROBE_ENABLED: 'false' } },
    { env: { ...env, ASANSHARE_ACCESS_ISSUER: 'https://fixture.cloudflareaccess.com.evil.test' } },
  ]) await check(signed, false, options)
})
test('reject wrong issuer/audience, missing identity, global or metadata token, bad signature, future or expired claims', async () => {
  for (const overrides of [
    { iss: 'https://evil.test' }, { aud: ['b'.repeat(64)] }, { type: 'meta' }, { type: 'org' },
    { sub: '' }, { email: undefined }, { exp: now-1 }, { nbf: now+600 }, { iat: now+600 },
    { exp: undefined }, { nbf: undefined }, { iat: undefined },
  ]) await check(await token(overrides), false)
  await check(await token({}, other.privateKey), false)
  await check(null, false)
  await check('a.b.c', false)
  await check('a'.repeat(8193), false)
  await check(await token() + ',' + await token(), false)
  const none = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url') + '.' +
    Buffer.from(JSON.stringify(payload)).toString('base64url') + '.x'
  await check(none, false)
})

test('diagnostics expose only fixed categories on the exact disconnected staging probe', async () => {
  const signed = await token()
  for (const [configuration, assertion, expected] of [
    [{}, signed, 'probe-disabled'],
    [{ ...env, ASANSHARE_ACCESS_AUDIENCE: '' }, signed, 'configuration-invalid'],
    [env, null, 'assertion-missing'],
    [env, 'a.b.c', 'assertion-rejected'],
    [env, signed, 'verified'],
    [{ ...env, ASANSHARE_API_FORWARDING_ENABLED: 'true' }, signed, null],
  ]) {
    const response = await worker.fetch(new Request(url, {
      headers: assertion ? { 'Cf-Access-Jwt-Assertion': assertion } : {},
    }), configuration)
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('X-AsanShare-Access-Diagnostic'), expected)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.equal(response.headers.get('Set-Cookie'), null)
    assert.deepEqual(await response.json(), { error: 'STAGING_API_UNAVAILABLE' })
    assert.ok(!JSON.stringify([...response.headers]).includes(signed))
  }
  for (const [target, method] of [
    [url + '?x=1', 'GET'],
    ['https://asanshare.pages.dev/api/v1/auth/csrf', 'GET'],
    ['https://staging.asanshare.com/api/v1/webhooks/stripe', 'GET'],
    [url, 'POST'],
  ]) {
    const response = await worker.fetch(new Request(target, { method }), env)
    assert.equal(response.headers.get('X-AsanShare-Access-Diagnostic'), null)
  }
})
