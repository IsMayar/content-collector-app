// Explicit opt-in overlay for a protected, frontend-only Cloudflare Pages staging build.
// Never use this overlay for a connected or public release.
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const disconnectedWorker = `export default {
  async fetch() {
    // No upstream is configured until the private ingress is reviewed and proven.
    // Never fall through to the SPA, forward credentials, or accept webhook writes.
    return new Response(JSON.stringify({ error: 'STAGING_API_UNAVAILABLE' }), {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Strict-Transport-Security': 'max-age=31536000',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  },
}
`

// Opt-in binding smoke test only. No incoming credentials or writes are forwarded.
// Keep the ordinary build disconnected; this mode is not a connected release.
const bindingProbeWorker = `export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    }
    if (url.origin === 'https://staging.asanshare.com' &&
        url.pathname === '/api/v1/auth/csrf' && !url.search &&
        request.method === 'GET' && env?.ASANSHARE_API_WORKER) {
      try {
        // A fresh, fixed request: never pass browser cookies, tokens or arbitrary paths.
        const upstream = await env.ASANSHARE_API_WORKER.fetch(
          new Request('https://staging.asanshare.com/api/v1/auth/csrf', { redirect: 'manual' })
        )
        if (upstream.status === 503 &&
            upstream.headers.get('Cache-Control') === 'no-store' &&
            !upstream.headers.has('Set-Cookie') && !upstream.headers.has('Location')) {
          headers['X-AsanShare-Binding-Probe'] = 'reachable'
          if (upstream.headers.get('X-AsanShare-Private-Probe') === 'healthy') {
            headers['X-AsanShare-Private-Probe'] = 'healthy'
          }
        }
        await upstream.body?.cancel()
      } catch {
        // Same safe response on missing or failed binding.
      }
    }
    return new Response(JSON.stringify({ error: 'STAGING_API_UNAVAILABLE' }), {
      status: 503, headers,
    })
  },
}
`
const bindingProbe = process.argv.includes('--binding-probe')
const accessCandidate = process.argv.includes('--access-candidate')
assert.ok(!(bindingProbe && accessCandidate), 'Choose only one staging overlay mode')
let worker = bindingProbe ? bindingProbeWorker : disconnectedWorker
if (accessCandidate) {
  const { output } = await import('./access-probe/build-candidates.mjs')
  worker = await readFile(resolve(output, 'pages-worker.mjs'), 'utf8')
}

