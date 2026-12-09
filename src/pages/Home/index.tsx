import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SearchIndexEntry } from '@/types'
import { HeroSpotlight } from '@/components/home/HeroSpotlight'
import { Rail } from '@/components/content/Rail'
import { PosterCard } from '@/components/content/PosterCard'
import { WideCard } from '@/components/content/WideCard'
import { SectionHeader } from '@/components/ui/SectionHeader'
import { Poster } from '@/components/ui/Poster'
import {
  browse, topRanked, mostVoted, newReleases, hiddenGems, postersFor, byIds,
  MOODS, DECADES, genreLabel, posterAt,
} from '@/services/catalog'
import { CollectionTile, useCollections } from '@/components/content/CollectionTile'
import { usePreferences } from '@/hooks/usePreferences'
import { region, isLocal } from '@/services/regional'
import { getAllContent } from '@/services/searchEngine'
import { pickSpotlight } from '@/services/spotlight'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const POSTER_W = 'clamp(140px, 42vw, 196px)'
const SHELF_GENRES = ['Action', 'Comedy', 'Drama', 'Thriller', 'Sci-Fi', 'Horror', 'Romance', 'Crime', 'Animation', 'Documentary']

function PosterRail({ items, label }: { items: SearchIndexEntry[]; label: string }) {
  return (
    <Rail itemWidth={POSTER_W} label={label}>
      {items.map((item, i) => <PosterCard key={item.id} item={item} eager={i < 6} />)}
    </Rail>
  )
}

function RankRail({ items }: { items: SearchIndexEntry[] }) {
  return (
    <Rail itemWidth="clamp(230px, 64vw, 290px)" gap={8} label="Top 10 ranked films">
      {items.map((item, i) => (
        <div key={item.id} className="rank-card flex items-start" role="listitem">
          <span className="rank-num w-[40%] shrink-0 text-right pr-1 pt-4 select-none" aria-hidden>{i + 1}</span>
          <div className="flex-1 min-w-0 relative">
            <PosterCard item={item} role="presentation" eager />
          </div>
        </div>
      ))}
    </Rail>
  )
}

/** What's popular in the reader's country: local films, new local releases, local series. Not shown for the
 *  US, where "local" is most of the catalogue already. */
function LocalShelf() {
  const { prefs } = usePreferences()
  const here = region(prefs.market)
  const [shelf, setShelf] = useState<'films' | 'new' | 'series'>('films')
  const v = useCatalogVersion()
  const items = useMemo(() => {
    if (shelf === 'series') return browse({ kind: 'tv', local: true, sort: 'local' }).slice(0, 20)
    const films = browse({ local: true, sort: 'local' })
    if (shelf === 'films') return films.slice(0, 20)
    const latest = Math.max(0, ...films.map((e) => e.year ?? 0))
    return films.filter((e) => (e.year ?? 0) >= latest - 1).slice(0, 20)
  }, [shelf, v, prefs.market])
  if (!here || prefs.market === 'US') return null
  const tabs = [
    { id: 'films', label: `${here.adjective} films`, href: '/discover?local=1', blurb: `The best-known ${here.adjective} films, with a lift for ones you can stream in ${here.name}` },
    { id: 'new', label: 'New releases', href: '/discover?local=1&sort=newest', blurb: `${here.adjective} films from the last two years` },
    { id: 'series', label: `${here.adjective} series`, href: '/tv?local=1', blurb: `${here.adjective} TV series, most popular first` },
  ] as const
  const current = tabs.find((t) => t.id === shelf)!
  return (
    <section className="shell mt-20">
      <SectionHeader title={`Popular in ${here.name}`} description={current.blurb} href={current.href} />
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 mb-6 [scrollbar-width:none]" role="toolbar" aria-label="Pick a list">
        {tabs.map((t) => (
          <button key={t.id} className="chip" aria-pressed={t.id === shelf} onClick={() => setShelf(t.id)}>{t.label}</button>
        ))}
      </div>
      <div key={shelf + prefs.market} className="swap-enter">
        {items.length ? <PosterRail items={items} label={current.label} /> : <div className="skeleton h-72" />}
      </div>
    </section>
  )
}

