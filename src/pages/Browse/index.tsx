import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { PersonHit } from '@/types'
import { ensurePeople, searchPeople } from '@/services/peopleSearch'
import { ensureAka } from '@/services/searchEngine'
import { Avatar } from '@/components/ui/Avatar'
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react'
import { PosterCard } from '@/components/content/PosterCard'
import { WideCard } from '@/components/content/WideCard'
import { SearchBar } from '@/components/search/SearchBar'
import {
  browse, type Kind, versionCounts, countryCounts, countryName, genreCounts, genreLabel, languageCounts, languageName, DECADES, GENRE_ORDER, MOODS, SORTS, type SortKey,
} from '@/services/catalog'
import { loadStreaming } from '@/services/dataLoader'
import { region } from '@/services/regional'
import { GLOBAL } from '@/services/detectRegion'
import { usePreferences } from '@/hooks/usePreferences'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'

const PAGE = 48
const RATINGS = [0, 6, 7, 8]
const MARKET_NAME: Record<string, string> = { IN: 'India', US: 'the US', GB: 'the UK', JP: 'Japan', KR: 'South Korea', AU: 'Australia' }

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="py-5 border-b border-[var(--line-lo)] last:border-0">
      <legend className="font-display font-extrabold text-[19px] mb-3">{title}</legend>
      {children}
    </fieldset>
  )
}

const NOUN: Record<Kind, [string, string, string]> = {
  movie: ['film', 'films', 'Films'], tv: ['series', 'series', 'Series'], all: ['title', 'titles', 'Titles'],
}

