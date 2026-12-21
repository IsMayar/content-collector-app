// Offline canonical-production candidate. No publication or provider credentials.
// Keep the initial production artifact noindex until the hosted acceptance gate.
import assert from 'node:assert/strict'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { output } from './access-probe/build-candidates.mjs'
const worker = await readFile(resolve(output, 'production-pages-worker.mjs'), 'utf8')
const mod = (await import('data:text/javascript;base64,' + Buffer.from(worker).toString('base64'))).default
for (const host of ['https://asanshare.com', 'https://asanshare-production.pages.dev', 'https://staging.asanshare.com']) {
  const response = await mod.fetch(new Request(host + '/api/v1/auth/csrf'), {})
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('set-cookie'), null)
}
if (process.argv.includes('--self-test')) {
  console.log('PASS: production candidate denies all unconfigured API forwarding')
} else {
  const dist = resolve(process.argv[2] || 'frontend/dist')
  const markers = await readdir(dist)
  for (const file of ['_worker.js','_routes.json','_headers','build-info.json'])
    assert.ok(!markers.includes(file), 'Existing overlay: ' + file)
  assert.match(await readFile(resolve(dist,'robots.txt'),'utf8'), /^Disallow: \/\s*$/m,
    'Build initial production with VITE_PUBLIC_ORIGIN blank to keep noindex until acceptance')
  assert.match(await readFile(resolve(dist,'private.html'),'utf8'), /name="robots"\s+content="noindex, nofollow"/i)
  await writeFile(resolve(dist, '_worker.js'), worker, { flag:'wx' })
  // Route alternate host and every path through the canonical origin guard.
  await writeFile(resolve(dist,'_routes.json'), JSON.stringify({version:1,include:['/*'],exclude:[]},null,2)+'\n',{flag:'wx'})
  await writeFile(resolve(dist,'_headers'), `/*
  X-Robots-Tag: noindex, nofollow
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'
/sw.js
  Cache-Control: no-cache
`,{flag:'wx'})
  console.log('Prepared production Pages candidate. Do not connect public DNS before acceptance.')
}
