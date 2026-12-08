import pages from './publicPages.json'

const brand = 'Website Content Collector'
type PublicPage = { title: string; description: string; draft?: boolean }
const publicPages: Record<string, PublicPage> = pages

export function publicOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  try {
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
      return null
    return url.origin
  } catch {
    return null
  }
}

export function supportEmail(value: unknown): string | null {
  return typeof value === 'string' &&
    /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)
    ? value
    : null
}

export function pageMetadata(path: string, origin: string | null) {
  const normalized = path.replace(/\/+$/, '') || '/'
  const page = Object.hasOwn(publicPages, normalized)
    ? publicPages[normalized]
    : undefined
  const indexable = Boolean(page && !page.draft && origin)
  return {
    title: `${page?.title || 'Account and workspace'} | ${brand}`,
    description:
      page?.description ||
      'Secure Content Collector account and project access.',
    indexable,
    canonical: indexable ? origin + normalized : null,
  }
}
