import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Play, Plus, Check, ExternalLink, Heart } from 'lucide-react'
import type { Season, Series, SeriesCredit, EpisodeRow } from '@/types'
import { loadSeasons, loadSeries } from '@/services/dataLoader'
import { related, formatRuntime, formatVotes, genreLabel, tmdbImg, languageName, countryName } from '@/services/catalog'
import { Avatar } from '@/components/ui/Avatar'
import { Rail } from '@/components/content/Rail'
import { PosterCard } from '@/components/content/PosterCard'
import { Poster } from '@/components/ui/Poster'
import { TrailerModal } from '@/components/ui/Modal'
import { WhereToWatch, MARKET_NAME } from '@/components/content/WhereToWatch'
import { useActiveSection } from '@/hooks/useActiveSection'
import { usePreferences } from '@/hooks/usePreferences'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'
import { languagesAnswer, seriesLead, seriesSections } from '@/seo/facts'
import { seriesMeta } from '@/seo/meta'
import { breadcrumbLd, seriesLd } from '@/seo/jsonld'

const ALL_SECTIONS = [
  { id: 'story', label: 'Storyline' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'cast', label: 'Cast & crew' },
  { id: 'watch', label: 'Where to watch' },
  { id: 'details', label: 'Details' },
  { id: 'more', label: 'More like this' },
]

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const fmtDate = (d?: string | null) => (d ? dateFmt.format(new Date(`${d}T00:00:00`)) : '')
const today = new Date().toISOString().slice(0, 10)
/** Episode ratings from a handful of TMDB votes swing wildly; below this they're not shown */
const MIN_EP_VOTES = 5

function yearsLabel(s: Series) {
  if (!s.startYear) return ''
  if (s.endYear && s.endYear !== s.startYear) return `${s.startYear}–${s.endYear}`
  if (!s.endYear && !s.mini && s.status !== 'Ended' && s.status !== 'Canceled') return `${s.startYear}–`
  return String(s.startYear)
}

function statusLabel(s: Series) {
  if (s.mini) return 'Limited series'
  if (s.status === 'Returning Series') return 'Returning series'
  if (s.status === 'Canceled') return 'Cancelled'
  return s.status ?? ''
}

const seasonName = (n: number, name?: string) => (n === 0 ? 'Specials' : name && !/^Season \d+$/.test(name) ? name : `Season ${n}`)

/** Rating → cell colour: amber that deepens with the score, red for the episodes fans disliked */
function heat(r: number) {
  if (r >= 9) return 'color-mix(in oklab, var(--tungsten) 95%, black)'
  if (r >= 8.5) return 'color-mix(in oklab, var(--tungsten) 75%, var(--seat))'
  if (r >= 8) return 'color-mix(in oklab, var(--tungsten) 55%, var(--seat))'
  if (r >= 7.5) return 'color-mix(in oklab, var(--tungsten) 35%, var(--seat))'
  if (r >= 7) return 'color-mix(in oklab, var(--tungsten) 18%, var(--seat))'
  if (r >= 6) return 'var(--seat)'
  return 'color-mix(in oklab, var(--warn) 45%, var(--seat))'
}

