import { useEffect } from 'react'
import { showingStatic } from '@/app/staticHandoff'

export interface DocumentMetaOptions {
  title: string
  description?: string
  image?: string
  type?: 'website' | 'article' | 'video.movie' | 'video.tv_show'
  /** One object, or several (a page's main entity plus its breadcrumb) */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[] | null
  /** Ask crawlers not to index this view (search results, empty states) */
  noindex?: boolean
}

const SITE_NAME = 'MOVI.GURU'
const SITE_URL = 'https://movi.guru'
const DEFAULT_DESC =
  'A global registry of movies and audiovisual content. Search any movie, discover where to stream it across 6 markets.'
const DEFAULT_IMAGE =
  'https://image.tmdb.org/t/p/w1280/s3TBrRGB1iav7gFOCNx3H31MoES.jpg'

function upsertMeta(selector: string, attrKey: string, attrVal: string, content: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attrKey, attrVal)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

export function useDocumentMeta({
  title,
  description,
  image,
  type = 'website',
  jsonLd,
  noindex = false,
}: DocumentMetaOptions) {
  // serialised once so a fresh object each render doesn't re-run the effect
  const ld = jsonLd && (!Array.isArray(jsonLd) || jsonLd.length) ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    // The prerendered page's head was built from the same facts; leave it alone while that page is
    // on screen, so a hidden app that fails to load never retitles or noindexes a good page
    if (showingStatic()) return
    const fullTitle = title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`
    document.title = fullTitle

    const desc = description ?? DEFAULT_DESC
    const img = image ?? DEFAULT_IMAGE

    upsertMeta('meta[name="description"]', 'name', 'description', desc)
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle)
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', desc)
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', img)
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', window.location.href)
    upsertMeta('meta[property="og:type"]', 'property', 'og:type', type)
    upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', SITE_NAME)
    upsertMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image')
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle)
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc)
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', img)

    const ldId = 'movi-ld-json'
    let ldScript = document.getElementById(ldId) as HTMLScriptElement | null

    // The prerendered page's canonical would otherwise follow the reader to every page they open in the app
    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
    if (noindex) canonical?.remove()
    else {
      if (!canonical) {
        canonical = document.createElement('link')
        canonical.rel = 'canonical'
        document.head.appendChild(canonical)
      }
      canonical.href = `${SITE_URL}${window.location.pathname === '/' ? '' : window.location.pathname.replace(/\/$/, '')}` || SITE_URL
    }
    upsertMeta('meta[name="robots"]', 'name', 'robots', noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large')

    if (ld) {
      if (!ldScript) {
        ldScript = document.createElement('script')
        ldScript.id = ldId
        ldScript.type = 'application/ld+json'
        document.head.appendChild(ldScript)
      }
      ldScript.textContent = ld
    } else {
      ldScript?.remove()
    }

    return () => {
      document.getElementById(ldId)?.remove()
    }
  }, [title, description, image, type, ld, noindex])
}
