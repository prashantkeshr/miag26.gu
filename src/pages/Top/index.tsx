import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { WideCard } from '@/components/content/WideCard'
import { browse, genreLabel } from '@/services/catalog'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const FILM_GENRES = ['', 'Drama', 'Crime', 'Action', 'Adventure', 'Comedy', 'Sci-Fi', 'Animation', 'Thriller', 'Romance', 'Horror', 'War', 'Western']
const SERIES_GENRES = ['', 'Drama', 'Crime', 'Comedy', 'Action', 'Animation', 'Mystery', 'Sci-Fi', 'Fantasy', 'Thriller', 'Documentary', 'Reality-TV']

export function TopPage({ kind = 'movie' }: { kind?: 'movie' | 'tv' }) {
  const [genre, setGenre] = useState('')
  const v = useCatalogVersion()
  const tv = kind === 'tv'
  const noun = tv ? 'series' : 'films'
  const list = useMemo(() => browse({ kind, genres: genre ? [genre] : [], sort: 'top' }).slice(0, 250), [kind, genre, v])
  const heading = genre ? `Top 250 ${genreLabel(genre)} ${noun}` : `Top 250 ${noun}`
  useDocumentMeta({ title: heading, description: `The highest-ranked ${noun} on MOVI.GURU, weighted by rating and number of votes.` })
  const genres = tv ? SERIES_GENRES : FILM_GENRES

  return (
    <main className="page-enter pt-[calc(var(--header-h)+28px)] min-h-screen">
      <div className="shell max-w-[1000px]">
        <h1 className="font-display font-black text-[clamp(3rem,7vw,5rem)] leading-[0.9]">{heading}</h1>
        <nav className="mt-5 flex gap-2" aria-label="Chart">
          <Link to="/top" className="chip" aria-current={!tv ? 'page' : undefined} aria-pressed={!tv}>Films</Link>
          <Link to="/top/tv" className="chip" aria-current={tv ? 'page' : undefined} aria-pressed={tv}>Series</Link>
        </nav>
        <p className="text-[var(--dust)] mt-4 max-w-[62ch]">
          Ranked by weighted rating. A {tv ? "series'" : "film's"} score is pulled toward the catalogue average until it has enough votes,
          so a 9.0 from a few hundred people doesn't outrank a 9.0 from a million.
        </p>

        <div className="flex gap-2 overflow-x-auto mt-8 pb-1 [scrollbar-width:none]" role="toolbar" aria-label="Filter chart by genre">
          {genres.map((g) => (
            <button key={g || 'all'} className="chip" aria-pressed={g === genre} onClick={() => setGenre(g)}>{g ? genreLabel(g) : 'All genres'}</button>
          ))}
        </div>

        <ol key={kind + genre} className="swap-enter mt-8 grid gap-1 border-t border-[var(--line-lo)] pt-4" aria-label={heading}>
          {list.map((item, i) => (
            <li key={item.id}><WideCard item={item} rank={i + 1} role="presentation" /></li>
          ))}
        </ol>
      </div>
    </main>
  )
}