function RatingsGrid({ seasons, onPick }: { seasons: Season[]; onPick: (season: number, episode: number) => void }) {
  const regular = seasons.filter((s) => s.number > 0 && s.episodes.length)
  const rows = Math.max(0, ...regular.map((s) => s.episodes.length))
  const rated = regular.some((s) => s.episodes.some((e) => e[5] >= MIN_EP_VOTES))
  if (!rated || regular.length > 40 || rows > 50) return null
  return (
    <div className="mt-6">
      <h3 className="font-display font-extrabold text-[19px]">Episode ratings at a glance</h3>
      <p className="text-[13px] text-[var(--dust)] mt-1">Seasons across, episodes down. Brighter is better; select an episode to read about it.</p>
      <div className="mt-4 overflow-x-auto pb-2 [scrollbar-width:thin]">
        <table className="border-separate border-spacing-[3px] text-[11.5px] tabular" aria-label="Episode ratings by season">
          <thead>
            <tr>
              <th scope="col" className="w-7" />
              {regular.map((s) => <th key={s.number} scope="col" className="w-10 font-semibold text-[var(--dust)] pb-1">S{s.number}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, i) => (
              <tr key={i}>
                <th scope="row" className="text-right pr-1.5 font-semibold text-[var(--dim)]">E{i + 1}</th>
                {regular.map((s) => {
                  const e = s.episodes[i]
                  if (!e) return <td key={s.number} />
                  const ok = e[5] >= MIN_EP_VOTES
                  return (
                    <td key={s.number} className="p-0">
                      <button
                        onClick={() => onPick(s.number, e[0])}
                        title={`S${s.number}.E${e[0]} ${e[1]}${ok ? `: ${e[4].toFixed(1)}` : ''}`}
                        aria-label={`Season ${s.number} episode ${e[0]}, ${e[1]}${ok ? `, rated ${e[4].toFixed(1)}` : ', not rated yet'}`}
                        className="w-10 h-7 rounded-[5px] font-semibold transition-transform duration-200 hover:scale-110 hover:ring-2 hover:ring-[var(--light)] focus-visible:ring-2 focus-visible:ring-[var(--light)] outline-none"
                        style={{ background: ok ? heat(e[4]) : 'transparent', border: ok ? undefined : '1px dashed var(--line)', color: ok && e[4] >= 8.5 ? 'var(--tungsten-ink)' : 'var(--light)' }}
                      >
                        {ok ? e[4].toFixed(1) : ''}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function EpisodeItem({ e, season, highlight }: { e: EpisodeRow; season: number; highlight: boolean }) {
  const [num, name, air, runtime, rating, votes, still, overview] = e
  const upcoming = !!air && air > today
  return (
    <li id={`ep-${season}-${num}`}
      className={`grid grid-cols-[minmax(0,140px)_1fr] sm:grid-cols-[220px_1fr] gap-4 sm:gap-5 py-5 border-b border-[var(--line-lo)] scroll-mt-[calc(var(--header-h)+80px)] transition-colors duration-700 ${highlight ? 'bg-[var(--tungsten-wash)] rounded-[var(--r-poster)]' : ''}`}>
      <div className="aspect-video rounded-[var(--r-poster)] overflow-hidden bg-[var(--seat)] relative">
        {still
          ? <img src={tmdbImg(still, 'w300')} alt="" loading="lazy" className="w-full h-full object-cover" />
          : <span className="absolute inset-0 grid place-items-center font-display font-black text-3xl text-[var(--dim)]" aria-hidden>{num}</span>}
      </div>
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-[var(--tungsten)] tabular">{season === 0 ? `Special ${num}` : `S${season}.E${num}`}</p>
        <h4 className="font-semibold text-[16px] leading-snug mt-0.5">{name}</h4>
        <p className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-[var(--dust)] tabular">
          {air && <span>{upcoming ? `Airs ${fmtDate(air)}` : fmtDate(air)}</span>}
          {runtime ? <span>{formatRuntime(runtime)}</span> : null}
          {!upcoming && votes >= MIN_EP_VOTES && <span><span className="text-[var(--tungsten)]">★ {rating.toFixed(1)}</span> ({votes.toLocaleString()})</span>}
        </p>
        {overview && <p className="mt-2 text-[14.5px] leading-[1.6] line-clamp-3 max-w-[70ch]">{overview}</p>}
      </div>
    </li>
  )
}

function CreditList({ people, label }: { people: SeriesCredit[]; label: [string, string] }) {
  if (!people.length) return null
  return (
    <div className="flex gap-6 py-3.5 border-b border-[var(--line-lo)]">
      <dt className="w-36 shrink-0 font-semibold">{label[people.length > 1 ? 1 : 0]}</dt>
      <dd className="flex flex-wrap gap-x-4 gap-y-1">
        {people.map((p) => (
          <Link key={p.personId} to={`/person/${p.personId}`} className="text-[var(--tungsten)] hover:underline underline-offset-4">{p.name}</Link>
        ))}
      </dd>
    </div>
  )
}

export function SeriesPage() {
  const { id: rawId } = useParams<{ id: string }>()
  const id = rawId ? `TV-${rawId.replace(/^TV-/, '')}` : ''
  const [show, setShow] = useState<Series | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [seasons, setSeasons] = useState<Season[] | null>(null)
  const [seasonNo, setSeasonNo] = useState<number | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [trailer, setTrailer] = useState<string | null>(null)
  const [castAll, setCastAll] = useState(false)
  const { prefs, toggleWatchlist, toggleFavorite, addRecentlyViewed } = usePreferences()
  const v = useCatalogVersion()
  const sectionIds = useMemo(() => ALL_SECTIONS.map((s) => s.id), [])
  const active = useActiveSection(sectionIds, show)

  useEffect(() => {
    if (!id) return
    let alive = true
    setState('loading')
    setSeasons(null)
    setSeasonNo(null)
    setCastAll(false)
    loadSeries(id)
      .then((s) => {
        if (!alive) return
        setShow(s)
        setState('ready')
        addRecentlyViewed(s.id)
        if (s.hasEpisodes) loadSeasons(s.id).then((list) => { if (alive) setSeasons(list) }).catch(() => { if (alive) setSeasons([]) })
        else setSeasons([])
      })
      .catch(() => { if (alive) setState('missing') })
    return () => { alive = false }
  }, [id, addRecentlyViewed])

  // Start on the latest season of a running show, the first of a finished one
  const regular = seasons?.filter((s) => s.number > 0) ?? []
  const defaultSeason = show && regular.length
    ? (show.status === 'Returning Series' ? [...regular].reverse().find((s) => s.episodes.some((e) => e[2] && e[2] <= today))?.number ?? regular[0].number : regular[0].number)
    : null
  const current = seasons?.find((s) => s.number === (seasonNo ?? defaultSeason)) ?? null

  const pickEpisode = (season: number, episode: number) => {
    setSeasonNo(season)
    const key = `ep-${season}-${episode}`
    setHighlight(key)
    window.setTimeout(() => setHighlight((h) => (h === key ? null : h)), 2400)
  }
  // Scroll once the chosen season's episodes are on the page
  useEffect(() => {
    if (highlight) document.getElementById(highlight)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [highlight])

  const more = useMemo(() => (show ? related({ id: show.id, genres: show.genres, year: show.startYear ?? 0 }, 18, 'tv') : []), [show, v])
  const trailerKey = show?.trailers[0]
  const imdbUrl = show ? `https://www.imdb.com/title/${show.imdbId}/` : undefined

  const meta = show ? seriesMeta(show) : null
  useDocumentMeta({
    title: meta?.title ?? (state === 'missing' ? 'Series not found' : 'Loading'),
    noindex: state === 'missing',
    description: meta?.description,
    image: show?.posterPath ?? undefined,
    type: 'video.tv_show',
    jsonLd: show ? [seriesLd(show), breadcrumbLd([{ name: 'Home', url: '/' }, { name: 'TV series', url: '/tv' }, { name: show.title, url: `/tv/${show.tmdbId}` }])] : null,
  })

  useReleaseStatic(state === 'ready' && show?.id === id, state === 'missing')
  if (state === 'loading' || (state === 'ready' && show?.id !== id)) {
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

  if (state === 'missing' || !show) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">This series isn't in the catalogue</p>
        <p className="text-[var(--dust)] mt-3">The link may be out of date. Search for the title instead.</p>
        <Link to="/tv" className="btn btn-primary mt-8">Browse all series</Link>
      </main>
    )
  }

  const inList = prefs.watchlist.includes(show.id)
  const fav = prefs.favorites.includes(show.id)
  const shownCast = castAll ? show.cast : show.cast.slice(0, 12)
  const crewBy = (...jobs: string[]) => show.crew.filter((c) => jobs.includes(c.job ?? ''))
  const cert = show.certification[prefs.market] ?? show.certification.US
  const next = show.nextEpisode
  const indiaVersions = show.releaseLanguages?.IN
  const questions = seriesSections(show, prefs.market)
  const ask = (sid: string, fallback: string) => questions.find((q) => q.id === sid)?.heading ?? fallback
  const languages = languagesAnswer(show)

  return (
    <main className="page-enter">
      {/* ── Hero ── */}
      <section className="relative min-h-[78vh] flex items-end overflow-hidden bg-black text-[#F4EFE6]">
        {show.backdropPath && (
          <img src={show.backdropPath.replace('/original/', '/w1280/')} alt="" aria-hidden
            className="absolute inset-0 w-full h-full object-cover object-[center_25%]" style={{ animation: 'kenburns 14s var(--ease-out) both' }} />
        )}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.9)_0%,rgba(0,0,0,0.55)_45%,rgba(0,0,0,0.2)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--velvet)_0%,transparent_45%)]" />

        <div className="shell relative pt-32 pb-12 flex flex-col md:flex-row gap-8 md:gap-12 items-start md:items-end">
          <div className="w-[150px] md:w-[240px] shrink-0 aspect-[2/3] rounded-[var(--r-poster)] overflow-hidden shadow-[0_30px_60px_-10px_rgba(0,0,0,0.8)] relative swap-enter">
            <Poster src={show.posterPath ?? undefined} title={show.title} size="w500" className="w-full h-full object-cover" eager />
          </div>

          <div className="flex-1 min-w-0 swap-enter" style={{ animationDelay: '80ms' }}>
            <p className="text-[14px] font-semibold text-[var(--tungsten)]">{statusLabel(show) || 'TV series'}</p>
            <h1 className="mt-1 font-display font-black uppercase leading-[0.88] text-[clamp(2.8rem,7vw,6rem)] [text-wrap:balance]">{show.title}</h1>
            {show.originalTitle && <p className="mt-2 text-white/60">Original title: {show.originalTitle}</p>}
            <p className="mt-4 max-w-[62ch] text-[15.5px] leading-relaxed text-white/85">{seriesLead(show)}</p>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-white/80">
              <span className="tabular">{yearsLabel(show)}</span>
              {show.seasonCount ? <span>{show.seasonCount} {show.seasonCount === 1 ? 'season' : 'seasons'}</span> : null}
              {show.episodeCount ? <span>{show.episodeCount} episodes</span> : null}
              {show.runtime ? <span>{formatRuntime(show.runtime)} each</span> : null}
              {cert && <span className="px-1.5 border border-white/40 rounded text-[13px] leading-[22px]">{cert}</span>}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {show.genres.map((g) => (
                <Link key={g} to={`/tv?genre=${encodeURIComponent(g)}`} className="h-8 px-3.5 inline-flex items-center rounded-full border border-white/25 text-[13px] font-semibold hover:bg-white hover:text-black transition-colors">{genreLabel(g)}</Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
              {show.rating ? (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">IMDb rating</p>
                  <p className="flex items-baseline gap-2">
                    <span className="text-[var(--tungsten)] text-2xl leading-none">★</span>
                    <span className="font-display font-black text-[40px] leading-none tabular">{show.rating.toFixed(1)}</span>
                    <span className="text-white/60">/10</span>
                  </p>
                  <p className="text-[12.5px] text-white/60 mt-1 tabular">{formatVotes(show.votes)} votes</p>
                </div>
              ) : null}
              {show.tmdbVotes ? (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">TMDB score</p>
                  <p className="font-display font-black text-[40px] leading-none tabular">{Math.round((show.tmdbRating ?? 0) * 10)}<span className="text-white/60 text-xl">%</span></p>
                  <p className="text-[12.5px] text-white/60 mt-1 tabular">{formatVotes(show.tmdbVotes)} votes</p>
                </div>
              ) : null}
              {next?.airDate && (
                <div>
                  <p className="text-[12px] font-semibold text-white/60 mb-1">Next episode</p>
                  <p className="font-display font-black text-[28px] leading-none tabular">{fmtDate(next.airDate)}</p>
                  <p className="text-[12.5px] text-white/60 mt-1.5 tabular">S{next.season}.E{next.episode}{next.name && !/^Episode \d+$/.test(next.name) ? ` ${next.name}` : ''}</p>
                </div>
              )}
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              {trailerKey && <button className="btn btn-primary" onClick={() => setTrailer(trailerKey)}><Play size={18} className="fill-current" /> Play trailer</button>}
              <button className="btn btn-ghost" onClick={() => toggleWatchlist(show.id)} aria-pressed={inList}>
                {inList ? <Check size={18} /> : <Plus size={18} />} {inList ? 'In watchlist' : 'Add to watchlist'}
              </button>
              <button className="btn btn-ghost !px-3.5" onClick={() => toggleFavorite(show.id)} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}>
                <Heart size={18} className={`transition-transform duration-300 ${fav ? 'fill-[var(--warn)] text-[var(--warn)] scale-110' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section nav ── */}
      <nav className="sticky top-[var(--header-h)] z-30 bg-[var(--veil)] backdrop-blur-xl border-b border-[var(--line-lo)]" aria-label="On this page">
        <div className="shell flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {ALL_SECTIONS.map((s) => (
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
            {show.tagline && <p className="font-display font-bold text-[26px] leading-tight text-[var(--tungsten)] mb-4 max-w-[40ch]">{show.tagline}</p>}
            <p className="text-[17px] leading-[1.7] max-w-[68ch]">{show.overview || 'No plot summary yet.'}</p>
            {show.keywords.length ? (
              <div className="mt-6 flex flex-wrap gap-2">
                {show.keywords.slice(0, 14).map((k) => (
                  <Link key={k} to={`/search?q=${encodeURIComponent(k)}`} className="chip !h-8 !text-[12.5px]">{k}</Link>
                ))}
              </div>
            ) : null}
          </section>

          <section id="episodes" className="pt-14">
            <h2 className="section-title mb-5">{ask('seasons', 'Episodes')}</h2>
            {seasons === null ? (
              <div className="space-y-3"><div className="skeleton h-9 w-2/3" /><div className="skeleton h-28" /><div className="skeleton h-28" /></div>
            ) : seasons.length === 0 ? (
              <p className="text-[var(--dust)]">Episode details aren't available for this series yet.</p>
            ) : (
              <>
                <RatingsGrid seasons={seasons} onPick={pickEpisode} />
                <div className="mt-8 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Seasons">
                  {seasons.map((s) => (
                    <button key={s.number} role="tab" aria-selected={current?.number === s.number} className="chip shrink-0" aria-pressed={current?.number === s.number}
                      onClick={() => setSeasonNo(s.number)}>
                      {s.number === 0 ? 'Specials' : `Season ${s.number}`}
                    </button>
                  ))}
                </div>
                {current && (
                  <div key={current.number} className="swap-enter mt-6" role="tabpanel">
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h3 className="font-display font-extrabold text-[26px] leading-none">{seasonName(current.number, current.name)}</h3>
                      <p className="text-[14px] text-[var(--dust)] tabular">
                        {current.airDate ? `${current.airDate.slice(0, 4)}, ` : ''}{current.episodes.length} {current.episodes.length === 1 ? 'episode' : 'episodes'}
                      </p>
                    </div>
                    {current.overview && <p className="mt-3 text-[15px] leading-[1.65] text-[var(--dust)] max-w-[70ch]">{current.overview}</p>}
                    <ol className="mt-2">
                      {current.episodes.map((e) => (
                        <EpisodeItem key={e[0]} e={e} season={current.number} highlight={highlight === `ep-${current.number}-${e[0]}`} />
                      ))}
                    </ol>
                  </div>
                )}
              </>
            )}
          </section>

          <section id="cast" className="pt-14">
            <h2 className="section-title mb-6">{ask('cast', 'Cast & crew')}</h2>
            {show.cast.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {shownCast.map((m, i) => (
                  <li key={`${m.personId}-${i}`} className="group relative flex items-center gap-4 p-1.5 -m-1.5 rounded-full transition-colors hover:bg-[var(--screen)]">
                    <Avatar name={m.name} path={m.profilePath} className="w-14 h-14 text-xl transition-transform duration-300 group-hover:scale-105 group-hover:ring-2 group-hover:ring-[var(--tungsten)]" />
                    <span className="min-w-0">
                      <Link to={`/person/${m.personId}`} className="block font-semibold truncate group-hover:text-[var(--tungsten)] after:absolute after:inset-0 after:content-['']">{m.name}</Link>
                      {m.character && <span className="block text-[13.5px] text-[var(--dust)] truncate">{m.character}</span>}
                      {m.episodes > 0 && <span className="block text-[12.5px] text-[var(--dim)] tabular">{m.episodes} {m.episodes === 1 ? 'episode' : 'episodes'}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {show.cast.length > 12 && (
              <button className="btn btn-quiet mt-6 !h-10" onClick={() => setCastAll((x) => !x)}>{castAll ? 'Show fewer' : `Show all ${show.cast.length}`}</button>
            )}
            <dl className="mt-6 border-t border-[var(--line-lo)]">
              <CreditList people={crewBy('Creator', 'Showrunner')} label={['Created by', 'Created by']} />
              <CreditList people={crewBy('Director').slice(0, 6)} label={['Director', 'Directors']} />
              <CreditList people={crewBy('Writer', 'Screenplay', 'Story', 'Novel', 'Comic Book').slice(0, 6)} label={['Writer', 'Writers']} />
              <CreditList people={crewBy('Executive Producer').slice(0, 5)} label={['Executive producer', 'Executive producers']} />
              <CreditList people={crewBy('Original Music Composer').slice(0, 3)} label={['Music', 'Music']} />
            </dl>
          </section>

          <section id="watch" className="pt-14">
            <h2 className="section-title mb-5">{ask('watch', 'Where to watch')}</h2>
            {indiaVersions && indiaVersions.length > 1 && (
              <div className="mb-6">
                <h3 className="font-display font-bold text-[20px] mb-2">{ask('languages', 'Languages')}</h3>
                {languages && <p className="mb-3 text-[15.5px] max-w-[68ch]">{languages}</p>}
              <p className="text-[14.5px]">
                {indiaVersions.map((l, i) => (
                  <Link key={l} to={`/tv?dub=${l}`} className="chip !h-7 !text-[12.5px] mr-1.5 mb-1.5 align-middle">{languageName(l)}{i === 0 ? ' (original)' : ''}</Link>
                ))}
                <span className="block mt-1 text-[12.5px] text-[var(--dim)]">Language versions vary by service; check the audio options on the provider.</span>
              </p>
              </div>
            )}
            <WhereToWatch title={show.title} availability={show.availability} />
          </section>
        </div>

        <aside id="details" className="pt-12 lg:pt-12 self-start">
          <h2 className="section-title mb-5">Details</h2>
          {show.networks.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {show.networks.slice(0, 3).map((n) => (
                <span key={n.name} className="h-10 px-3 inline-flex items-center gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--screen)] text-[13.5px] font-semibold">
                  {n.logo && <img src={tmdbImg(n.logo, 'w92')} alt="" className="h-5 w-auto max-w-[56px] object-contain [filter:var(--logo-filter,none)]" loading="lazy" />}
                  {n.name}
                </span>
              ))}
            </div>
          )}
          <dl className="text-[14.5px]">
            {[
              ['Status', statusLabel(show)],
              ['First aired', fmtDate(show.firstAirDate)],
              [show.status === 'Ended' || show.status === 'Canceled' ? 'Final episode' : 'Latest episode', show.lastEpisode?.airDate ? `${fmtDate(show.lastEpisode.airDate)} (S${show.lastEpisode.season}.E${show.lastEpisode.episode})` : null],
              ['Seasons', show.seasonCount ? String(show.seasonCount) : null],
              ['Episodes', show.episodeCount ? String(show.episodeCount) : null],
              ['Episode length', show.runtime ? formatRuntime(show.runtime) : null],
              ['Language', show.language ? languageName(show.language) : null],
              ['Released in India in', indiaVersions?.map((l, i) => (i === 0 ? `${languageName(l)} (original)` : languageName(l))).join(', ')],
              ['Countries', show.countries.map(countryName).join(', ')],
              [`Rated in ${MARKET_NAME[prefs.market] ?? prefs.market}`, show.certification[prefs.market]],
            ].filter(([, val]) => val).map(([k, val]) => (
              <div key={k} className="py-3 border-b border-[var(--line-lo)]">
                <dt className="text-[12.5px] text-[var(--dust)]">{k}</dt>
                <dd className="mt-0.5">{val}</dd>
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
          <h2 className="section-title mb-6">More series like this</h2>
          <Rail itemWidth="clamp(140px, 42vw, 186px)" label="More series like this">
            {more.map((m) => <PosterCard key={m.id} item={m} />)}
          </Rail>
        </section>
      )}

      <TrailerModal videoKey={trailer} title={show.title} onClose={() => setTrailer(null)} />
    </main>
  )
}
