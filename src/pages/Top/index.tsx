import { useMemo, useState } from 'react'
import { WideCard } from '@/components/content/WideCard'
import { browse, genreLabel } from '@/services/catalog'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const CHART_GENRES = ['', 'Drama', 'Crime', 'Action', 'Adventure', 'Comedy', 'Sci-Fi', 'Animation', 'Thriller', 'Romance', 'Horror', 'War', 'Western']

export function TopPage() {
  const [genre, setGenre] = useState('')
  const v = useCatalogVersion()
  const list = useMemo(() => browse({ genres: genre ? [genre] : [], sort: 'top' }).slice(0, 250), [genre, v])
  const heading = genre ? `Top 250 ${genreLabel(genre)} films` : 'Top 250 films'
  useDocumentMeta({ title: heading, description: 'The highest-ranked films on MOVI.GURU, weighted by rating and number of votes.' })

  return (
    <main className="page-enter pt-[calc(var(--header-h)+28px)] min-h-screen">
      <div className="shell max-w-[1000px]">
        <h1 className="font-display font-black text-[clamp(3rem,7vw,5rem)] leading-[0.9]">{heading}</h1>
        <p className="text-[var(--dust)] mt-3 max-w-[62ch]">
          Ranked by weighted rating. A film's score is pulled toward the catalogue average until it has enough votes,
          so a 9.0 from a few hundred people doesn't outrank a 9.0 from a million.
        </p>

        <div className="flex gap-2 overflow-x-auto mt-8 pb-1 [scrollbar-width:none]" role="toolbar" aria-label="Filter chart by genre">
          {CHART_GENRES.map((g) => (
            <button key={g || 'all'} className="chip" aria-pressed={g === genre} onClick={() => setGenre(g)}>{g ? genreLabel(g) : 'All genres'}</button>
          ))}
        </div>

        <ol key={genre} className="swap-enter mt-8 grid gap-1 border-t border-[var(--line-lo)] pt-4" aria-label={heading}>
          {list.map((item, i) => (
            <li key={item.id}><WideCard item={item} rank={i + 1} role="presentation" /></li>
          ))}
        </ol>
      </div>
    </main>
  )
}
