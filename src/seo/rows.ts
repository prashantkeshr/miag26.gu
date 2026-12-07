// Parsing of the compact search and streaming files, shared by the app's loader and the Node prerender.
import type { SearchIndexEntry } from '../types/index.ts'

export interface CompactIndex {
  posterPrefix: string
  genres: string[]
  /** [idNumber, title, year, posterPath, genreBitmask, rating, votes, language, countries "US GB", India versions "hi ta"] */
  rows: [number, string, number, string, number, number, number, string?, string?, string?][]
}

export interface CompactSeriesIndex {
  posterPrefix: string
  genres: string[]
  /** [tmdbId, title, startYear, poster, genreMask, rating, votes, language, countries, endYear, seasons, mini, originalTitle, India versions] */
  rows: [number, string, number, string, number, number, number, string, string, number, number, number, string, string?][]
}

export const normalizeTitle = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()

export const filmId = (n: number) => `MOV-${String(n).padStart(8, '0')}`

export function filmRows(data: CompactIndex): SearchIndexEntry[] {
  return data.rows.map(([num, title, year, poster, gmask, rating, votes, language, countries, versions]) => ({
    id: filmId(num),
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
  }) as SearchIndexEntry)
}

export function seriesRows(data: CompactSeriesIndex): SearchIndexEntry[] {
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
  }) as SearchIndexEntry)
}

/** A cheaper ad-supported plan is the same service: "Netflix Standard with Ads" → "Netflix". A free
 *  service ("Amazon Prime Video Free with Ads") is a different one and keeps its name. */
export const serviceName = (p: string) => (/ Free with Ads$/i.test(p) ? p : p.replace(/( Standard)? with Ads$/i, ''))

/** Provider → title ids from a streaming-{market}.json file, plans merged, biggest provider first */
export function streamingIds(providers: Record<string, number[]>, tv: boolean): Record<string, string[]> {
  const merged = new Map<string, Set<number>>()
  for (const [p, ids] of Object.entries(providers)) {
    const name = serviceName(p)
    const set = merged.get(name) ?? merged.set(name, new Set()).get(name)!
    ids.forEach((n) => set.add(n))
  }
  return Object.fromEntries([...merged].sort((a, b) => b[1].size - a[1].size)
    .map(([p, ids]) => [p, [...ids].map((n) => (tv ? `TV-${n}` : filmId(n)))]))
}
