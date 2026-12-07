import type { Content, SearchIndexEntry } from '@/types'
import { getAllContent, getAllSeries, getAllTitles, search, subscribeIndex } from '@/services/searchEngine'
import { getMarket, isLocal, localScore } from '@/services/regional'

export type SortKey = 'local' | 'popular' | 'top' | 'rating' | 'newest' | 'oldest' | 'title'

/** 'local' is labelled with the reader's country by the page ("Popular in India") */
export const SORTS: { id: SortKey; label: string }[] = [
  { id: 'local', label: 'Popular here' },
  { id: 'popular', label: 'Most voted' },
  { id: 'top', label: 'Top ranked' },
  { id: 'rating', label: 'Highest rating' },
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'title', label: 'A to Z' },
]

export interface Decade { id: string; label: string; from: number; to: number }

export const DECADES: Decade[] = [
  { id: '2020s', label: '2020s', from: 2020, to: 2029 },
  { id: '2010s', label: '2010s', from: 2010, to: 2019 },
  { id: '2000s', label: '2000s', from: 2000, to: 2009 },
  { id: '1990s', label: '1990s', from: 1990, to: 1999 },
  { id: '1980s', label: '1980s', from: 1980, to: 1989 },
  { id: '1970s', label: '1970s', from: 1970, to: 1979 },
  { id: '1960s', label: '1960s', from: 1960, to: 1969 },
  { id: 'golden', label: 'Before 1960', from: 0, to: 1959 },
]

export interface Mood {
  id: string
  label: string
  blurb: string
  match: (g: Set<string>) => boolean
}

const has = (g: Set<string>, ...names: string[]) => names.some((n) => g.has(n))

export const MOODS: Mood[] = [
  { id: 'edge', label: 'Edge of your seat', blurb: 'Thrillers with a crime or mystery at the centre',
    match: (g) => g.has('Thriller') && has(g, 'Crime', 'Mystery') },
  { id: 'mind', label: 'Mind-bending', blurb: 'Science fiction that plays with reality',
    match: (g) => g.has('Sci-Fi') && has(g, 'Mystery', 'Thriller', 'Drama') },
  { id: 'feelgood', label: 'Feel-good', blurb: 'Comedies with heart, romance or music',
    match: (g) => g.has('Comedy') && has(g, 'Romance', 'Family', 'Music', 'Musical') && !g.has('Horror') },
  { id: 'epic', label: 'Epic journeys', blurb: 'Adventures across fantasy worlds and history',
    match: (g) => g.has('Adventure') && has(g, 'Fantasy', 'History', 'War') },
  { id: 'true', label: 'True stories', blurb: 'Biographies, history and documentary',
    match: (g) => has(g, 'Biography', 'Documentary') },
  { id: 'dark', label: 'After dark', blurb: 'Horror, from slow dread to full scares',
    match: (g) => g.has('Horror') },
  { id: 'love', label: 'Love stories', blurb: 'Romantic dramas worth the tissues',
    match: (g) => g.has('Romance') && g.has('Drama') },
  { id: 'animated', label: 'Animated worlds', blurb: 'Animation for every age',
    match: (g) => g.has('Animation') },
]

export const GENRE_ORDER = [
  'Action', 'Adventure', 'Animation', 'Biography', 'Comedy', 'Crime', 'Documentary', 'Drama',
  'Family', 'Fantasy', 'Film-Noir', 'History', 'Horror', 'Music', 'Musical', 'Mystery',
  'Romance', 'Sci-Fi', 'Sport', 'Thriller', 'War', 'Western',
]

export const GENRE_LABEL: Record<string, string> = { 'Sci-Fi': 'Science fiction', 'Film-Noir': 'Film noir' }
export const genreLabel = (g: string) => GENRE_LABEL[g] ?? g

const votes = (e: SearchIndexEntry) => e.popularity ?? 0
const rating = (e: SearchIndexEntry) => e.rating ?? 0

/** 'movie' = films, 'tv' = series, 'all' = both */
export type Kind = 'movie' | 'tv' | 'all'
export const isSeries = (e: SearchIndexEntry) => e.contentType === 'tv_series'
export const poolOf = (kind: Kind = 'movie') => (kind === 'tv' ? getAllSeries() : kind === 'all' ? getAllTitles() : getAllContent())

/** Where a title's page lives: /movie/MOV-… or /tv/1399 */
export const titleHref = (e: { id: string }) => (e.id.startsWith('TV-') ? `/tv/${e.id.slice(3)}` : `/movie/${e.id}`)

/** "2008–2013", "2016–" (still running), "2019" (one season of a limited series) */
export function yearSpan(e: { year?: number; endYear?: number; mini?: boolean }) {
  if (!e.year) return ''
  if (e.endYear && e.endYear !== e.year) return `${e.year}–${e.endYear}`
  if (!e.endYear && !e.mini) return `${e.year}–`
  return String(e.year)
}

