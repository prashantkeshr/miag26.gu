import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import type { SearchIndexEntry } from '@/types'
import { Poster } from '@/components/ui/Poster'
import { Rating } from '@/components/ui/Rating'
import { WatchRibbon } from '@/components/content/WatchRibbon'
import { formatVotes, genreLabel, isSeries, titleHref, yearSpan } from '@/services/catalog'

interface PosterCardProps {
  item: SearchIndexEntry
  eager?: boolean
  role?: string
}

/** Vertical 2:3 card. Hover lifts the frame and slides a detail panel up over the poster. */
export function PosterCard({ item, eager, role = 'listitem' }: PosterCardProps) {
  const href = titleHref(item)
  const series = isSeries(item)
  return (
    <div className="poster-card" role={role}>
      <div className="pc-frame">
        <Link to={href} className="absolute inset-0" aria-label={`${item.title}${item.year ? ` (${item.year})` : ''}`}>
          <Poster src={item.posterPath} title={item.title} className="pc-img" eager={eager} />
          <div className="pc-reveal" aria-hidden>
            <p className="text-[13px] font-semibold flex items-center gap-2">
              {item.rating ? <span className="text-[var(--tungsten)]">★ {item.rating.toFixed(1)}</span> : null}
              {item.popularity ? <span className="opacity-70">{formatVotes(item.popularity)} votes</span> : null}
            </p>
            <p className="text-[12px] opacity-80 mt-1 line-clamp-2">{(item.genres ?? []).slice(0, 3).map(genreLabel).join(', ')}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold">
              <Info size={13} /> View details
            </p>
          </div>
        </Link>
        <WatchRibbon id={item.id} title={item.title} />
      </div>

      <div className="pt-2.5 px-0.5">
        <Rating value={item.rating} />
        <Link to={href} className="pc-title block mt-1 text-[14px] font-semibold leading-snug line-clamp-2" tabIndex={-1}>
          {item.title}
        </Link>
        {item.year ? (
          <p className="text-[12.5px] text-[var(--dust)] mt-0.5 flex gap-2">
            <span className="tabular">{series ? yearSpan(item) : item.year}</span>
            {series && <span>{item.mini ? 'Limited series' : 'Series'}</span>}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function PosterCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[2/3]" />
      <div className="skeleton h-3.5 w-10 mt-3" />
      <div className="skeleton h-4 w-4/5 mt-2" />
    </div>
  )
}
