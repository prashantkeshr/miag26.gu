import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Play, Plus, Check, ExternalLink, Heart } from 'lucide-react'
import type { Content, CrewMember, Offer, OfferType } from '@/types'
import { loadContent } from '@/services/dataLoader'
import { related, formatRuntime, formatVotes, genreLabel, byIds, tmdbImg } from '@/services/catalog'
import { useCollections, seriesName } from '@/components/content/CollectionTile'
import { Avatar } from '@/components/ui/Avatar'
import { Rail } from '@/components/content/Rail'
import { PosterCard } from '@/components/content/PosterCard'
import { Poster } from '@/components/ui/Poster'
import { TrailerModal } from '@/components/ui/Modal'
import { usePreferences } from '@/hooks/usePreferences'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const LANG: Record<string, string> = {
  en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', ml: 'Malayalam', kn: 'Kannada', bn: 'Bengali',
  mr: 'Marathi', ja: 'Japanese', ko: 'Korean', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian',
  pt: 'Portuguese', ru: 'Russian', zh: 'Chinese', cn: 'Cantonese', sv: 'Swedish', da: 'Danish', fa: 'Persian',
}
const JUSTWATCH: Record<string, string> = { IN: 'in', US: 'us', GB: 'uk', JP: 'jp', KR: 'kr', AU: 'au' }
const MARKET_NAME: Record<string, string> = { IN: 'India', US: 'the US', GB: 'the UK', JP: 'Japan', KR: 'South Korea', AU: 'Australia' }
const OFFER_GROUPS: { type: OfferType; label: string }[] = [
  { type: 'subscription', label: 'Stream' },
  { type: 'free', label: 'Free' },
  { type: 'ad_supported', label: 'Free with ads' },
  { type: 'rent', label: 'Rent' },
  { type: 'buy', label: 'Buy' },
]
const ALL_SECTIONS = [
  { id: 'story', label: 'Storyline' },
  { id: 'cast', label: 'Cast & crew' },
  { id: 'watch', label: 'Where to watch' },
  { id: 'series', label: 'Series' },
  { id: 'details', label: 'Details' },
  { id: 'more', label: 'More like this' },
]

const CREW_LABEL: Record<string, [string, string]> = {
  director: ['Director', 'Directors'], writer: ['Writer', 'Writers'],
  composer: ['Music', 'Music'], cinematographer: ['Cinematography', 'Cinematography'],
}

function CreditRow({ role, crew }: { role: string; crew: CrewMember[] }) {
  const people = crew.filter((c) => c.role === role)
  if (!people.length) return null
  return (
    <div className="flex gap-6 py-3.5 border-b border-[var(--line-lo)]">
      <dt className="w-32 shrink-0 font-semibold">{CREW_LABEL[role][people.length > 1 ? 1 : 0]}</dt>
      <dd className="flex flex-wrap gap-x-4 gap-y-1">
        {people.map((p) => (
          <Link key={p.personId} to={`/person/${p.personId}`} className="text-[var(--tungsten)] hover:underline underline-offset-4">{p.name}</Link>
        ))}
      </dd>
    </div>
  )
}

function OfferChip({ offer }: { offer: Offer }) {
  const body = (
    <>
      {offer.l ? (
        <img src={tmdbImg(offer.l, 'w92')} alt="" loading="lazy" className="w-8 h-8 rounded-[7px] shrink-0 object-cover transition-transform duration-300 group-hover:scale-110" />
      ) : (
        <span className="w-8 h-8 rounded-[7px] grid place-items-center shrink-0 font-display font-black text-[15px] bg-[var(--seat)] text-[var(--light)]" aria-hidden>
          {offer.p.charAt(0)}
        </span>
      )}
      <span className="font-semibold text-[14.5px] leading-tight">{offer.p}</span>
      {offer.q && offer.q !== 'sd' && <span className="text-[11px] font-bold uppercase text-[var(--dust)] border border-[var(--line)] rounded px-1">{offer.q}</span>}
      {offer.u && <ExternalLink size={14} className="text-[var(--dust)] ml-auto group-hover:text-[var(--tungsten)]" />}
    </>
  )
  const cls = 'group flex items-center gap-3 h-12 pl-2 pr-3.5 rounded-[10px] border border-[var(--line)] bg-[var(--velvet)] transition-all duration-300 hover:border-[var(--tungsten)] hover:-translate-y-0.5'
  return offer.u
    ? <a href={offer.u} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>
    : <span className={cls}>{body}</span>
}