const stagingMarker = '<meta name="asanshare-protected-staging" content="true">'
const manifestLink = /<link\b[^>]*\brel\s*=\s*["']manifest["'][^>]*>/gi

function protectStagingHtml(html) {
  assert.match(html, /<\/head\s*>/i, 'Expected HTML head in staging shell')
  assert.ok(!html.includes(stagingMarker), 'Unexpected existing staging marker')
  const protectedHtml = html.replace(manifestLink, '').replace(/<\/head\s*>/i, stagingMarker + '\n</head>')
  assert.ok(!protectedHtml.match(manifestLink), 'Staging must not request a PWA manifest')
  return protectedHtml
}

const fixture = '<html><head><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.svg"></head><body></body></html>'
const protectedFixture = protectStagingHtml(fixture)
assert.ok(protectedFixture.includes(stagingMarker))
assert.ok(!protectedFixture.includes('/manifest.webmanifest'))
assert.ok(protectedFixture.includes('<link rel="icon" href="/icon.svg">'))

const routes = { version: 1, include: ['/api', '/api/*'], exclude: [] }
const headers = `/*
  X-Robots-Tag: noindex, nofollow
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'
/build-info.json
  Cache-Control: no-store
/sw.js
  Cache-Control: no-cache
`

async function checkWorker(source) {
  const module = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
  for (const path of ['/api', '/api/v1/auth/csrf', '/api/v1/webhooks/email', '/api/v1/webhooks/stripe']) {
    for (const method of ['GET', 'POST', 'OPTIONS']) {
      const response = await module.default.fetch(new Request('https://staging.asanshare.com' + path, { method }))
      assert.equal(response.status, 503)
      assert.equal(response.headers.get('Cache-Control'), 'no-store')
      assert.match(response.headers.get('Content-Type'), /^application\/json/)
      assert.equal(response.headers.get('Location'), null)
      assert.equal(response.headers.get('Set-Cookie'), null)
      assert.equal((await response.json()).error, 'STAGING_API_UNAVAILABLE')
    }
  }
}
await checkWorker(disconnectedWorker)
await checkWorker(bindingProbeWorker)
if (accessCandidate) await checkWorker(worker)
const probe = (await import('data:text/javascript;base64,' + Buffer.from(bindingProbeWorker).toString('base64'))).default
let calls = 0
const env = { ASANSHARE_API_WORKER: { async fetch(request) {
  calls++
  assert.equal(request.url, 'https://staging.asanshare.com/api/v1/auth/csrf')
  assert.equal(request.method, 'GET')
  assert.equal([...request.headers].length, 0)
  return new Response('unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
} } }
const valid = new Request('https://staging.asanshare.com/api/v1/auth/csrf', {
  headers: { Cookie: 'synthetic', Authorization: 'Bearer synthetic' },
})
const result = await probe.fetch(valid, env)
assert.equal(result.status, 503)
assert.equal(result.headers.get('X-AsanShare-Binding-Probe'), 'reachable')
assert.equal(calls, 1)
for (const req of [
  new Request('https://asanshare.pages.dev/api/v1/auth/csrf'),
  new Request('https://staging.asanshare.com/api/v1/auth/csrf?x=1'),
  new Request('https://staging.asanshare.com/api/v1/auth/csrf', { method: 'POST' }),
  new Request('https://staging.asanshare.com/api/v1/webhooks/email'),
]) {
  assert.equal((await probe.fetch(req, env)).headers.get('X-AsanShare-Binding-Probe'), null)
}
assert.equal(calls, 1)
const privateResult = await probe.fetch(valid, { ASANSHARE_API_WORKER: { async fetch() {
  return new Response('unavailable', { status: 503, headers: {
    'Cache-Control': 'no-store', 'X-AsanShare-Private-Probe': 'healthy',
  } })
} } })
assert.equal(privateResult.status, 503)
assert.equal(privateResult.headers.get('X-AsanShare-Private-Probe'), 'healthy')
assert.equal(result.headers.get('X-AsanShare-Private-Probe'), null)
for (const binding of [
  { async fetch() { throw new Error('unavailable') } },
  { async fetch() { return new Response('unexpected', { status: 200 }) } },
  { async fetch() { return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store', 'Set-Cookie': 'synthetic=value', 'X-AsanShare-Private-Probe': 'healthy' } }) } },
]) {
  const failure = await probe.fetch(valid, { ASANSHARE_API_WORKER: binding })
  assert.equal(failure.status, 503)
  assert.equal(failure.headers.get('X-AsanShare-Binding-Probe'), null)
  assert.equal(failure.headers.get('Set-Cookie'), null)
  assert.equal(failure.headers.get('X-AsanShare-Private-Probe'), null)
}
if (process.argv.includes('--self-test')) {
  console.log('PASS: disconnected staging API fails closed')
} else {
  const dist = resolve(process.argv[2] || 'frontend/dist')
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  assert.match(sha, /^[a-f0-9]{40}$/)
  if (process.env.CF_PAGES_COMMIT_SHA) assert.equal(sha, process.env.CF_PAGES_COMMIT_SHA)
  assert.equal(execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim(), '', 'Tracked checkout must be clean')
  const robots = await readFile(resolve(dist, 'robots.txt'), 'utf8')
  assert.match(robots, /^Disallow: \/\s*$/m, 'Staging must have blank VITE_PUBLIC_ORIGIN')
  for (const file of ['index.html', 'private.html', 'pricing/index.html', 'privacy/index.html', 'terms/index.html']) {
    const html = await readFile(resolve(dist, file), 'utf8')
    assert.match(html, /<meta\s+name="robots"\s+content="noindex, nofollow"\s*\/?\s*>/i, file + ' must be noindex')
  }
  // Do not overwrite existing provider routing or deploy a partially prepared output.
  for (const name of ['_worker.js', '_routes.json', '_headers', 'build-info.json']) {
    assert.ok(!(await readdir(dist)).includes(name), 'Unexpected existing overlay file: ' + name)
  }
  // All generated HTML shells share the staging-only PWA policy. Keep source and
  // ordinary production builds unchanged; apply before computing artifact digests.
  async function protectHtmlTree(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = resolve(dir, entry.name)
      if (entry.isDirectory()) await protectHtmlTree(path)
      else if (entry.isFile() && entry.name.endsWith('.html')) {
        const html = await readFile(path, 'utf8')
        // The standalone offline document has an implicit head and no app
        // bootstrap. Preserve it, but fail closed if that assumption changes.
        if (path === resolve(dist, 'offline.html')) {
          assert.ok(!html.match(manifestLink), 'Offline document must not request a manifest')
          assert.doesNotMatch(html, /<script\b/i, 'Offline document must remain script-free')
        } else {
          await writeFile(path, protectStagingHtml(html))
        }
      }
    }
  }
  await protectHtmlTree(dist)
  await writeFile(resolve(dist, '_worker.js'), worker, { flag: 'wx' })
  await writeFile(resolve(dist, '_routes.json'), JSON.stringify(routes, null, 2) + '\n', { flag: 'wx' })
  await writeFile(resolve(dist, '_headers'), headers, { flag: 'wx' })
  const hash = createHash('sha256')
  async function digestTree(dir, prefix = '') {
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const relative = prefix + entry.name
      if (entry.isDirectory()) await digestTree(resolve(dir, entry.name), relative + '/')
      else {
        assert.ok(entry.isFile(), 'Unexpected artifact entry: ' + relative)
        const bytes = await readFile(resolve(dir, entry.name))
        hash.update(JSON.stringify([relative, createHash('sha256').update(bytes).digest('hex')]) + '\n')
      }
    }
  }
  await digestTree(dist)
  await writeFile(resolve(dist, 'build-info.json'), JSON.stringify({ gitSha: sha, artifactSha256: hash.digest('hex'), scope: 'frontend-only-protected-staging', api: 'disabled', ...(bindingProbe ? { bindingProbe: true } : {}), ...(accessCandidate ? { accessCandidate: true, api: 'disabled-by-default' } : {}) }, null, 2) + '\n', { flag: 'wx' })
  console.log('Prepared protected staging artifact. Access protection must be configured before deployment.')
}
