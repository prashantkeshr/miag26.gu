import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutGrid, List } from 'lucide-react'
import { PosterCard } from '@/components/content/PosterCard'
import { WideCard } from '@/components/content/WideCard'
import { byIds } from '@/services/catalog'
import { usePreferences } from '@/hooks/usePreferences'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

export function WatchlistPage() {
  const { prefs } = usePreferences()
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const v = useCatalogVersion()
  const items = useMemo(() => byIds(prefs.watchlist), [prefs.watchlist, v])
  useDocumentMeta({ title: 'Your watchlist' })

  return (
    <main className="page-enter pt-[calc(var(--header-h)+28px)] min-h-[70vh]">
      <div className="shell">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display font-black text-[clamp(2.6rem,6vw,4.4rem)] leading-[0.9]">Your watchlist</h1>
            <p className="text-[var(--dust)] mt-2 tabular">
              {items.length ? `${items.length} ${items.length === 1 ? 'film' : 'films'}, saved on this device` : 'Saved on this device'}
            </p>
          </div>
          {items.length > 0 && (
            <div className="flex rounded-full border border-[var(--line)] p-0.5" role="group" aria-label="Layout">
              {(['grid', 'list'] as const).map((v) => (
                <button key={v} onClick={() => setView(v)} aria-pressed={view === v} aria-label={v === 'grid' ? 'Poster grid' : 'List'}
                  className={`w-9 h-[28px] grid place-items-center rounded-full transition-colors ${view === v ? 'bg-[var(--light)] text-[var(--velvet)]' : 'text-[var(--dust)] hover:text-[var(--light)]'}`}>
                  {v === 'grid' ? <LayoutGrid size={15} /> : <List size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-[var(--r-panel)] border border-dashed border-[var(--line)] py-20 px-6 text-center">
            <p className="font-display font-extrabold text-3xl">Nothing saved yet</p>
            <p className="text-[var(--dust)] mt-2 max-w-md mx-auto">Tap the ribbon on any poster to save a film here for later.</p>
            <Link to="/top" className="btn btn-primary mt-8">Start with the Top 250</Link>
          </div>
        ) : view === 'grid' ? (
          <div key="grid" role="list" className="swap-enter grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-8">
            {items.map((item) => <PosterCard key={item.id} item={item} />)}
          </div>
        ) : (
          <div key="list" role="list" className="swap-enter grid md:grid-cols-2 gap-x-6 gap-y-1">
            {items.map((item) => <WideCard key={item.id} item={item} />)}
          </div>
        )}
      </div>
    </main>
  )
}