const TV_SHELVES = [
  { id: 'top', label: 'Top rated', href: '/top/tv', blurb: 'Ranked by weighted rating' },
  { id: 'popular', label: 'Most voted', href: '/tv?sort=popular', blurb: 'The series the most people have rated' },
  { id: 'new', label: 'New series', href: '/tv?sort=newest', blurb: 'Shows that started in the last three years' },
] as const

function TvShelf() {
  const [shelf, setShelf] = useState<(typeof TV_SHELVES)[number]['id']>('top')
  const v = useCatalogVersion()
  const items = useMemo(() => {
    if (shelf === 'new') {
      const all = browse({ kind: 'tv', sort: 'popular' })
      const latest = Math.max(0, ...all.map((e) => e.year ?? 0))
      return all.filter((e) => (e.year ?? 0) >= latest - 2).slice(0, 20)
    }
    return browse({ kind: 'tv', sort: shelf }).slice(0, 20)
  }, [shelf, v])
  const current = TV_SHELVES.find((s) => s.id === shelf)!
  if (!items.length) return null  // the series index loads after the films
  return (
    <section className="shell mt-20">
      <SectionHeader title="TV series" description={current.blurb} href={current.href} />
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 mb-6 [scrollbar-width:none]" role="toolbar" aria-label="Pick a list">
        {TV_SHELVES.map((s) => (
          <button key={s.id} className="chip" aria-pressed={s.id === shelf} onClick={() => setShelf(s.id)}>{s.label}</button>
        ))}
      </div>
      <div key={shelf} className="swap-enter">
        <PosterRail items={items} label={`${current.label} TV series`} />
      </div>
    </section>
  )
}

function GenreShelf() {
  const [genre, setGenre] = useState(SHELF_GENRES[0])
  const v = useCatalogVersion()
  const items = useMemo(() => browse({ genres: [genre], sort: 'top' }).slice(0, 20), [genre, v])
  return (
    <section className="shell mt-20">
      <SectionHeader title="Browse by genre" href={`/discover?genre=${encodeURIComponent(genre)}`} />
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 mb-6 [scrollbar-width:none]" role="toolbar" aria-label="Pick a genre">
        {SHELF_GENRES.map((g) => (
          <button key={g} className="chip" aria-pressed={g === genre} onClick={() => setGenre(g)}>{genreLabel(g)}</button>
        ))}
      </div>
      <div key={genre} className="swap-enter">
        <PosterRail items={items} label={`Top ${genreLabel(genre)} films`} />
      </div>
    </section>
  )
}

