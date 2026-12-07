import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { findHub, browseHref, type HubView } from '@/services/hubs'
import { titleHref } from '@/services/catalog'
import { PosterCard, PosterCardSkeleton } from '@/components/content/PosterCard'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { hubMeta } from '@/seo/meta'
import { breadcrumbLd, itemListLd } from '@/seo/jsonld'

/** "Best Telugu movies", "Best movies on Netflix India"… — a fixed top 100, the same list the static page shows */
export function HubPage() {
  const path = useLocation().pathname.replace(/\/$/, '')
  const [view, setView] = useState<HubView | null | 'missing'>(null)

  useEffect(() => {
    let alive = true
    setView(null)
    findHub(path).then((v) => { if (alive) setView(v ?? 'missing') }).catch(() => { if (alive) setView('missing') })
    return () => { alive = false }
  }, [path])

  const ready = view && view !== 'missing' ? view : null
  const hub = ready?.hub ?? null
  useDocumentMeta(ready && hub
    ? { ...hubMeta(hub), jsonLd: [itemListLd(ready.entries, titleHref), breadcrumbLd([{ name: 'Home', url: '/' }, { name: hub.h1, url: hub.path }])] }
    : { title: view === 'missing' ? 'List not found' : 'Loading', noindex: view === 'missing' })

  useReleaseStatic(!!ready, view === 'missing')
  if (view === 'missing') {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">This list doesn't exist</p>
        <p className="text-[var(--dust)] mt-3">It may have fewer than 20 titles. Try Discover instead.</p>
        <Link to="/discover" className="btn btn-primary mt-8">Browse all films</Link>
      </main>
    )
  }

  return (
    <main className="shell pt-28 pb-16 page-enter">
      <nav aria-label="Breadcrumb" className="text-[13px] text-[var(--dust)]">
        <Link to="/" className="hover:text-[var(--tungsten)]">Home</Link>
        <span aria-hidden="true"> / </span>
        <span>{hub?.h1 ?? '…'}</span>
      </nav>
      {hub ? (
        <>
          <h1 className="mt-3 font-display font-black uppercase leading-[0.9] text-[clamp(2.4rem,6vw,4.6rem)] [text-wrap:balance]">{hub.h1}</h1>
          <p className="mt-4 max-w-[68ch] text-[16px] text-[var(--dust)]">{hub.intro}</p>
        </>
      ) : (
        <div className="mt-3 space-y-4"><div className="skeleton h-16 w-2/3" /><div className="skeleton h-5 w-1/2" /></div>
      )}

      <ol className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-9">
        {ready
          ? ready.entries.map((e, i) => (
            <li key={e.id}>
              <p className="mb-2 font-display font-black text-[22px] leading-none tabular text-[var(--tungsten)]">{i + 1}</p>
              <PosterCard item={e} role="presentation" eager={i < 6} />
            </li>
          ))
          : Array.from({ length: 12 }, (_, i) => <li key={i}><PosterCardSkeleton /></li>)}
      </ol>

      {ready && hub && (
        <>
          <Link to={browseHref(hub)} className="btn btn-ghost mt-12">See every title and filter</Link>
          {ready.related.length > 0 && (
            <section className="mt-14">
              <h2 className="section-title mb-5">Related lists</h2>
              <ul className="flex flex-wrap gap-2">
                {ready.related.map((r) => <li key={r.path}><Link to={r.path} className="chip !h-9">{r.h1}</Link></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  )
}
