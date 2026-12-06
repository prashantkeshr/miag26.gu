import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { SearchIndexEntry } from '@/types'
import { Poster } from '@/components/ui/Poster'
import { Rating } from '@/components/ui/Rating'
import { WatchRibbon } from '@/components/content/WatchRibbon'
import { genreLabel, isSeries, titleHref, yearSpan } from '@/services/catalog'

interface WideCardProps {
  item: SearchIndexEntry
  rank?: number
  role?: string
}

/** Horizontal list card: thumbnail left, details right. Hover sweeps a tungsten wash across and tilts the thumb. */
export function WideCard({ item, rank, role = 'listitem' }: WideCardProps) {
  return (
    <div className="wide-card" role={role}>
      {rank != null && (
        <span className="font-display font-extrabold text-[28px] leading-none w-9 shrink-0 self-center text-right text-[var(--dim)] tabular">
          {rank}
        </span>
      )}
      <div className="wc-thumb relative z-[1]">
        <Link to={titleHref(item)} tabIndex={-1} aria-hidden className="block w-full h-full">
          <Poster src={item.posterPath} title={item.title} size="w154" className="w-full h-full object-cover" />
        </Link>
        <WatchRibbon id={item.id} title={item.title} small />
      </div>
      <Link to={titleHref(item)} className="flex-1 min-w-0 flex items-center gap-3 after:absolute after:inset-0 after:content-['']">
        <div className="flex-1 min-w-0">
          <p className="wc-title font-semibold text-[15px] leading-snug line-clamp-2 transition-colors">{item.title}</p>
          <p className="text-[13px] text-[var(--dust)] mt-1 flex flex-wrap gap-x-3">
            {item.year ? <span className="tabular">{isSeries(item) ? yearSpan(item) : item.year}</span> : null}
            {isSeries(item) && <span>{item.mini ? 'Limited series' : 'Series'}</span>}
            <span className="truncate">{(item.genres ?? []).slice(0, 2).map(genreLabel).join(', ')}</span>
          </p>
          <Rating value={item.rating} votes={item.popularity} className="mt-1.5" />
        </div>
        <ChevronRight size={20} className="wc-go shrink-0 text-[var(--tungsten)]" aria-hidden />
      </Link>
    </div>
  )
}
