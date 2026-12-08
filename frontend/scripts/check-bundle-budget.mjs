import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = resolve('dist')
const manifest = JSON.parse(
  await readFile(resolve(root, '.vite/manifest.json'), 'utf8'),
)
const entry = Object.keys(manifest).find(
  (key) => manifest[key].isEntry && key === 'index.html',
)
if (!entry) throw new Error('Missing production entry in Vite manifest')
const seen = new Set()
const initial = new Set()
function visit(key) {
  if (seen.has(key)) return
  seen.add(key)
  const asset = manifest[key]
  if (!asset) throw new Error('Missing imported chunk: ' + key)
  initial.add(asset.file)
  for (const css of asset.css || []) initial.add(css)
  for (const dependency of asset.imports || []) visit(dependency)
}
visit(entry)
const assets = (await readdir(resolve(root, 'assets'))).map(
  (name) => 'assets/' + name,
)
const size = async (files) =>
  (
    await Promise.all(
      files.map(
        async (file) => gzipSync(await readFile(resolve(root, file))).length,
      ),
    )
  ).reduce((a, b) => a + b, 0)
const budgets = [
  [
    'Initial static JS',
    await size([...initial].filter((f) => f.endsWith('.js'))),
    250,
  ],
  [
    'Initial CSS',
    await size([...initial].filter((f) => f.endsWith('.css'))),
    90,
  ],
  [
    'Total emitted JS',
    await size(assets.filter((f) => f.endsWith('.js'))),
    450,
  ],
]
let failed = false
for (const [name, bytes, limit] of budgets) {
  console.log(
    name +
      ': ' +
      (bytes / 1024).toFixed(1) +
      ' KiB gzip (budget ' +
      limit +
      ' KiB)',
  )
  if (bytes > limit * 1024) failed = true
}
if (failed)
  throw new Error(
    'Production bundle exceeded its budget; investigate before changing limits',
  )