const means: Partial<Record<'movie' | 'tv', number>> = {}
function mean(e: SearchIndexEntry) {
  const k = isSeries(e) ? 'tv' : 'movie'
  if (means[k]) return means[k]!
  const all = poolOf(k)
  return (means[k] = all.reduce((s, x) => s + rating(x), 0) / Math.max(1, all.length))
}

/** IMDb-style Bayesian weighted rating: pulls low-vote titles toward the catalogue mean. */
export function weighted(e: SearchIndexEntry, m = 25000) {
  const v = votes(e)
  return (v / (v + m)) * rating(e) + (m / (v + m)) * mean(e)
}

const memo = new Map<string, SearchIndexEntry[]>()
// Derived lists depend on the whole index, which grows once the second part arrives
subscribeIndex(() => { memo.clear(); delete means.movie; delete means.tv })
function cached(key: string, build: () => SearchIndexEntry[]) {
  if (!memo.has(key)) memo.set(key, build())
  return memo.get(key)!
}

export interface BrowseFilter {
  /** Films (default), series, or both (default when searching) */
  kind?: Kind
  q?: string
  language?: string
  /** production country code, e.g. 'KR' */
  country?: string
  /** Only titles from the reader's country or in its languages (Hindi, Tamil… for India) */
  local?: boolean
  /** Only titles available in this language in India: original language or a released dub ('hi') */
  dub?: string
  /** Only these film ids (e.g. streaming on a provider); give `onlyKey` so results cache correctly */
  only?: Set<string>
  onlyKey?: string
  genres?: string[]
  decade?: string
  mood?: string
  minRating?: number
  sort?: SortKey
}

export function browse(f: BrowseFilter): SearchIndexEntry[] {
  const key = JSON.stringify({ ...f, only: undefined, market: getMarket() })
  return cached(key, () => {
    const kind = f.kind ?? (f.q?.trim() ? 'all' : 'movie')
    let pool = f.q?.trim() ? search(f.q).map((r) => r.item) : poolOf(kind)
    const decade = DECADES.find((d) => d.id === f.decade)
    const mood = MOODS.find((m) => m.id === f.mood)
    pool = pool.filter((e) => {
      if (e.type !== 'content') return false
      if (kind !== 'all' && isSeries(e) !== (kind === 'tv')) return false
      const g = new Set(e.genres ?? [])
      if (f.genres?.length && !f.genres.every((x) => g.has(x))) return false
      if (decade && !(e.year && e.year >= decade.from && e.year <= decade.to)) return false
      if (mood && !mood.match(g)) return false
      if (f.minRating && rating(e) < f.minRating) return false
      if (f.language && e.language !== f.language) return false
      if (f.country && !e.countries?.includes(f.country)) return false
      if (f.local && !isLocal(e)) return false
      if (f.dub && e.language !== f.dub && !e.versions?.includes(f.dub)) return false
      if (f.only && !f.only.has(e.id)) return false
      return true
    })
    const sort = f.sort ?? (f.q ? undefined : 'popular')
    if (!sort) return pool
    const m = (f.genres?.length || decade || mood ? 8000 : 25000) / (kind === 'tv' ? 4 : 1)
    const sorters: Record<SortKey, (a: SearchIndexEntry, b: SearchIndexEntry) => number> = {
      local: (a, b) => localScore(b) - localScore(a),
      popular: (a, b) => votes(b) - votes(a),
      top: (a, b) => weighted(b, m) - weighted(a, m),
      rating: (a, b) => rating(b) - rating(a) || votes(b) - votes(a),
      newest: (a, b) => (b.year ?? 0) - (a.year ?? 0) || votes(b) - votes(a),
      oldest: (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || votes(b) - votes(a),
      title: (a, b) => a.title.localeCompare(b.title),
    }
    return [...pool].sort(sorters[sort])
  })
}

export const topRanked = (limit = 250) => browse({ sort: 'top' }).slice(0, limit)
export const mostVoted = (limit = 20) => browse({ sort: 'popular' }).slice(0, limit)
export const topSeries = (limit = 250) => browse({ kind: 'tv', sort: 'top' }).slice(0, limit)

export function newReleases(limit = 20) {
  return cached(`new:${limit}`, () => {
    const latest = Math.max(...getAllContent().map((e) => e.year ?? 0))
    return getAllContent()
      .filter((e) => (e.year ?? 0) >= latest - 1 && votes(e) > 2000 && rating(e) >= 6.5)
      .sort((a, b) => votes(b) - votes(a))
      .slice(0, limit)
  })
}

export function hiddenGems(limit = 20) {
  return cached(`gems:${limit}`, () =>
    getAllContent()
      .filter((e) => rating(e) >= 7.6 && votes(e) >= 10000 && votes(e) <= 40000 && e.posterPath)
      .sort((a, b) => rating(b) - rating(a) || votes(b) - votes(a))
      .slice(0, limit))
}

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', ml: 'Malayalam', kn: 'Kannada', bn: 'Bengali', mr: 'Marathi',
  ja: 'Japanese', ko: 'Korean', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', ru: 'Russian',
  zh: 'Chinese', sv: 'Swedish', da: 'Danish', fa: 'Persian', tr: 'Turkish', nl: 'Dutch', pl: 'Polish', ar: 'Arabic',
  no: 'Norwegian', fi: 'Finnish', cs: 'Czech', hu: 'Hungarian', th: 'Thai', id: 'Indonesian', ur: 'Urdu', pa: 'Punjabi',
  gu: 'Gujarati', el: 'Greek', he: 'Hebrew', ro: 'Romanian', tl: 'Tagalog', uk: 'Ukrainian', vi: 'Vietnamese',
}
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })
export const languageName = (code: string) => {
  if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code]
  try { return languageNames.of(code) ?? code.toUpperCase() } catch { return code.toUpperCase() }
}

