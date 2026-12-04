import { useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { byIds, formatVotes } from '@/services/catalog'
import { WideCard } from '@/components/content/WideCard'
import { CollectionTile, seriesName, useCollections } from '@/components/content/CollectionTile'
import { Rail } from '@/components/content/Rail'
import { Poster } from '@/components/ui/Poster'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

export function CollectionPage() {
  const { id } = useParams<{ id: string }>()
  const all = useCollections()
  const col = all.find((c) => c.id === id)
  const v = useCatalogVersion()
  const films = useMemo(() => (col ? byIds(col.parts) : []), [col, v])
  const name = col ? seriesName(col.name) : ''
  const rated = films.filter((f) => f.rating)
  const avg = rated.length ? rated.reduce((s, f) => s + (f.rating ?? 0), 0) / rated.length : 0
  const best = [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0]
  const years = films.map((f) => f.year).filter(Boolean) as number[]
  const others = useMemo(() => all.filter((c) => c.id !== id).slice(0, 14), [all, id])

  useDocumentMeta({
    title: col ? `${name}: every film in order` : 'Film series',
    description: col ? `All ${films.length} ${name} films in release order, with ratings.` : undefined,
  })

  if (!all.length) return <main className="pt-32 shell min-h-screen"><div className="skeleton h-14 w-1/2" /></main>

  if (!col) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">We couldn't find that film series</p>
        <Link to="/collections" className="btn btn-primary mt-8">See all film series</Link>
      </main>
    )
  }

  return (
    <main className="page-enter">
      <section className="relative overflow-hidden pt-[calc(var(--header-h)+48px)] pb-10">
        {/* Strip of every poster in the series, behind the title */}
        <div className="absolute inset-0 flex gap-2 opacity-20 blur-[2px] scale-105" aria-hidden>
          {films.slice(0, 8).map((f) => (
            <span key={f.id} className="flex-1 min-w-0"><Poster src={f.posterPath} title={f.title} size="w185" className="w-full h-full object-cover" /></span>
          ))}
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--velvet)_8%,color-mix(in_srgb,var(--velvet)_60%,transparent)_100%)]" />
        <div className="shell relative max-w-[1000px]">
          <Link to="/collections" className="text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4">Film series</Link>
          <h1 className="mt-3 font-display font-black uppercase leading-[0.88] text-[clamp(2.8rem,7vw,5.6rem)] [text-wrap:balance] swap-enter">{name}</h1>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dt className="text-[12px] font-semibold text-[var(--dust)]">Films</dt>
              <dd className="font-display font-black text-[40px] leading-none tabular mt-1">{films.length}</dd>
            </div>
            {years.length > 1 && (
              <div>
                <dt className="text-[12px] font-semibold text-[var(--dust)]">Released</dt>
                <dd className="font-display font-black text-[40px] leading-none tabular mt-1">{Math.min(...years)}–{Math.max(...years)}</dd>
              </div>
            )}
            {avg > 0 && (
              <div>
                <dt className="text-[12px] font-semibold text-[var(--dust)]">Average IMDb rating</dt>
                <dd className="font-display font-black text-[40px] leading-none tabular mt-1"><span className="text-[var(--tungsten)] text-2xl align-middle mr-1">★</span>{avg.toFixed(1)}</dd>
              </div>
            )}
          </dl>
          {best && films.length > 2 && (
            <p className="mt-5 text-[15px] text-[var(--dust)]">
              Highest rated: <Link to={`/movie/${best.id}`} className="text-[var(--light)] font-semibold hover:text-[var(--tungsten)]">{best.title}</Link>
              <span className="tabular"> ({best.rating?.toFixed(1)} from {formatVotes(best.popularity)} votes)</span>
            </p>
          )}
        </div>
      </section>

      <section className="shell max-w-[1000px]">
        <h2 className="section-title mb-5">In release order</h2>
        <ol className="grid gap-1" aria-label={`${name} films in release order`}>
          {films.map((f, i) => <li key={f.id}><WideCard item={f} rank={i + 1} role="presentation" /></li>)}
        </ol>
      </section>

      {others.length > 0 && (
        <section className="shell mt-20">
          <h2 className="section-title mb-6">More film series</h2>
          <Rail itemWidth="clamp(200px, 58vw, 250px)" label="More film series">
            {others.map((c) => <CollectionTile key={c.id} col={c} />)}
          </Rail>
        </section>
      )}
    </main>
  )
}

export function CollectionsPage() {
  const all = useCollections()
  const [shown, setShown] = useState(48)
  useDocumentMeta({ title: 'Film series', description: 'Every film series and franchise in the catalogue, from trilogies to long-running sagas.' })

  return (
    <main className="page-enter pt-[calc(var(--header-h)+28px)] min-h-screen">
      <div className="shell">
        <h1 className="font-display font-black text-[clamp(3rem,7vw,5rem)] leading-[0.9]">Film series</h1>
        <p className="text-[var(--dust)] mt-3 max-w-[62ch]">
          {all.length ? `${all.length.toLocaleString()} trilogies, sagas and franchises, ordered by how many people have rated them.` : 'Loading series…'}
        </p>
        <div role="list" className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {all.slice(0, shown).map((c) => <CollectionTile key={c.id} col={c} />)}
        </div>
        {shown < all.length && (
          <div className="mt-10 text-center">
            <button className="btn btn-ghost" onClick={() => setShown(shown + 48)}>Show {Math.min(48, all.length - shown)} more</button>
          </div>
        )}
      </div>
    </main>
  )
}

