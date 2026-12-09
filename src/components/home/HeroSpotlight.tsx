import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Play, Plus, Check, Info } from 'lucide-react'
import type { Content, SearchIndexEntry } from '@/types'
import { loadContent } from '@/services/dataLoader'
import { formatRuntime, formatVotes, genreLabel } from '@/services/catalog'
import { usePreferences } from '@/hooks/usePreferences'
import { Poster } from '@/components/ui/Poster'
import { TrailerModal } from '@/components/ui/Modal'
import { addToSpotlight } from '@/services/spotlight'

const DWELL_MS = 9000

export function HeroSpotlight({ picks }: { picks: SearchIndexEntry[] }) {
  const [films, setFilms] = useState<Content[]>([])
  const [idx, setIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  const [trailer, setTrailer] = useState<string | null>(null)
  const { prefs, toggleWatchlist } = usePreferences()

  useEffect(() => {
    let alive = true
    // Each film joins the hero the moment its details arrive, so a slow connection shows the first one
    // straight away. A new draw (country change) keeps the old films on screen until its first film is in.
    let first = true
    for (const p of picks) {
      loadContent(p.id).then((film) => {
        if (!alive || !film.backdropPath) return
        if (first) { first = false; setFilms(addToSpotlight([], film)); setIdx(0) }
        else setFilms((shown) => addToSpotlight(shown, film))
      }).catch(() => { /* a film that fails to load is just left out */ })
    }
    return () => { alive = false }
  }, [picks])

  useEffect(() => {
    if (paused || trailer || films.length < 2) return
    const t = setTimeout(() => setIdx((i) => (i + 1) % films.length), DWELL_MS)
    return () => clearTimeout(t)
  }, [idx, paused, trailer, films.length])

  if (!films.length) {
    return <section className="h-[78vh] min-h-[560px] skeleton !rounded-none" aria-label="Loading featured films" />
  }

  const film = films[idx] ?? films[0]
  const inList = prefs.watchlist.includes(film.id)
  const trailerKey = film.trailers?.find((t) => t.site === 'youtube')?.key
  const imdb = film.ratings?.find((r) => r.source === 'IMDb')
  const queue = films.map((f, i) => ({ f, i })).filter(({ i }) => i !== idx)

  return (
    <section
      className="relative h-[82vh] min-h-[580px] max-h-[900px] overflow-hidden bg-black text-[#F4EFE6]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Featured films"
    >
      {films.map((f, i) => (
        <img
          key={f.id}
          src={f.backdropPath!.replace('/original/', '/w1280/')}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full object-cover object-[center_20%] transition-opacity duration-[1200ms]"
          style={{ opacity: i === idx ? 1 : 0, animation: i === idx ? `kenburns ${DWELL_MS + 2000}ms linear both` : undefined }}
        />
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.88)_0%,rgba(0,0,0,0.55)_38%,transparent_70%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--velvet)_0%,transparent_32%)]" />

      <div className="shell relative h-full flex items-end pb-14 sm:pb-20 gap-10">
        <div key={film.id} className="flex-1 max-w-[640px] swap-enter" aria-live="polite">
          <h1 className="font-display font-black uppercase leading-[0.86] tracking-[-0.01em] text-[clamp(3.2rem,8.5vw,7.4rem)] line-clamp-3 [text-wrap:balance]">
            {film.title}
          </h1>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] text-white/80">
            {imdb && (
              <span className="inline-flex items-center gap-2">
                <span className="text-[var(--tungsten)] text-xl">★</span>
                <span className="font-bold text-white text-[18px] tabular">{Number(imdb.value).toFixed(1)}</span>
                <span className="text-white/60 text-[13px]">{formatVotes(imdb.count)} votes</span>
              </span>
            )}
            <span className="tabular">{film.year}</span>
            {film.runtime ? <span>{formatRuntime(film.runtime)}</span> : null}
            <span>{film.genres.slice(0, 3).map(genreLabel).join(', ')}</span>
          </div>
          {film.overview && <p className="mt-4 text-[16px] leading-relaxed text-white/80 line-clamp-3 max-w-[58ch]">{film.overview}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {trailerKey && (
              <button className="btn btn-primary" onClick={() => setTrailer(trailerKey)}>
                <Play size={18} className="fill-current" /> Play trailer
              </button>
            )}
            <Link to={`/movie/${film.id}`} className="btn btn-ghost"><Info size={18} /> Details</Link>
            <button className="btn btn-ghost" onClick={() => toggleWatchlist(film.id)} aria-pressed={inList}>
              {inList ? <Check size={18} /> : <Plus size={18} />} {inList ? 'In watchlist' : 'Watchlist'}
            </button>
          </div>
        </div>

        <aside className="hidden lg:block w-[340px] shrink-0" aria-label="Up next">
          <p className="font-display font-extrabold text-[22px] text-[var(--tungsten)] mb-3">Up next</p>
          <ul className="space-y-1.5">
            {queue.slice(0, 3).map(({ f, i }, n) => (
              <li key={f.id}>
                <button
                  onClick={() => setIdx(i)}
                  className="group w-full flex items-center gap-3.5 p-2 rounded-[10px] text-left transition-colors hover:bg-white/10"
                >
                  <span className="w-[52px] aspect-[2/3] rounded-[4px] overflow-hidden shrink-0 transition-transform duration-500 group-hover:scale-105">
                    <Poster src={f.posterPath} title={f.title} size="w154" className="w-full h-full object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[15px] leading-snug line-clamp-2">{f.title}</span>
                    <span className="block text-[13px] text-white/60 mt-0.5 tabular">{f.year}</span>
                  </span>
                  {n === 0 && !paused && (
                    <span className="ml-auto self-stretch w-[3px] rounded-full bg-white/15 overflow-hidden shrink-0" aria-hidden>
                      <span key={idx} className="block w-full h-full bg-[var(--tungsten)] origin-top" style={{ animation: `progress-y ${DWELL_MS}ms linear both`, transformOrigin: 'top', transform: 'scaleY(0)' }} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex gap-2 lg:hidden">
        {films.map((f, i) => (
          <button key={f.id} onClick={() => setIdx(i)} aria-label={`Show ${f.title}`} aria-current={i === idx}
            className={`h-1.5 rounded-full transition-all duration-500 ${i === idx ? 'w-7 bg-[var(--tungsten)]' : 'w-1.5 bg-white/40'}`} />
        ))}
      </div>

      <TrailerModal videoKey={trailer} title={film.title} onClose={() => setTrailer(null)} />
    </section>
  )
}
