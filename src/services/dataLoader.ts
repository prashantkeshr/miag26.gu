import type {
  DataManifest,
  Content,
  ContentSummary,
  SearchIndexEntry,
  Provider,
  Market,
  PersonRecord,
  PersonBio,
  PersonHit,
  CollectionRecord,
  Series,
  Season,
  PersonSeriesRecord,
} from '@/types'

const BASE = '/data'
const cache = new Map<string, Promise<unknown>>()

/** Fetch JSON once per path; concurrent callers share the same request. Failed requests aren't cached. */
function fetchJSON<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    const req = fetch(path).then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`)
      return res.json() as Promise<T>
    })
    req.catch(() => cache.delete(path))
    cache.set(path, req)
  }
  return cache.get(path) as Promise<T>
}

export async function loadManifest(): Promise<DataManifest> {
  return fetchJSON<DataManifest>(`${BASE}/manifest.json`)
}

interface CompactIndex {
  v: number
  posterPrefix: string
  genres: string[]
  /** [idNumber, title, year, posterPath, genreBitmask, rating, votes, language, countries "US GB", India versions "hi ta"] */
  rows: [number, string, number, string, number, number, number, string?, string?, string?][]
}

const normalizeTitle = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()

/** Load one part of the search index ('core' = 8,000 most-voted films, 'rest' = the other 42,000). */
export async function loadSearchPart(part: 'core' | 'rest'): Promise<SearchIndexEntry[]> {
  const data = await fetchJSON<CompactIndex>(`${BASE}/search/${part}.json`)
  cache.delete(`${BASE}/search/${part}.json`)
  return data.rows.map(([num, title, year, poster, gmask, rating, votes, language, countries, versions]) => ({
    id: `MOV-${String(num).padStart(8, '0')}`,
    type: 'content',
    contentType: 'movie',
    title,
    normalizedTitle: normalizeTitle(title),
    year: year || undefined,
    posterPath: poster ? (poster.startsWith('http') ? poster : data.posterPrefix + poster) : undefined,
    genres: data.genres.filter((_, i) => gmask & (1 << i)),
    rating: rating || undefined,
    popularity: votes,
    language: language || undefined,
    countries: countries ? countries.split(' ') : undefined,
    versions: versions ? versions.split(' ') : undefined,
  }))
}

interface CompactSeriesIndex {
  posterPrefix: string
  genres: string[]
  /** [tmdbId, title, startYear, poster, genreMask, rating, votes, language, countries, endYear, seasons, mini, originalTitle, India versions] */
  rows: [number, string, number, string, number, number, number, string, string, number, number, number, string, string?][]
}

/** The ~10,000 most-voted TV series, as search entries with ids like TV-1399. */
export async function loadSeriesIndex(): Promise<SearchIndexEntry[]> {
  const data = await fetchJSON<CompactSeriesIndex>(`${BASE}/search/tv.json`)
  cache.delete(`${BASE}/search/tv.json`)
  return data.rows.map(([tid, title, year, poster, gmask, rating, votes, language, countries, endYear, seasons, mini, aka, versions]) => ({
    id: `TV-${tid}`,
    type: 'content',
    contentType: 'tv_series',
    title,
    normalizedTitle: normalizeTitle(title),
    year: year || undefined,
    endYear: endYear || undefined,
    seasons: seasons || undefined,
    mini: mini === 1,
    posterPath: poster ? data.posterPrefix + poster : undefined,
    genres: data.genres.filter((_, i) => gmask & (1 << i)),
    rating: rating || undefined,
    popularity: votes,
    language: language || undefined,
    countries: countries ? countries.split(' ') : undefined,
    aka: aka || undefined,
    versions: versions ? versions.split(' ') : undefined,
  }))
}

const seriesNum = (id: string) => id.replace(/^TV-/, '')

export async function loadSeries(id: string): Promise<Series> {
  const num = seriesNum(id)
  const shard = await fetchJSON<Record<string, Series>>(`${BASE}/tv/${num.slice(-3).padStart(3, '0')}.json`)
  const item = shard[`TV-${num}`]
  if (!item) throw new Error(`Series ${id} not found`)
  return item
}

export async function loadSeasons(id: string): Promise<Season[]> {
  const data = await fetchJSON<{ seasons: Season[] }>(`${BASE}/tv-seasons/${seriesNum(id)}.json`)
  return data.seasons
}

/** Series credits for a person, or null when they have none */
export async function loadPersonSeries(id: string): Promise<PersonSeriesRecord | null> {
  try {
    const people = await fetchJSON<Record<string, PersonSeriesRecord>>(`${BASE}/people-tv/${personShard(id)}.json`)
    return people[id] ?? null
  } catch {
    return null
  }
}

/** Original titles that differ from the English one, [film id, title]. Loaded on first use of search. */
export async function loadAka(): Promise<[string, string][]> {
  const data = await fetchJSON<{ rows: [number, string][] }>(`${BASE}/search/aka.json`)
  return data.rows.map(([num, title]) => [`MOV-${String(num).padStart(8, '0')}`, title])
}

/** Most-credited 20,000 people, for name search. Loaded on first use of the search box. */
export async function loadPeopleIndex(): Promise<PersonHit[]> {
  const data = await fetchJSON<{ rows: [string, string, string, number, string][] }>(`${BASE}/search/people.json`)
  return data.rows.map(([id, name, photo, films, knownFor]) => ({ id, name, photo: photo || undefined, films, knownFor }))
}

/** A cheaper ad-supported plan is the same service: "Netflix Standard with Ads" → "Netflix". A free
 *  service ("Amazon Prime Video Free with Ads") is a different one and keeps its name. */
const serviceName = (p: string) => (/ Free with Ads$/i.test(p) ? p : p.replace(/( Standard)? with Ads$/i, ''))

/** Provider → film (or series) ids streaming (subscription, free or with ads) in one country, biggest first. */
export async function loadStreaming(market: string, kind: 'movie' | 'tv' | 'all' = 'movie'): Promise<Record<string, string[]>> {
  if (kind === 'all') {
    const [films, series] = await Promise.all([loadStreaming(market, 'movie'), loadStreaming(market, 'tv')])
    const merged: Record<string, string[]> = { ...films }
    for (const [p, ids] of Object.entries(series)) merged[p] = [...(merged[p] ?? []), ...ids]
    return Object.fromEntries(Object.entries(merged).sort((a, b) => b[1].length - a[1].length))
  }
  const tv = kind === 'tv'
  try {
    const data = await fetchJSON<{ providers: Record<string, number[]> }>(`${BASE}/search/${tv ? 'tv-' : ''}streaming-${market}.json`)
    const merged = new Map<string, Set<number>>()
    for (const [p, ids] of Object.entries(data.providers)) {
      const name = serviceName(p)
      const set = merged.get(name) ?? merged.set(name, new Set()).get(name)!
      ids.forEach((n) => set.add(n))
    }
    return Object.fromEntries([...merged].sort((a, b) => b[1].size - a[1].size)
      .map(([p, ids]) => [p, [...ids].map((n) => (tv ? `TV-${n}` : `MOV-${String(n).padStart(8, '0')}`))]))
  } catch {
    return {}
  }
}

export async function loadContent(id: string): Promise<Content> {
  const num = id.includes('-') ? id.split('-')[1] : id
  const shardKey = num.slice(0, 6)
  const shard = await fetchJSON<Content[]>(`${BASE}/content/${shardKey}.json`)
  const item = shard.find((c) => c.id === id)
  if (!item) throw new Error(`Content ${id} not found in shard ${shardKey}`)
  return item
}

export async function loadProviders(): Promise<Provider[]> {
  return fetchJSON<Provider[]>(`${BASE}/v1/providers/index.json`)
}

export async function loadMarkets(): Promise<Market[]> {
  return fetchJSON<Market[]>(`${BASE}/v1/markets/index.json`)
}

/** People are sharded by the last three digits of their id (nm0000138 → 138, t6193 → 193). */
function personShard(id: string) {
  return id.replace(/\D/g, '').slice(-3).padStart(3, '0')
}

export async function loadPerson(id: string): Promise<PersonRecord> {
  const people = await fetchJSON<Record<string, PersonRecord>>(`${BASE}/people/${personShard(id)}.json`)
  const person = people[id]
  if (!person) throw new Error(`Person ${id} not found`)
  return person
}

/** Biography and dates, when TMDB has them; null otherwise. */
export async function loadPersonBio(id: string): Promise<PersonBio | null> {
  try {
    const bios = await fetchJSON<Record<string, PersonBio>>(`${BASE}/people-bio/${personShard(id)}.json`)
    return bios[id] ?? null
  } catch {
    return null
  }
}

export async function loadCollections(): Promise<CollectionRecord[]> {
  try {
    return await fetchJSON<CollectionRecord[]>(`${BASE}/collections/index.json`)
  } catch {
    return []
  }
}

export function searchIndexToSummary(entry: SearchIndexEntry): ContentSummary {
  return {
    id: entry.id,
    type: entry.contentType ?? 'movie',
    title: entry.title,
    year: entry.year ?? 0,
    genres: entry.genres ?? [],
    languages: [],
    countries: [],
    posterPath: entry.posterPath,
    overview: '',
    rating: entry.rating,
    popularity: entry.popularity,
  }
}

export function clearCache() {
  cache.clear()
}
