import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { env } from '@/config/env'
import { pageMetadata } from '@/config/pageMetadata'

export function RouteFocus() {
  const { pathname } = useLocation()
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current !== pathname) {
      document.getElementById('main-content')?.focus()
      window.scrollTo(0, 0)
      previous.current = pathname
    }
    const metadata = pageMetadata(pathname, env.publicOrigin)
    document.title = metadata.title
    function meta(name: string, value: string, property = false) {
      const key = property ? 'property' : 'name'
      let element = document.head.querySelector<HTMLMetaElement>(
        `meta[${key}="${name}"]`,
      )
      if (!element) {
        element = document.createElement('meta')
        element.setAttribute(key, name)
        document.head.append(element)
      }
      element.content = value
    }
    meta('description', metadata.description)
    meta('robots', metadata.indexable ? 'index, follow' : 'noindex, nofollow')
    meta('og:title', metadata.title, true)
    meta('og:description', metadata.description, true)
    meta('og:type', 'website', true)
    const existing = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    )
    if (metadata.canonical) {
      const link = existing || document.createElement('link')
      link.rel = 'canonical'
      link.href = metadata.canonical
      if (!existing) document.head.append(link)
      meta('og:url', metadata.canonical, true)
    } else {
      existing?.remove()
      document.head.querySelector('meta[property="og:url"]')?.remove()
    }
  }, [pathname])
  return null
}
