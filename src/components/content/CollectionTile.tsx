import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CollectionRecord } from '@/types'
import { loadCollections } from '@/services/dataLoader'
import { byIds } from '@/services/catalog'
import { Poster } from '@/components/ui/Poster'

let cached: CollectionRecord[] | null = null

/** Film series, most-voted first. Loaded once and shared. */
export function useCollections() {
  const [list, setList] = useState<CollectionRecord[]>(cached ?? [])
  useEffect(() => {
    if (cached) return
    loadCollections().then((c) => { cached = c; setList(c) })
  }, [])
  return list
}

export const seriesName = (name: string) => name.replace(/\s+Collection$/i, '')

/** Fanned posters of a series' first three films; the fan opens on hover. */
export function CollectionTile({ col, role = 'listitem' }: { col: CollectionRecord; role?: string }) {
  const films = byIds(col.parts).filter((f) => f.posterPath)
  const fan = films.slice(0, 3)
  const years = films.map((f) => f.year).filter(Boolean) as number[]
  const span = years.length ? (Math.min(...years) === Math.max(...years) ? `${years[0]}` : `${Math.min(...years)}–${Math.max(...years)}`) : ''
  return (
    <Link to={`/collection/${col.id}`} role={role} className="tile series-tile group block h-[300px] bg-[var(--screen)] border border-[var(--line-lo)] hover:border-[var(--tungsten)] transition-colors duration-300">
      <span className="absolute inset-x-0 top-6 flex justify-center" aria-hidden>
        {fan.map((p, i) => (
          <span key={p.id} data-i={fan.length === 3 ? i : i + 0.5}
            className="series-card w-[36%] aspect-[2/3] rounded-[5px] overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.6)] -mx-3">
            <Poster src={p.posterPath} title={p.title} className="w-full h-full object-cover" />
          </span>
        ))}
      </span>
      <span className="absolute inset-x-0 bottom-0 p-5 pt-12 bg-[linear-gradient(0deg,var(--screen)_60%,transparent)]">
        <span className="block font-display font-extrabold text-[24px] leading-[1.05] line-clamp-2 group-hover:text-[var(--tungsten)] transition-colors">{seriesName(col.name)}</span>
        <span className="block text-[13px] text-[var(--dust)] mt-1 tabular">{col.parts.length} films{span && `, ${span}`}</span>
      </span>
    </Link>
  )
}