/** /discover (films), /tv (series) and /search (both, narrowed with ?type=films|series) */
export function BrowsePage({ kind: routeKind }: { kind?: 'tv' }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [shown, setShown] = useState(PAGE)
  const [drawer, setDrawer] = useState(false)

  const q = params.get('q') ?? ''
  const genres = (params.get('genre') ?? '').split(',').filter(Boolean)
  const decade = params.get('decade') ?? ''
  const mood = params.get('mood') ?? ''
  const minRating = Number(params.get('min') ?? 0)
  // Without a search, lists open on what's popular in the reader's country
  const sort = (params.get('sort') as SortKey | null) ?? (q ? undefined : 'local')
  const local = params.get('local') === '1'
  const dub = params.get('dub') ?? ''
  const view = params.get('view') === 'list' ? 'list' : 'grid'
  const lang = params.get('lang') ?? ''
  const country = params.get('country') ?? ''
  const on = params.get('on') ?? ''
  const typeParam = params.get('type')
  const kind: Kind = routeKind ?? (typeParam === 'series' ? 'tv' : typeParam === 'films' ? 'movie' : q ? 'all' : 'movie')
  const [one, many, Many] = NOUN[kind]
  const { prefs } = usePreferences()
  const here = region(prefs.market)

  // Provider → title ids streaming in the reader's country (loaded with the page, ~100 KB)
  const [streaming, setStreaming] = useState<{ key: string; providers: Record<string, string[]> } | null>(null)
  const streamKey = `${prefs.market}:${kind}`
  useEffect(() => {
    let alive = true
    // the global mode has no country to stream in, so there is no file to fetch
    if (prefs.market === GLOBAL) { setStreaming({ key: streamKey, providers: {} }); return }
    setStreaming(null)
    loadStreaming(prefs.market, kind).then((providers) => { if (alive) setStreaming({ key: streamKey, providers }) })
    return () => { alive = false }
  }, [prefs.market, kind, streamKey])
  const providerNames = streaming ? Object.keys(streaming.providers) : []
  const onIds = useMemo(() => (on && streaming ? new Set(streaming.providers[on] ?? []) : undefined), [on, streaming])
  const waitingForProvider = !!on && !streaming

  const [peopleHits, setPeopleHits] = useState<PersonHit[]>([])
  useEffect(() => {
    let alive = true
    if (q.trim().length < 3) { setPeopleHits([]); return }
    ensurePeople().then(() => { if (alive) setPeopleHits(searchPeople(q, 8)) })
    ensureAka()  // original titles: results recompute when they arrive
    return () => { alive = false }
  }, [q])

  const v = useCatalogVersion()
  const genreKey = genres.join(',')
  const results = useMemo(
    () => browse({
      kind, q, genres: genreKey ? genreKey.split(',') : [], decade, mood, minRating, sort, language: lang || undefined, country: country || undefined, local,
      dub: dub || undefined, only: onIds, onlyKey: onIds ? `${streaming?.key}:${on}` : undefined,
    }),
    [kind, q, genreKey, decade, mood, minRating, sort, lang, country, local, dub, onIds, streaming?.key, on, v],
  )
  const countKind = kind === 'tv' ? 'tv' : 'movie'
  const counts = useMemo(() => genreCounts(countKind), [countKind, v])
  // Series genres include Reality-TV, Talk-Show and others films don't have: list what's there, biggest first
  const genreList = useMemo(() => (countKind === 'tv' ? Object.keys(counts).sort((a, b) => counts[b] - counts[a]) : GENRE_ORDER), [countKind, counts])
  const languages = useMemo(() => languageCounts(countKind).slice(0, 14), [countKind, v])
  const countries = useMemo(() => countryCounts(countKind).slice(0, 16), [countKind, v])
  // Indian language versions (original or dubbed)
  const versions = useMemo(() => versionCounts(countKind).filter(([l]) => ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr'].includes(l)), [countKind, v])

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
    if (dub && !genres.length && !on && !country && !lang) return `${Many} available in ${languageName(dub)}`
    const tongue = lang ? `${languageName(lang)} ` : local && here ? `${here.adjective} ` : ''
    const from = country ? ` from ${countryName(country)}` : ''
    if (on) return tongue || from ? `${tongue}${tongue ? many : Many}${from} on ${on}` : `${kind === 'tv' ? 'Series streaming' : 'Streaming'} on ${on}`
    if (moodObj) return kind === 'tv' ? `${moodObj.label} series` : moodObj.label
    // "Thriller films from South Korea in the 2010s"; without a country, "… from the 2010s"
    const era = decadeObj ? (decadeObj.id === 'golden' ? ' before 1960' : ` ${from ? 'in' : 'from'} the ${decadeObj.label}`) : ''
    if (genres.length) return `${tongue}${genres.map(genreLabel).join(' + ')} ${many}${from}${era}`
    if (tongue || from || era) return `${tongue ? `${tongue}${many}` : Many}${from}${era}`
    if (kind === 'tv') return sort === 'newest' ? 'Newest series' : sort === 'rating' ? 'Highest rated series' : sort === 'local' && here ? `Series popular in ${here.name}` : 'TV series'
    return sort === 'newest' ? 'Newest releases' : sort === 'rating' ? 'Highest rated films' : sort === 'local' && here ? `Films popular in ${here.name}` : 'All films'
  })()

  useDocumentMeta({ title: heading, description: `Browse ${results.length.toLocaleString()} ${many} on MOVI.GURU.` })

  // Films ⇄ series keeps the other filters (a genre that only series have is dropped by the filter itself)
  const switchKind = (to: Kind) => {
    const next = new URLSearchParams(params)
    next.delete('on')
    if (q) {
      if (to === 'all') next.delete('type')
      else next.set('type', to === 'tv' ? 'series' : 'films')
      setParams(next)
    } else {
      next.delete('type')
      const s = next.toString()
      navigate(`${to === 'tv' ? '/tv' : '/discover'}${s ? `?${s}` : ''}`)
    }
  }
  const kinds: [Kind, string][] = q ? [['all', 'Everything'], ['movie', 'Films'], ['tv', 'Series']] : [['movie', 'Films'], ['tv', 'Series']]

  const active = [
    ...genres.map((g) => ({ label: genreLabel(g), clear: () => toggleGenre(g) })),
    decadeObj && { label: decadeObj.label, clear: () => set('decade', null) },
    moodObj && { label: moodObj.label, clear: () => set('mood', null) },
    minRating > 0 && { label: `Rated ${minRating}+`, clear: () => set('min', null) },
    lang && { label: languageName(lang), clear: () => set('lang', null) },
    country && { label: countryName(country), clear: () => set('country', null) },
    local && here && { label: `${here.adjective} only`, clear: () => set('local', null) },
    dub && { label: `In ${languageName(dub)}`, clear: () => set('dub', null) },
    on && { label: `On ${on}`, clear: () => set('on', null) },
  ].filter(Boolean) as { label: string; clear: () => void }[]

  const filters = (
    <>
      <FilterGroup title="Genres">
        <div className="flex flex-wrap gap-2">
          {genreList.map((g) => (
            <button key={g} className="chip !h-8 !px-3" aria-pressed={genres.includes(g)} onClick={() => toggleGenre(g)}>
              {genreLabel(g)} <span className="opacity-50 tabular text-[11px]">{counts[g]?.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title={prefs.market === GLOBAL ? 'Streaming' : `Streaming in ${MARKET_NAME[prefs.market] ?? prefs.market}`}>
        {prefs.market === GLOBAL ? (
          <p className="text-[13.5px] text-[var(--dust)]">Streaming services differ by country. Pick your country in the header to filter by service.</p>
        ) : streaming ? (
          providerNames.length ? (
            <div className="flex flex-wrap gap-2">
              {providerNames.slice(0, 16).map((p) => (
                <button key={p} className="chip !h-8 !px-3" aria-pressed={on === p} onClick={() => set('on', on === p ? null : p)}>
                  {p} <span className="opacity-50 tabular text-[11px]">{streaming.providers[p].length.toLocaleString()}</span>
                </button>
              ))}
            </div>
          ) : <p className="text-[13.5px] text-[var(--dust)]">No streaming data for this country yet.</p>
        ) : <div className="skeleton h-16" />}
        <p className="mt-3 text-[12px] text-[var(--dim)]">Subscription, free and with-ads offers. Data by JustWatch via TMDB. Change country in the header.</p>
      </FilterGroup>
      <FilterGroup title="Language">
        <div className="flex flex-wrap gap-2">
          {languages.map(([code, n]) => (
            <button key={code} className="chip !h-8 !px-3" aria-pressed={lang === code} onClick={() => set('lang', lang === code ? null : code)}>
              {languageName(code)} <span className="opacity-50 tabular text-[11px]">{n.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </FilterGroup>
      {versions.length > 0 && (
        <FilterGroup title="Available in (India)">
          <div className="flex flex-wrap gap-2">
            {versions.map(([code, n]) => (
              <button key={code} className="chip !h-8 !px-3" aria-pressed={dub === code} onClick={() => set('dub', dub === code ? null : code)}>
                {languageName(code)} <span className="opacity-50 tabular text-[11px]">{n.toLocaleString()}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-[var(--dim)]">{Many} released in India in this language, as the original or dubbed (IMDb release titles). Services may not carry every version.</p>
        </FilterGroup>
      )}
      <FilterGroup title="Country">
        <div className="flex flex-wrap gap-1.5">
          {here && (
            <button className="chip !h-8 !px-3" aria-pressed={local} onClick={() => set('local', local ? null : '1')}
              title={here.languages.length ? `Made in ${here.name} or in its languages` : `Made in ${here.name}`}>
              All {here.adjective}
            </button>
          )}
          {countries.map(([code, n]) => (
            <button key={code} className="chip !h-8 !px-3" aria-pressed={country === code} onClick={() => set('country', country === code ? null : code)}>
              {countryName(code)} <span className="opacity-50 tabular text-[11px]">{n.toLocaleString()}</span>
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
            <p className="text-[var(--dust)] mt-2 tabular">{results.length.toLocaleString()} {results.length === 1 ? one : many}</p>
            <div className="mt-4 flex rounded-full border border-[var(--line)] p-0.5 w-max" role="group" aria-label="Show">
              {kinds.map(([k, label]) => (
                <button key={k} onClick={() => k !== kind && switchKind(k)} aria-pressed={k === kind}
                  className={`h-8 px-4 rounded-full text-[13.5px] font-semibold transition-colors ${k === kind ? 'bg-[var(--light)] text-[var(--velvet)]' : 'text-[var(--dust)] hover:text-[var(--light)]'}`}>
                  {label}
                </button>
              ))}
            </div>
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
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.id === 'local' && here ? `Popular in ${here.name}` : s.label}</option>)}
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
            <button onClick={() => setParams(q ? { q, ...(typeParam && { type: typeParam }) } : {})} className="text-[13px] font-semibold text-[var(--dust)] hover:text-[var(--light)] ml-1">Clear all</button>
          </div>
        )}

        {peopleHits.length > 0 && (
          <section className="mb-10" aria-label="People">
            <h2 className="section-title mb-4">People</h2>
            <ul className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
              {peopleHits.map((p) => (
                <li key={p.id} className="shrink-0">
                  <Link to={`/person/${p.id}`} className="group flex items-center gap-3 pl-1.5 pr-5 py-1.5 rounded-full border border-[var(--line)] bg-[var(--screen)] transition-all duration-300 hover:border-[var(--tungsten)] hover:-translate-y-0.5">
                    <Avatar name={p.name} path={p.photo} size="w92" className="w-11 h-11 text-[14px]" />
                    <span>
                      <span className="block font-semibold text-[14.5px] whitespace-nowrap group-hover:text-[var(--tungsten)] transition-colors">{p.name}</span>
                      <span className="block text-[12.5px] text-[var(--dust)] whitespace-nowrap tabular">{p.films} films</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid lg:grid-cols-[260px_1fr] gap-10">
          <aside className="hidden lg:block sticky top-[calc(var(--header-h)+16px)] self-start max-h-[calc(100vh-var(--header-h)-32px)] overflow-y-auto pr-2 [scrollbar-width:thin]" aria-label="Filters">
            {filters}
          </aside>

          <section aria-label="Results" key={`${params.toString()}`} className="swap-enter min-w-0">
            {waitingForProvider ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8">
                {Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton aspect-[2/3]" />)}
              </div>
            ) : results.length === 0 ? (
              <div className="py-20 text-center">
                <p className="font-display font-extrabold text-3xl">No {many} match these filters</p>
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
