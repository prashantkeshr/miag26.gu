import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Play, Plus, Check, ExternalLink, Heart } from 'lucide-react'
import type { Content, CrewMember } from '@/types'
import { loadContent } from '@/services/dataLoader'
import { related, formatRuntime, formatVotes, formatMoney, formatMoneyShort, genreLabel, byIds, languageName, countryName } from '@/services/catalog'
import { MARKET_NAME } from '@/components/content/WhereToWatch'
import { useCollections, seriesName } from '@/components/content/CollectionTile'
import { Avatar } from '@/components/ui/Avatar'
import { WhereToWatch } from '@/components/content/WhereToWatch'
import { Rail } from '@/components/content/Rail'
import { PosterCard } from '@/components/content/PosterCard'
import { Poster } from '@/components/ui/Poster'
import { TrailerModal } from '@/components/ui/Modal'
import { usePreferences } from '@/hooks/usePreferences'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { useActiveSection } from '@/hooks/useActiveSection'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'
import { hubPaths } from '@/services/hubs'
import { filmLead, filmSections, hubLinks, languagesAnswer, moneyAnswer, releaseAnswer } from '@/seo/facts'
import { filmMeta } from '@/seo/meta'
import { breadcrumbLd, movieLd } from '@/seo/jsonld'

const ALL_SECTIONS = [
  { id: 'story', label: 'Storyline' },
  { id: 'cast', label: 'Cast & crew' },
  { id: 'watch', label: 'Where to watch' },
  { id: 'languages', label: 'Languages' },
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

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtDate = (d: string) => { const t = new Date(`${d}T00:00:00`); return Number.isNaN(t.getTime()) ? d : dateFmt.format(t) }

export function MoviePage() {
  const { id } = useParams<{ id: string }>()
  const [film, setFilm] = useState<Content | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [trailer, setTrailer] = useState<string | null>(null)
  const [castAll, setCastAll] = useState(false)
  const { prefs, toggleWatchlist, toggleFavorite, addRecentlyViewed } = usePreferences()
  const collections = useCollections()
  const series = film?.collection ? collections.find((c) => c.id === film.collection!.id) : undefined
  const v = useCatalogVersion()
  const seriesFilms = useMemo(() => (series ? byIds(series.parts) : []), [series, v])
  const questions = useMemo(() => (film ? filmSections(film, prefs.market) : []), [film, prefs.market])
  const hasLanguages = questions.some((q) => q.id === 'languages')
  const sections = useMemo(() => ALL_SECTIONS.filter((s) => (s.id !== 'series' || seriesFilms.length) && (s.id !== 'languages' || hasLanguages)), [seriesFilms.length, hasLanguages])
  const [hubs, setHubs] = useState<Set<string> | null>(null)
  useEffect(() => { let alive = true; hubPaths().then((h) => { if (alive) setHubs(h) }).catch(() => {}); return () => { alive = false } }, [])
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

  const meta = film ? filmMeta(film) : null
  useDocumentMeta({
    title: meta?.title ?? (state === 'missing' ? 'Film not found' : 'Loading'),
    noindex: state === 'missing',
    description: meta?.description,
    image: film?.posterPath,
    type: 'video.movie',
    jsonLd: film ? [movieLd(film), breadcrumbLd([{ name: 'Home', url: '/' }, { name: 'Movies', url: '/discover' }, { name: film.title, url: `/movie/${film.id}` }])] : null,
  })

  useReleaseStatic(state === 'ready' && film?.id === id, state === 'missing')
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
  const crew = film.crew ?? []
  // Age rating and release date for the reader's country, falling back to the US / first release
  const cert = film.certifications?.find((c) => c.market === prefs.market) ?? film.certifications?.find((c) => c.market === 'US')
  const localRelease = film.releaseDates?.find((d) => d.market === prefs.market)
  const releasedOn = localRelease
    ? `${fmtDate(localRelease.date)} in ${MARKET_NAME[localRelease.market] ?? localRelease.market}`
    : film.releaseDate ? fmtDate(film.releaseDate) : film.year ? String(film.year) : null
  const multiple = film.budget && film.revenue ? film.revenue / film.budget : 0
  // Language versions released in India: original first, then dubs
  const indiaVersions = film.releaseLanguages?.IN
  /** The question a section answers ("Is RRR available in Hindi?"), or a plain fallback */
  const ask = (sid: string, fallback: string) => questions.find((q) => q.id === sid)?.heading ?? fallback
  const languages = languagesAnswer(film)
  const money = moneyAnswer(film)
  const release = releaseAnswer(film, prefs.market)
  const lists = hubs ? hubLinks(film, hubs) : []
  const versionsText = indiaVersions?.map((l, i) => (i === 0 ? `${languageName(l)} (original)` : languageName(l))).join(', ')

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
            <p className="mt-4 max-w-[62ch] text-[15.5px] leading-relaxed text-white/85">{filmLead(film)}</p>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-white/80">
              <span className="tabular">{film.year}</span>
              {film.runtime ? <span>{formatRuntime(film.runtime)}</span> : null}
              {film.languages?.[0] && <span>{languageName(film.languages[0])}</span>}
              {cert && <span className="px-1.5 border border-white/40 rounded text-[13px] leading-[22px]" title={`Rated ${cert.rating} in ${MARKET_NAME[cert.market] ?? cert.market}`}>{cert.rating}</span>}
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
              {film.revenue ? (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">Box office</p>
                  <p className="font-display font-black text-[40px] leading-none tabular">{formatMoneyShort(film.revenue)}</p>
                  <p className="text-[12.5px] text-white/60 mt-1 tabular">{film.budget ? `on a ${formatMoney(film.budget)} budget` : 'worldwide'}</p>
                </div>
              ) : null}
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
            <h2 className="section-title mb-6">{ask('cast', 'Cast & crew')}</h2>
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
            <h2 className="section-title mb-5">{ask('watch', 'Where to watch')}</h2>
            <WhereToWatch title={film.title} availability={film.availability} />
          </section>

          {hasLanguages && indiaVersions && (
            <section id="languages" className="pt-14">
              <h2 className="section-title mb-4">{ask('languages', 'Languages')}</h2>
              {languages && <p className="text-[16px] max-w-[68ch]">{languages}</p>}
              <p className="mt-3">
                {indiaVersions.map((l, i) => (
                  <Link key={l} to={`/discover?dub=${l}`} className="chip !h-7 !text-[12.5px] mr-1.5 mb-1.5 align-middle">{languageName(l)}{i === 0 ? ' (original)' : ''}</Link>
                ))}
              </p>
              <p className="mt-1 text-[12.5px] text-[var(--dim)]">Language versions vary by service; check the audio options on the provider.</p>
            </section>
          )}

          {money && (
            <section className="pt-14" aria-labelledby="money-h">
              <h2 id="money-h" className="section-title mb-4">{ask('money', 'Budget and box office')}</h2>
              <p className="text-[16px] max-w-[68ch]">{money}</p>
              <p className="mt-2 text-[12px] text-[var(--dim)]">In US dollars, as reported to TMDB.</p>
            </section>
          )}

          {release && (
            <section className="pt-14" aria-labelledby="release-h">
              <h2 id="release-h" className="section-title mb-4">{ask('release', 'Release date')}</h2>
              <p className="text-[16px] max-w-[68ch]">{release}</p>
            </section>
          )}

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

        <aside id="details" className="pt-12 lg:pt-12 self-start">
          <h2 className="section-title mb-5">Details</h2>
          <dl className="text-[14.5px]">
            {[
              ['Release date', releasedOn],
              [`Rated in ${MARKET_NAME[cert?.market ?? ''] ?? cert?.market}`, cert?.rating],
              ['Runtime', formatRuntime(film.runtime)],
              ['Budget', formatMoney(film.budget)],
              ['Box office (worldwide)', film.revenue ? `${formatMoney(film.revenue)}${multiple >= 0.1 ? ` (${multiple >= 10 ? Math.round(multiple) : multiple.toFixed(1)}× its budget)` : ''}` : null],
              [film.languages && film.languages.length > 1 ? 'Spoken languages' : 'Language', film.languages?.map(languageName).join(', ')],
              ['Released in India in', versionsText],
              [film.countries && film.countries.length > 1 ? 'Countries' : 'Country', film.countries?.map(countryName).join(', ')],
              ['Production companies', film.productionCompanies?.join(', ')],
              ['Also known as', film.alternativeTitles?.slice(0, 6).join(', ')],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="py-3 border-b border-[var(--line-lo)]">
                <dt className="text-[12.5px] text-[var(--dust)]">{k}</dt>
                <dd className="mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            {imdbUrl && (
              <a href={imdbUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4">
                Open on IMDb <ExternalLink size={14} />
              </a>
            )}
            {film.homepage && (
              <a href={film.homepage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4">
                Official website <ExternalLink size={14} />
              </a>
            )}
          </div>
          {(film.budget || film.revenue) ? <p className="mt-4 text-[12px] text-[var(--dim)]">Budget and box office in US dollars, as reported to TMDB.</p> : null}
        </aside>
      </div>

      {more.length > 0 && (
        <section id="more" className="shell pt-16">
          <h2 className="section-title mb-6">{ask('similar', 'More like this')}</h2>
          <Rail itemWidth="clamp(140px, 42vw, 186px)" label="More like this">
            {more.map((m) => <PosterCard key={m.id} item={m} />)}
          </Rail>
        </section>
      )}

      {lists.length > 0 && (
        <section className="shell pt-14" aria-labelledby="lists-h">
          <h2 id="lists-h" className="section-title mb-5">Ranked lists with {film.title}</h2>
          <ul className="flex flex-wrap gap-2">
            {lists.map((l) => <li key={l.href}><Link to={l.href} className="chip !h-9">{l.label}</Link></li>)}
          </ul>
        </section>
      )}

      <TrailerModal videoKey={trailer} title={film.title} onClose={() => setTrailer(null)} />
    </main>
  )
}
