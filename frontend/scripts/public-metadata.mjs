import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'

const root = resolve('dist')
const pages = JSON.parse(await readFile('src/config/publicPages.json', 'utf8'))
const value = loadEnv('production', process.cwd(), 'VITE_').VITE_PUBLIC_ORIGIN
let origin = null
if (value) {
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !url.hostname.includes('.') ||
    /(^localhost$|\.(localhost|local|test|invalid|internal|example)$)/i.test(
      url.hostname,
    ) ||
    /^[0-9.]+$/.test(url.hostname)
  )
    throw new Error('VITE_PUBLIC_ORIGIN must be a public HTTPS origin')
  origin = url.origin
}
const shell = await readFile(resolve(root, 'index.html'), 'utf8')
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const indexed = []
for (const [path, page] of Object.entries(pages)) {
  const title = escape(page.title + ' | Website Content Collector')
  const description = escape(page.description)
  const canonical = origin && !page.draft ? origin + path : null
  if (canonical) indexed.push(canonical)
  const html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${description}" />`,
    )
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
      `<meta name="robots" content="${canonical ? 'index, follow' : 'noindex, nofollow'}" />`,
    )
    .replace(
      '</head>',
      `<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${description}" />\n<meta property="og:type" content="website" />\n${canonical ? `<link rel="canonical" href="${escape(canonical)}" /><meta property="og:url" content="${escape(canonical)}" />` : ''}\n</head>`,
    )
  const dir = path === '/' ? root : resolve(root, path.slice(1))
  await mkdir(dir, { recursive: true })
  await writeFile(resolve(dir, 'index.html'), html)
}
await writeFile(
  resolve(root, 'robots.txt'),
  origin
    ? `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n',
)
await writeFile(
  resolve(root, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    indexed.map((url) => `<url><loc>${escape(url)}</loc></url>`).join('') +
    '</urlset>\n',
)
// Hosting should rewrite non-public SPA routes to this noindex shell and send X-Robots-Tag.
await writeFile(resolve(root, 'private.html'), shell)