function useActiveSection(ids: string[], ready: unknown) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setActive(hit.target.id)
      },
      { rootMargin: '-30% 0px -60% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [ids, ready])
  return active
}

export function MoviePage() {
  const { id } = useParams<{ id: string }>()
  const [film, setFilm] = useState<Content | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [trailer, setTrailer] = useState<string | null>(null)
  const [castAll, setCastAll] = useState(false)
  const { prefs, setPrefs, toggleWatchlist, toggleFavorite, addRecentlyViewed } = usePreferences()
  const collections = useCollections()
  const series = film?.collection ? collections.find((c) => c.id === film.collection!.id) : undefined
  const v = useCatalogVersion()
  const seriesFilms = useMemo(() => (series ? byIds(series.parts) : []), [series, v])
  const sections = useMemo(() => ALL_SECTIONS.filter((s) => s.id !== 'series' || seriesFilms.length), [seriesFilms.length])
  const sectionIds = useMemo(() => sections.map((s) => s.id), [sections])
  const active = useActiveSection(sectionIds, film)

  useEffect(() => {
    if (!id) return
    let alive = true
    setState('loading')
    setCastAll(false)
    loadContent(id)
      .then((c) => { if (alive) { setFilm(c); setState('ready'); addRecentlyViewed(c.id) } })
      .catch(() => { if (alive) setState('missing') })
    return () => { alive = false }
  }, [id, addRecentlyViewed])

  const more = useMemo(() => (film ? related(film, 18) : []), [film, v])
  const imdb = film?.ratings?.find((r) => r.source === 'IMDb')
  const tmdb = film?.ratings?.find((r) => r.source === 'TMDB')
  const imdbUrl = film?.externalIds?.find((e) => e.source === 'imdb')?.url
  const trailerKey = film?.trailers?.find((t) => t.site === 'youtube')?.key

  useDocumentMeta({
    title: film ? `${film.title} (${film.year})` : 'Loading',
    description: film?.overview,
    image: film?.posterPath,
    type: 'video.movie',
    jsonLd: film ? {
      '@context': 'https://schema.org', '@type': 'Movie', name: film.title, description: film.overview,
      datePublished: String(film.year), image: film.posterPath, genre: film.genres,
      ...(imdb && { aggregateRating: { '@type': 'AggregateRating', ratingValue: imdb.value, bestRating: 10, ratingCount: imdb.count } }),
      ...(film.directors?.length && { director: film.directors.map((name) => ({ '@type': 'Person', name })) }),
    } : null,
  })

  if (state === 'loading' || (state === 'ready' && film?.id !== id)) {
    return (
      <main className="min-h-screen">
        <div className="skeleton h-[70vh] !rounded-none" />
        <div className="shell -mt-40 relative flex gap-8">
          <div className="skeleton w-[220px] aspect-[2/3] hidden md:block" />
          <div className="flex-1 space-y-4 pt-10"><div className="skeleton h-16 w-2/3" /><div className="skeleton h-5 w-1/3" /><div className="skeleton h-20 w-full max-w-xl" /></div>
        </div>
      </main>
    )
  }

  if (state === 'missing' || !film) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">This film isn't in the catalogue</p>
        <p className="text-[var(--dust)] mt-3">The link may be out of date. Search for the title instead.</p>
        <Link to="/discover" className="btn btn-primary mt-8">Browse all films</Link>
      </main>
    )
  }

  const inList = prefs.watchlist.includes(film.id)
  const fav = prefs.favorites.includes(film.id)
  const cast = film.cast ?? []
  const shownCast = castAll ? cast : cast.slice(0, 12)
  const jw = `https://www.justwatch.com/${JUSTWATCH[prefs.market] ?? 'us'}/search?q=${encodeURIComponent(film.title)}`
  const offers = film.availability?.[prefs.market] ?? []
  const elsewhere = Object.keys(film.availability ?? {}).filter((m) => m !== prefs.market && film.availability![m].length)
  const crew = film.crew ?? []

  return (
    <main className="page-enter">
      {/* ── Hero ── */}
      <section className="relative min-h-[78vh] flex items-end overflow-hidden bg-black text-[#F4EFE6]">
        {film.backdropPath && (
          <img src={film.backdropPath.replace('/original/', '/w1280/')} alt="" aria-hidden
            className="absolute inset-0 w-full h-full object-cover object-[center_25%]" style={{ animation: 'kenburns 14s var(--ease-out) both' }} />
        )}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.9)_0%,rgba(0,0,0,0.55)_45%,rgba(0,0,0,0.2)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--velvet)_0%,transparent_45%)]" />

        <div className="shell relative pt-32 pb-12 flex flex-col md:flex-row gap-8 md:gap-12 items-start md:items-end">
          <div className="w-[150px] md:w-[240px] shrink-0 aspect-[2/3] rounded-[var(--r-poster)] overflow-hidden shadow-[0_30px_60px_-10px_rgba(0,0,0,0.8)] relative swap-enter">
            <Poster src={film.posterPath} title={film.title} size="w500" className="w-full h-full object-cover" eager />
          </div>

          <div className="flex-1 min-w-0 swap-enter" style={{ animationDelay: '80ms' }}>
            <h1 className="font-display font-black uppercase leading-[0.88] text-[clamp(2.8rem,7vw,6rem)] [text-wrap:balance]">{film.title}</h1>
            {film.originalTitle && film.originalTitle !== film.title && <p className="mt-2 text-white/60">Original title: {film.originalTitle}</p>}
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-white/80">
              <span className="tabular">{film.year}</span>
              {film.runtime ? <span>{formatRuntime(film.runtime)}</span> : null}
              {film.languages?.[0] && <span>{LANG[film.languages[0]] ?? film.languages[0].toUpperCase()}</span>}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {film.genres.map((g) => (
                <Link key={g} to={`/discover?genre=${encodeURIComponent(g)}`} className="h-8 px-3.5 inline-flex items-center rounded-full border border-white/25 text-[13px] font-semibold hover:bg-white hover:text-black transition-colors">{genreLabel(g)}</Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
              {imdb && (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">IMDb rating</p>
                  <p className="flex items-baseline gap-2">
                    <span className="text-[var(--tungsten)] text-2xl leading-none">★</span>
                    <span className="font-display font-black text-[40px] leading-none tabular">{Number(imdb.value).toFixed(1)}</span>
                    <span className="text-white/60">/10</span>
                  </p>
                  <p className="text-[12.5px] text-white/60 mt-1 tabular">{formatVotes(imdb.count)} votes</p>
                </div>
              )}
              {tmdb && (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">TMDB score</p>
                  <p className="font-display font-black text-[40px] leading-none tabular">{Math.round(Number(tmdb.value) * 10)}<span className="text-white/60 text-xl">%</span></p>
                  <p className="text-[12.5px] text-white/60 mt-1 tabular">{formatVotes(tmdb.count)} votes</p>
                </div>
              )}
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              {trailerKey && <button className="btn btn-primary" onClick={() => setTrailer(trailerKey)}><Play size={18} className="fill-current" /> Play trailer</button>}
              <button className="btn btn-ghost" onClick={() => toggleWatchlist(film.id)} aria-pressed={inList}>
                {inList ? <Check size={18} /> : <Plus size={18} />} {inList ? 'In watchlist' : 'Add to watchlist'}
              </button>
              <button className="btn btn-ghost !px-3.5" onClick={() => toggleFavorite(film.id)} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}>
                <Heart size={18} className={`transition-transform duration-300 ${fav ? 'fill-[var(--warn)] text-[var(--warn)] scale-110' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section nav ── */}
      <nav className="sticky top-[var(--header-h)] z-30 bg-[var(--veil)] backdrop-blur-xl border-b border-[var(--line-lo)]" aria-label="On this page">
        <div className="shell flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`}
              className={`relative shrink-0 px-3.5 py-3.5 text-[14px] font-semibold transition-colors ${active === s.id ? 'text-[var(--light)]' : 'text-[var(--dust)] hover:text-[var(--light)]'}`}>
              {s.label}
              <span className={`absolute left-3.5 right-3.5 bottom-0 h-[3px] rounded-full bg-[var(--tungsten)] transition-transform duration-300 origin-left ${active === s.id ? 'scale-x-100' : 'scale-x-0'}`} />
            </a>
          ))}
        </div>
      </nav>

      <div className="shell grid lg:grid-cols-[1fr_320px] gap-x-16">
        <div className="min-w-0">
          <section id="story" className="pt-12">
            <h2 className="section-title mb-5">Storyline</h2>
            {film.tagline && <p className="font-display font-bold text-[26px] leading-tight text-[var(--tungsten)] mb-4 max-w-[40ch]">{film.tagline}</p>}
            <p className="text-[17px] leading-[1.7] max-w-[68ch]">{film.overview || 'No plot summary yet.'}</p>
            {film.keywords?.length ? (
              <div className="mt-6 flex flex-wrap gap-2">
                {film.keywords.slice(0, 14).map((k) => (
                  <Link key={k} to={`/search?q=${encodeURIComponent(k)}`} className="chip !h-8 !text-[12.5px]">{k}</Link>
                ))}
              </div>
            ) : null}
          </section>

          <section id="cast" className="pt-14">
            <h2 className="section-title mb-6">Cast & crew</h2>
            {cast.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {shownCast.map((m, i) => (
                  <li key={`${m.personId}-${i}`} className="group relative flex items-center gap-4 p-1.5 -m-1.5 rounded-full transition-colors hover:bg-[var(--screen)]">
                    <Avatar name={m.name} path={m.profilePath} className="w-14 h-14 text-xl transition-transform duration-300 group-hover:scale-105 group-hover:ring-2 group-hover:ring-[var(--tungsten)]" />
                    <span className="min-w-0">
                      <Link to={`/person/${m.personId}`} className="block font-semibold truncate group-hover:text-[var(--tungsten)] after:absolute after:inset-0 after:content-['']">{m.name}</Link>
                      {m.character && <span className="block text-[13.5px] text-[var(--dust)] truncate">{m.character}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {cast.length > 12 && (
              <button className="btn btn-quiet mt-6 !h-10" onClick={() => setCastAll((v) => !v)}>{castAll ? 'Show fewer' : `Show all ${cast.length}`}</button>
            )}
            <dl className="mt-6 border-t border-[var(--line-lo)]">
              {['director', 'writer', 'composer', 'cinematographer'].map((r) => <CreditRow key={r} role={r} crew={crew} />)}
            </dl>
          </section>

          <section id="watch" className="pt-14">
            <h2 className="section-title mb-5">Where to watch</h2>
            {offers.length > 0 ? (
              <div className="rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] p-5 sm:p-6">
                <div className="grid gap-6">
                  {OFFER_GROUPS.map(({ type, label }) => {
                    const group = offers.filter((o) => o.t === type)
                    if (!group.length) return null
                    return (
                      <div key={type}>
                        <h3 className="text-[13px] font-semibold text-[var(--dust)] mb-2.5">{label}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {group.map((o) => <OfferChip key={o.p + o.t} offer={o} />)}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-6 text-[12.5px] text-[var(--dust)]">
                  Offers in {MARKET_NAME[prefs.market] ?? prefs.market}, data by JustWatch via TMDB. Catalogues change, so check the provider before you pay.{' '}
                  <a href={jw} target="_blank" rel="noopener noreferrer" className="text-[var(--tungsten)] hover:underline underline-offset-4">See it on JustWatch</a>
                </p>
              </div>
            ) : (
              <div className="rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] p-6 flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="flex-1">
                  <p className="font-semibold text-[16px]">No streaming, rental or purchase offers found in {MARKET_NAME[prefs.market] ?? prefs.market}</p>
                  {elsewhere.length > 0 ? (
                    <p className="text-[14px] text-[var(--dust)] mt-2 flex flex-wrap items-center gap-2">
                      Available in
                      {elsewhere.map((m) => (
                        <button key={m} className="chip !h-7 !text-[12.5px]" onClick={() => setPrefs({ market: m })}>{MARKET_NAME[m] ?? m}</button>
                      ))}
                    </p>
                  ) : (
                    <p className="text-[14px] text-[var(--dust)] mt-1">JustWatch may have newer listings, or try another country in the header.</p>
                  )}
                </div>
                <a href={jw} target="_blank" rel="noopener noreferrer" className="btn btn-ghost shrink-0">Check on JustWatch <ExternalLink size={16} /></a>
              </div>
            )}
          </section>

          {seriesFilms.length > 0 && series && (
            <section id="series" className="pt-14">
              <div className="flex items-end justify-between gap-4 mb-6">
                <h2 className="section-title">Part of the {seriesName(series.name).replace(/^the\s+/i, '')} series</h2>
                <Link to={`/collection/${series.id}`} className="text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4 shrink-0">All {seriesFilms.length} films</Link>
              </div>
              <Rail itemWidth="clamp(130px, 38vw, 160px)" label={`${seriesName(series.name)} films`}>
                {seriesFilms.map((f, i) => (
                  <div key={f.id} role="listitem" className={f.id === film.id ? 'series-current' : ''}>
                    <p className="text-[12.5px] font-semibold mb-2 tabular text-[var(--dust)]">
                      {f.id === film.id ? <span className="text-[var(--tungsten)]">This film</span> : `Part ${i + 1}`}
                    </p>
                    <PosterCard item={f} role="presentation" />
                  </div>
                ))}
              </Rail>
            </section>
          )}
        </div>

        <aside id="details" className="pt-12 lg:pt-12">
          <h2 className="section-title mb-5">Details</h2>
          <dl className="text-[14.5px]">
            {[
              ['Released', film.year ? String(film.year) : null],
              ['Runtime', formatRuntime(film.runtime)],
              ['Languages', film.languages?.map((l) => LANG[l] ?? l.toUpperCase()).join(', ')],
              ['Countries', film.countries?.join(', ')],
              ['Production', film.productionCompanies?.join(', ')],
              ['Also known as', film.alternativeTitles?.slice(0, 3).join(', ')],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="py-3 border-b border-[var(--line-lo)]">
                <dt className="text-[12.5px] text-[var(--dust)]">{k}</dt>
                <dd className="mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
          {imdbUrl && (
            <a href={imdbUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4">
              Open on IMDb <ExternalLink size={14} />
            </a>
          )}
        </aside>
      </div>

      {more.length > 0 && (
        <section id="more" className="shell pt-16">
          <h2 className="section-title mb-6">More like this</h2>
          <Rail itemWidth="clamp(140px, 42vw, 186px)" label="More like this">
            {more.map((m) => <PosterCard key={m.id} item={m} />)}
          </Rail>
        </section>
      )}

      <TrailerModal videoKey={trailer} title={film.title} onClose={() => setTrailer(null)} />
    </main>
  )
}
