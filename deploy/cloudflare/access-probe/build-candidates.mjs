// Offline candidate packaging only. No provider credentials, network or deploy command.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

// Reuse the exact Rolldown version already resolved by frontend/package-lock.json.
const requireFrontend = createRequire(new URL('../../../frontend/package.json', import.meta.url))
const { rolldown } = await import(pathToFileURL(requireFrontend.resolve('rolldown')).href)
export const output = await mkdtemp(join(tmpdir(), 'asanshare-ingress-candidate-'))
const digests = {}
for (const [entry, filename] of [['pages-entry.mjs', 'pages-worker.mjs'], ['private-entry.mjs', 'private-worker.mjs'], ['production-pages-entry.mjs', 'production-pages-worker.mjs'], ['production-private-entry.mjs', 'production-private-worker.mjs']]) {
  const bundle = await rolldown({
    input: fileURLToPath(new URL(entry, import.meta.url)),
    platform: 'browser',
  })
  try {
    const { output: chunks } = await bundle.generate({ format: 'es', sourcemap: false, inlineDynamicImports: true })
    assert.equal(chunks.length, 1, 'Candidate must be a self-contained module')
    const chunk = chunks[0]
    assert.equal(chunk.type, 'chunk')
    assert.deepEqual(chunk.imports, [], 'Unexpected external import')
    assert.deepEqual(chunk.dynamicImports, [], 'Unexpected dynamic import')
    const file = join(output, filename)
    await writeFile(file, chunk.code, { flag: 'wx' })
    const worker = (await import(pathToFileURL(file).href)).default
    const production = filename.startsWith('production-')
    const request = new Request((production ? 'https://asanshare.com' : 'https://staging.asanshare.com') + '/api/v1/auth/csrf')
    const response = await worker.fetch(request, {})
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await response.json(), { error: production ? 'API_UNAVAILABLE' : 'STAGING_API_UNAVAILABLE' })
    digests[filename] = createHash('sha256').update(chunk.code).digest('hex')
  } finally { await bundle.close() }
}
await writeFile(join(output, 'candidate-info.json'), JSON.stringify({ scope: 'offline-review-only', forwarding: 'disabled-by-default', sha256: digests }, null, 2) + '\n', { flag: 'wx' })
console.log('Candidate packaging verified; no deployment:', output)
console.log(JSON.stringify(digests))