/** $839 million, $1.02 billion, $850,000 */
export function formatMoney(usd?: number | null) {
  if (!usd) return ''
  if (usd >= 1e9) return `$${Number((usd / 1e9).toFixed(2))} billion`
  if (usd >= 1e6) return `$${Number((usd / 1e6).toFixed(usd >= 1e8 ? 0 : 1))} million`
  return `$${Math.round(usd).toLocaleString('en-US')}`
}

/** $839M, $1.02B */
export const formatMoneyShort = (usd?: number | null) =>
  formatMoney(usd).replace(' million', 'M').replace(' billion', 'B')

/** Titles per language in India, counting the original language and released dubs */
export function versionCounts(kind: Kind = 'movie'): [string, number][] {
  const counts: Record<string, number> = {}
  for (const e of poolOf(kind)) {
    for (const l of new Set([...(e.versions ?? []), ...(e.versions?.length && e.language ? [e.language] : [])])) counts[l] = (counts[l] ?? 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])
}

/** Primary-language counts, most common first */
export function languageCounts(kind: Kind = 'movie'): [string, number][] {
  const counts: Record<string, number> = {}
  for (const e of poolOf(kind)) if (e.language) counts[e.language] = (counts[e.language] ?? 0) + 1
  return Object.entries(counts).sort((a, b) => b[1] - a[1])
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
const COUNTRY_SHORT: Record<string, string> = { US: 'USA', GB: 'UK' }
/** 'KR' → 'South Korea', 'US' → 'USA' */
export function countryName(code: string) {
  if (COUNTRY_SHORT[code]) return COUNTRY_SHORT[code]
  try { return regionNames.of(code) ?? code } catch { return code }
}

/** Production-country counts (a co-production counts for each country), most common first */
export function countryCounts(kind: Kind = 'movie'): [string, number][] {
  const counts: Record<string, number> = {}
  for (const e of poolOf(kind)) for (const c of e.countries ?? []) counts[c] = (counts[c] ?? 0) + 1
  return Object.entries(counts).sort((a, b) => b[1] - a[1])
}

export function genreCounts(kind: Kind = 'movie'): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const e of poolOf(kind)) for (const g of e.genres ?? []) counts[g] = (counts[g] ?? 0) + 1
  return counts
}

export function postersFor(f: BrowseFilter, n = 3) {
  return browse({ ...f, sort: 'popular' }).filter((e) => e.posterPath).slice(0, n)
}

export function related(content: Pick<Content, 'id' | 'genres' | 'year'>, limit = 16, kind: Kind = 'movie'): SearchIndexEntry[] {
  const mine = new Set(content.genres)
  const scored: { e: SearchIndexEntry; s: number }[] = []
  for (const e of poolOf(kind)) {
    if (e.id === content.id || !e.posterPath) continue
    const shared = (e.genres ?? []).filter((g) => mine.has(g)).length
    if (!shared) continue
    const exact = shared === mine.size && (e.genres?.length ?? 0) === mine.size ? 1.5 : 0
    const era = content.year && e.year ? Math.max(0, 1 - Math.abs(content.year - e.year) / 30) : 0
    scored.push({ e, s: shared * 2 + exact + era + rating(e) * 0.4 + Math.log10(votes(e) + 1) * 0.6 })
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.e)
}

export function byIds(ids: string[]) {
  const map = new Map(getAllTitles().map((e) => [e.id, e]))
  return ids.map((id) => map.get(id)).filter((e): e is SearchIndexEntry => !!e)
}

export function formatVotes(n?: number) {
  if (!n) return ''
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

export function formatRuntime(min?: number) {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}

/** TMDB image URL from a path like /abc.jpg (cast photos); full URLs pass through. */
export function tmdbImg(path?: string | null, size: 'w92' | 'w185' | 'w300' | 'w342' | 'h632' = 'w185') {
  if (!path) return undefined
  return path.startsWith('http') ? path : `https://image.tmdb.org/t/p/${size}${path}`
}

export type PosterSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500'

/** TMDB posters in the index are w500; ask for the size actually displayed. */
export function posterAt(url: string | undefined, size: PosterSize) {
  return url?.replace('/t/p/w500/', `/t/p/${size}/`)
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
