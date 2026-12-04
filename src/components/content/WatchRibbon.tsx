import { Check, Plus } from 'lucide-react'
import { usePreferences } from '@/hooks/usePreferences'

interface WatchRibbonProps {
  id: string
  title: string
  className?: string
  small?: boolean
}

/** Bookmark-shaped toggle that sits on a poster corner. */
export function WatchRibbon({ id, title, className = '', small }: WatchRibbonProps) {
  const { prefs, toggleWatchlist } = usePreferences()
  const on = prefs.watchlist.includes(id)
  const w = small ? 26 : 34
  const h = small ? 36 : 46

  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleWatchlist(id) }}
      aria-pressed={on}
      aria-label={on ? `Remove ${title} from watchlist` : `Add ${title} to watchlist`}
      title={on ? 'In your watchlist' : 'Add to watchlist'}
      className={`group/rib absolute z-10 top-0 left-0 ${className}`}
      style={{ width: w, height: h }}
    >
      <svg viewBox="0 0 34 46" width={w} height={h} className="absolute inset-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]" aria-hidden>
        <path
          d="M0 0h34v46l-17-7.5L0 46z"
          className={`transition-colors duration-200 ${on ? 'fill-[var(--tungsten)]' : 'fill-[rgba(13,11,16,0.72)] group-hover/rib:fill-[rgba(13,11,16,0.92)]'}`}
        />
      </svg>
      <span className={`relative grid place-items-center h-[78%] transition-transform duration-300 group-hover/rib:scale-110 ${on ? 'text-[var(--tungsten-ink)]' : 'text-white'}`}>
        {on ? <Check size={small ? 14 : 18} strokeWidth={3} /> : <Plus size={small ? 14 : 18} strokeWidth={2.5} />}
      </span>
    </button>
  )
}