function MoodTiles() {
  return (
    <section className="shell mt-20">
      <SectionHeader title="Pick a mood" description="Collections built from genre combinations across the catalogue" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {MOODS.map((m) => (
          <Link key={m.id} to={`/discover?mood=${m.id}`} className="tile group h-[150px] p-5 flex flex-col justify-end bg-[var(--screen)] border border-[var(--line-lo)] hover:border-[var(--tungsten)] transition-colors duration-300">
            <span className="tile-art" aria-hidden>
              {postersFor({ mood: m.id }, 3).map((p) => <img key={p.id} src={posterAt(p.posterPath, 'w185')} alt="" loading="lazy" />)}
            </span>
            <span className="absolute inset-0 -z-[1] bg-[linear-gradient(90deg,var(--screen)_48%,transparent_85%)]" aria-hidden />
            <span className="font-display font-extrabold text-[26px] leading-none group-hover:text-[var(--tungsten)] transition-colors">{m.label}</span>
            <span className="text-[13px] text-[var(--dust)] mt-1.5 max-w-[22ch]">{m.blurb}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function SeriesRail() {
  const series = useCollections().slice(0, 16)
  if (!series.length) return null
  return (
    <section className="shell mt-20">
      <SectionHeader title="Film series" description="Trilogies, sagas and franchises, every part in release order" href="/collections" />
      <Rail itemWidth="clamp(200px, 58vw, 250px)" label="Film series">
        {series.map((c) => <CollectionTile key={c.id} col={c} />)}
      </Rail>
    </section>
  )
}

function DecadeRail() {
  return (
    <section className="shell mt-20">
      <SectionHeader title="Through the decades" />
      <Rail itemWidth="clamp(200px, 58vw, 250px)" label="Decades">
        {DECADES.map((d) => {
          const posters = postersFor({ decade: d.id }, 3)
          return (
            <Link key={d.id} to={`/discover?decade=${d.id}`} role="listitem" className="tile group block h-[300px] bg-[var(--screen)] border border-[var(--line-lo)] hover:border-[var(--tungsten)] transition-colors duration-300">
              <span className="absolute inset-x-0 top-6 flex justify-center" aria-hidden>
                {posters.map((p, i) => (
                  <span
                    key={p.id}
                    className="w-[38%] aspect-[2/3] rounded-[5px] overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.6)] -mx-3 transition-transform duration-500 ease-[var(--ease-out)]"
                    style={{ transform: `rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -6 : 8}px)`, zIndex: i === 1 ? 2 : 1 }}
                  >
                    <Poster src={p.posterPath} title={p.title} className="w-full h-full object-cover" />
                  </span>
                ))}
              </span>
              <span className="absolute inset-x-0 bottom-0 p-5 bg-[linear-gradient(0deg,var(--screen)_55%,transparent)]">
                <span className="block font-display font-black text-[48px] leading-none tabular group-hover:text-[var(--tungsten)] transition-colors">{d.label}</span>
              </span>
            </Link>
          )
        })}
      </Rail>
    </section>
  )
}

export function HomePage() {
  const { prefs } = usePreferences()
  useDocumentMeta({
    title: 'MOVI.GURU — Ratings, rankings and where to watch',
    description: 'Browse 50,000 films and 10,000 TV series by genre, decade and mood. See ratings, top charts, episodes, cast, trailers and where to stream.',
  })

  const v = useCatalogVersion()
  // A fresh draw of the reader's country's recent hits on every visit, and again when they change country.
  // Drawn once the first part of the index is in and then kept, so the hero doesn't swap films under the reader.
  const indexIn = v > 0 && getAllContent().length > 0
  const spotlight = useMemo(
    () => (indexIn ? pickSpotlight(getAllContent(), { n: 8, isLocal: (e) => isLocal(e, prefs.market) }) : []),
    [indexIn, prefs.market],
  )
  const top10 = useMemo(() => topRanked(10), [v])
  const fanFavourites = useMemo(() => mostVoted(20), [v])
  const fresh = useMemo(() => newReleases(6), [v])
  const gems = useMemo(() => hiddenGems(6), [v])
  const recent = useMemo(() => byIds(prefs.recentlyViewed), [prefs.recentlyViewed, v])

  return (
    <main className="page-enter">
      <HeroSpotlight picks={spotlight} />

      <section className="shell mt-14">
        <SectionHeader title="Top 10 on MOVI.GURU" description="Ranked by weighted rating, so films need both high scores and lots of votes" href="/top" />
        <RankRail items={top10} />
      </section>

      <LocalShelf />

      {recent.length > 0 && (
        <section className="shell mt-20">
          <SectionHeader title="Recently viewed" />
          <PosterRail items={recent} label="Recently viewed" />
        </section>
      )}

      <GenreShelf />

      <TvShelf />

      <section className="shell mt-20 grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeader title="New this year" description="Recent releases rated 6.5 or higher, ordered by votes" href="/discover?sort=newest" />
          <div role="list" className="grid gap-1">{fresh.map((item) => <WideCard key={item.id} item={item} />)}</div>
        </div>
        <div>
          <SectionHeader title="Hidden gems" description="Rated 7.6 or higher by 10,000 to 40,000 voters" href="/discover?sort=rating&min=7.6" />
          <div role="list" className="grid gap-1">{gems.map((item) => <WideCard key={item.id} item={item} />)}</div>
        </div>
      </section>

      <section className="shell mt-20">
        <SectionHeader title="Fan favourites" description="The most-voted films of all time" href="/discover?sort=popular" />
        <PosterRail items={fanFavourites} label="Fan favourites" />
      </section>

      <SeriesRail />
      <MoodTiles />
      <DecadeRail />
    </main>
  )
}
