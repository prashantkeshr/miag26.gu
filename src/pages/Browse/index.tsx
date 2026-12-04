import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react'
import { PosterCard } from '@/components/content/PosterCard'
import { WideCard } from '@/components/content/WideCard'
import { SearchBar } from '@/components/search/SearchBar'
import {
  browse, genreCounts, genreLabel, DECADES, GENRE_ORDER, MOODS, SORTS, type SortKey,
} from '@/services/catalog'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const PAGE = 48
const RATINGS = [0, 6, 7, 8]

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="py-5 border-b border-[var(--line-lo)] last:border-0">
      <legend className="font-display font-extrabold text-[19px] mb-3">{title}</legend>
      {children}
    </fieldset>
  )
}

export function BrowsePage() {
  const [params, setParams] = useSearchParams()
  const [shown, setShown] = useState(PAGE)
  const [drawer, setDrawer] = useState(false)

  const q = params.get('q') ?? ''
  const genres = (params.get('genre') ?? '').split(',').filter(Boolean)
  const decade = params.get('decade') ?? ''
  const mood = params.get('mood') ?? ''
  const minRating = Number(params.get('min') ?? 0)
  const sort = (params.get('sort') as SortKey | null) ?? (q ? undefined : 'popular')
  const view = params.get('view') === 'list' ? 'list' : 'grid'

  const v = useCatalogVersion()
  const genreKey = genres.join(',')
  const results = useMemo(
    () => browse({ q, genres: genreKey ? genreKey.split(',') : [], decade, mood, minRating, sort }),
    [q, genreKey, decade, mood, minRating, sort, v],
  )
  const counts = useMemo(() => genreCounts(), [v])

  useEffect(() => { setShown(PAGE); setDrawer(false) }, [params])

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'view' })
  }
  const toggleGenre = (g: string) => {
    const next = genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g]
    set('genre', next.join(',') || null)
  }

  const moodObj = MOODS.find((m) => m.id === mood)
  const decadeObj = DECADES.find((d) => d.id === decade)
  const heading = (() => {
    if (q) return `Results for “${q}”`
    if (moodObj) return moodObj.label
    const era = decadeObj ? (decadeObj.id === 'golden' ? ' before 1960' : ` from the ${decadeObj.label}`) : ''
    if (genres.length) return `${genres.map(genreLabel).join(' + ')} films${era}`
    if (era) return `Films${era}`
    return sort === 'newest' ? 'Newest releases' : sort === 'rating' ? 'Highest rated films' : 'All films'
  })()

  useDocumentMeta({ title: heading, description: `Browse ${results.length.toLocaleString()} films on MOVI.GURU.` })

  const active = [
    ...genres.map((g) => ({ label: genreLabel(g), clear: () => toggleGenre(g) })),
    decadeObj && { label: decadeObj.label, clear: () => set('decade', null) },
    moodObj && { label: moodObj.label, clear: () => set('mood', null) },
    minRating > 0 && { label: `Rated ${minRating}+`, clear: () => set('min', null) },
  ].filter(Boolean) as { label: string; clear: () => void }[]

  const filters = (
    <>
      <FilterGroup title="Genres">
        <div className="flex flex-wrap gap-2">
          {GENRE_ORDER.map((g) => (
            <button key={g} className="chip !h-8 !px-3" aria-pressed={genres.includes(g)} onClick={() => toggleGenre(g)}>
              {genreLabel(g)} <span className="opacity-50 tabular text-[11px]">{counts[g]?.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Decade">
        <div className="grid grid-cols-2 gap-1.5">
          {DECADES.map((d) => (
            <button key={d.id} className="chip !h-8 justify-center" aria-pressed={decade === d.id} onClick={() => set('decade', decade === d.id ? null : d.id)}>{d.label}</button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Mood">
        <div className="flex flex-col gap-1">
          {MOODS.map((m) => (
            <button key={m.id} onClick={() => set('mood', mood === m.id ? null : m.id)} aria-pressed={mood === m.id}
              className={`text-left px-3 py-2 rounded-lg text-[14px] transition-colors ${mood === m.id ? 'bg-[var(--tungsten-wash)] text-[var(--tungsten)] font-semibold' : 'hover:bg-[var(--seat)]'}`}>
              {m.label}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Minimum rating">
        <div className="flex gap-1.5">
          {RATINGS.map((r) => (
            <button key={r} className="chip !h-8 flex-1 justify-center" aria-pressed={minRating === r} onClick={() => set('min', r ? String(r) : null)}>
              {r ? `${r}+` : 'Any'}
            </button>
          ))}
        </div>
      </FilterGroup>
    </>
  )

  return (
    <main className="page-enter pt-[calc(var(--header-h)+28px)] min-h-screen">
      <div className="shell">
        <div className="md:hidden mb-5"><SearchBar initialValue={q} /></div>

        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display font-black text-[clamp(2.4rem,5vw,3.6rem)] leading-[0.95] [text-wrap:balance]">{heading}</h1>
            <p className="text-[var(--dust)] mt-2 tabular">{results.length.toLocaleString()} {results.length === 1 ? 'film' : 'films'}</p>
          </div>
          <div className="flex items-center gap-2">
            <button className="chip lg:hidden" onClick={() => setDrawer(true)}><SlidersHorizontal size={15} /> Filters{active.length ? ` (${active.length})` : ''}</button>
            <label className="sr-only" htmlFor="sort">Sort by</label>
            <select
              id="sort"
              value={sort ?? ''}
              onChange={(e) => set('sort', e.target.value || null)}
              className="h-[34px] pl-3 pr-8 rounded-full bg-[var(--seat)] border border-[var(--line)] text-[13px] font-semibold outline-none focus-visible:border-[var(--tungsten)]"
            >
              {q && <option value="">Best match</option>}
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <div className="flex rounded-full border border-[var(--line)] p-0.5" role="group" aria-label="Layout">
              {(['grid', 'list'] as const).map((v) => (
                <button key={v} onClick={() => set('view', v === 'grid' ? null : v)} aria-pressed={view === v} aria-label={v === 'grid' ? 'Poster grid' : 'List'}
                  className={`w-9 h-[28px] grid place-items-center rounded-full transition-colors ${view === v ? 'bg-[var(--light)] text-[var(--velvet)]' : 'text-[var(--dust)] hover:text-[var(--light)]'}`}>
                  {v === 'grid' ? <LayoutGrid size={15} /> : <List size={16} />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {active.map((a) => (
              <button key={a.label} onClick={a.clear} className="chip !h-8" aria-pressed="true" aria-label={`Remove ${a.label}`}>{a.label} <X size={13} /></button>
            ))}
            <button onClick={() => setParams(q ? { q } : {})} className="text-[13px] font-semibold text-[var(--dust)] hover:text-[var(--light)] ml-1">Clear all</button>
          </div>
        )}

        <div className="grid lg:grid-cols-[260px_1fr] gap-10">
          <aside className="hidden lg:block sticky top-[calc(var(--header-h)+16px)] self-start max-h-[calc(100vh-var(--header-h)-32px)] overflow-y-auto pr-2 [scrollbar-width:thin]" aria-label="Filters">
            {filters}
          </aside>

          <section aria-label="Results" key={`${params.toString()}`} className="swap-enter min-w-0">
            {results.length === 0 ? (
              <div className="py-20 text-center">
                <p className="font-display font-extrabold text-3xl">No films match these filters</p>
                <p className="text-[var(--dust)] mt-2">Remove a filter or check the spelling of your search.</p>
                {active.length > 0 && <button className="btn btn-quiet mt-6" onClick={() => setParams(q ? { q } : {})}>Clear filters</button>}
              </div>
            ) : view === 'grid' ? (
              <div role="list" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8">
                {results.slice(0, shown).map((item, i) => <PosterCard key={item.id} item={item} eager={i < 10} />)}
              </div>
            ) : (
              <div role="list" className="grid md:grid-cols-2 gap-x-6 gap-y-1">
                {results.slice(0, shown).map((item, i) => <WideCard key={item.id} item={item} rank={sort === 'top' && !q ? i + 1 : undefined} />)}
              </div>
            )}

            {shown < results.length && (
              <div className="mt-12 flex flex-col items-center gap-3">
                <p className="text-[13px] text-[var(--dust)] tabular">Showing {shown.toLocaleString()} of {results.length.toLocaleString()}</p>
                <button className="btn btn-quiet" onClick={() => setShown((s) => s + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more</button>
              </div>
            )}
          </section>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal aria-label="Filters">
          <div className="absolute inset-0 bg-black/60 page-enter" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 w-[min(360px,90vw)] bg-[var(--screen)] p-5 overflow-y-auto shadow-2xl" style={{ animation: 'rise 320ms var(--ease-out)' }}>
            <div className="flex items-center justify-between">
              <p className="font-display font-black text-3xl">Filters</p>
              <button onClick={() => setDrawer(false)} className="p-2 rounded-full hover:bg-[var(--seat)]" aria-label="Close filters"><X size={20} /></button>
            </div>
            {filters}
          </div>
        </div>
      )}
    </main>
  )
}
