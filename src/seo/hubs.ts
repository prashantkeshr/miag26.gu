// Hub pages ("Best Telugu movies", "Best movies on Netflix India"…): which exist, their copy, and their ranked lists.
// The app and the prerender call the same functions with the same data, so both show the same 100 titles.
import type { SearchIndexEntry } from '../types/index.ts'
import { countryName, GENRE_ORDER, genreLabel, languageName } from './text.ts'
import { meanRating, weightedScore } from './rank.ts'
import {
  decadeHubPath, dubbedHubPath, genreHubPath, languageHubPath, languageYearHubPath, streamingHubPath, yearHubPath, type HubKind,
} from './paths.ts'

export { MARKET_SLUG } from './paths.ts'

export interface HubFilter {
  kind: HubKind
  language?: string
  dub?: string
  genre?: string
  year?: number
  decade?: number
  provider?: string
  market?: string
}

export interface Hub { path: string; h1: string; intro: string; filter: HubFilter; related: string[] }

/** market → kind → provider → title ids ('MOV-…' / 'TV-…') */
export type StreamingIds = Record<string, { movie: Record<string, string[]>; tv: Record<string, string[]> }>

export const MIN_TITLES = 20
export const HUB_SIZE = 100

export const HUB_LANGUAGES = ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa', 'gu', 'ko', 'ja', 'zh', 'fr', 'es', 'de', 'it']
export const DUB_LANGUAGES = ['hi', 'ta', 'te', 'ml', 'kn']
const INDIAN = ['hi', 'ta', 'te', 'ml', 'kn']
const GENRE_X_LANGUAGE = ['Action', 'Comedy', 'Drama', 'Thriller', 'Romance', 'Crime', 'Horror', 'Family']
/** Language-by-year lists go back this far (older years rarely reach 20 titles in one language) */
const LANGUAGE_YEARS_FROM = 1990
/** Language-by-service lists are built for this market only */
const LANGUAGE_SERVICE_MARKET = 'IN'

function matches(e: SearchIndexEntry, f: HubFilter, ids?: Set<string>): boolean {
  if (f.language && e.language !== f.language) return false
  if (f.dub && (e.language === f.dub || !e.versions?.includes(f.dub))) return false
  if (f.genre && !e.genres?.includes(f.genre)) return false
  if (f.year && e.year !== f.year) return false
  if (f.decade && !((e.year ?? 0) >= f.decade && (e.year ?? 0) <= f.decade + 9)) return false
  if (f.provider && !ids?.has(e.id)) return false
  return true
}

/** Title ids for a streaming hub; undefined for other hubs */
export function hubIds(hub: Hub, streaming: StreamingIds): Set<string> | undefined {
  const { provider, market, kind } = hub.filter
  if (!provider || !market) return undefined
  return new Set(streaming[market]?.[kind]?.[provider] ?? [])
}

/** Top 100 by IMDb rating weighted by votes; ties by votes, then id */
export function hubEntries(hub: Hub, pool: SearchIndexEntry[], ids?: Set<string>): SearchIndexEntry[] {
  const mean = meanRating(pool)
  const score = (e: SearchIndexEntry) => weightedScore(e.rating ?? 0, e.popularity ?? 0, mean)
  return pool.filter((e) => matches(e, hub.filter, ids))
    .map((e) => ({ e, s: score(e) }))
    .sort((a, b) => b.s - a.s || (b.e.popularity ?? 0) - (a.e.popularity ?? 0) || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0))
    .slice(0, HUB_SIZE).map((x) => x.e)
}

interface Draft { path: string; h1: string; subject: string; filter: HubFilter; siblings: () => string[] }

/** Titles per hub path in one pass over each pool (same rules as `matches`, keyed by the hub's path) */
function countTitles(films: SearchIndexEntry[], series: SearchIndexEntry[], streaming: StreamingIds): Map<string, number> {
  const counts = new Map<string, number>()
  const bump = (path: string) => counts.set(path, (counts.get(path) ?? 0) + 1)
  for (const kind of ['movie', 'tv'] as const) {
    const pool = kind === 'tv' ? series : films
    for (const e of pool) {
      if (e.language) bump(languageHubPath(e.language, kind))
      for (const g of new Set(e.genres ?? [])) bump(genreHubPath(g, kind))
      if (kind !== 'movie') continue
      for (const v of new Set(e.versions ?? [])) if (v !== e.language) bump(dubbedHubPath(v))
      if (e.language && INDIAN.includes(e.language)) {
        for (const g of new Set(e.genres ?? [])) if (GENRE_X_LANGUAGE.includes(g)) bump(genreHubPath(g, 'movie', e.language))
      }
      if (e.year) { bump(yearHubPath(e.year)); bump(decadeHubPath(Math.floor(e.year / 10) * 10)) }
      if (e.year && e.language && INDIAN.includes(e.language)) bump(languageYearHubPath(e.language, e.year))
    }
    const ids = new Set(pool.map((e) => e.id))
    for (const [market, byKind] of Object.entries(streaming)) {
      for (const [p, list] of Object.entries(byKind[kind] ?? {})) {
        counts.set(streamingHubPath(p, market, kind), new Set(list.filter((id) => ids.has(id))).size)
        if (kind !== 'movie' || market !== LANGUAGE_SERVICE_MARKET) continue
        const langOf = new Map(pool.map((e) => [e.id, e.language]))
        for (const id of new Set(list)) {
          const l = langOf.get(id)
          if (l && INDIAN.includes(l)) bump(streamingHubPath(p, market, kind, l))
        }
      }
    }
  }
  return counts
}

export function buildHubs(input: { films: SearchIndexEntry[]; series: SearchIndexEntry[]; streaming: StreamingIds; currentYear: number }): Hub[] {
  const { films, series, streaming, currentYear } = input
  const drafts: Draft[] = []
  const add = (d: Draft) => drafts.push(d)

  for (const kind of ['movie', 'tv'] as const) {
    const noun = kind === 'tv' ? 'TV series' : 'movies'
    const things = kind === 'tv' ? 'TV series' : 'films'
    for (const l of HUB_LANGUAGES) {
      add({ path: languageHubPath(l, kind), h1: `Best ${languageName(l)} ${noun}`, subject: `${languageName(l)} ${things}`,
        filter: { kind, language: l },
        siblings: () => [...(kind === 'movie' ? [dubbedHubPath(l)] : []),
          ...(kind === 'movie' && INDIAN.includes(l) ? Array.from({ length: 3 }, (_, i) => languageYearHubPath(l, currentYear - i)) : []),
          ...GENRE_X_LANGUAGE.map((g) => genreHubPath(g, kind, l)),
          ...INDIAN.filter((x) => x !== l).map((x) => languageHubPath(x, kind))] })
    }
    for (const g of GENRE_ORDER) {
      const label = genreLabel(g).toLowerCase()
      add({ path: genreHubPath(g, kind), h1: `Best ${label} ${noun}`, subject: `${label} ${things}`, filter: { kind, genre: g },
        siblings: () => [...(kind === 'movie' ? INDIAN.map((l) => genreHubPath(g, kind, l)) : []),
          ...GENRE_ORDER.filter((x) => x !== g).map((x) => genreHubPath(x, kind))] })
    }
    for (const [market, byKind] of Object.entries(streaming)) {
      const providers = Object.keys(byKind[kind] ?? {})
      for (const p of providers) {
        add({ path: streamingHubPath(p, market, kind), h1: `Best ${noun} on ${p} ${countryName(market)}`,
          subject: `${things} streaming on ${p} in ${countryName(market)}`, filter: { kind, provider: p, market },
          siblings: () => providers.filter((x) => x !== p).map((x) => streamingHubPath(x, market, kind)) })
      }
    }
  }
  for (const l of DUB_LANGUAGES) {
    add({ path: dubbedHubPath(l), h1: `Best ${languageName(l)} dubbed movies`, subject: `${languageName(l)} dubbed films`,
      filter: { kind: 'movie', dub: l },
      siblings: () => [languageHubPath(l), ...DUB_LANGUAGES.filter((x) => x !== l).map(dubbedHubPath)] })
  }
  for (const g of GENRE_X_LANGUAGE) {
    for (const l of INDIAN) {
      const label = genreLabel(g).toLowerCase()
      add({ path: genreHubPath(g, 'movie', l), h1: `Best ${languageName(l)} ${label} movies`, subject: `${languageName(l)} ${label} films`,
        filter: { kind: 'movie', genre: g, language: l },
        siblings: () => [languageHubPath(l), genreHubPath(g), ...GENRE_X_LANGUAGE.filter((x) => x !== g).map((x) => genreHubPath(x, 'movie', l))] })
    }
  }
  for (const l of INDIAN) {
    for (let y = currentYear; y >= LANGUAGE_YEARS_FROM; y--) {
      add({ path: languageYearHubPath(l, y), h1: `Best ${languageName(l)} movies of ${y}`, subject: `${languageName(l)} films of ${y}`,
        filter: { kind: 'movie', language: l, year: y },
        siblings: () => [languageYearHubPath(l, y - 1), languageYearHubPath(l, y + 1), languageHubPath(l), yearHubPath(y),
          ...INDIAN.filter((x) => x !== l).map((x) => languageYearHubPath(x, y))] })
    }
    const providers = Object.keys(streaming[LANGUAGE_SERVICE_MARKET]?.movie ?? {})
    for (const p of providers) {
      add({ path: streamingHubPath(p, LANGUAGE_SERVICE_MARKET, 'movie', l),
        h1: `Best ${languageName(l)} movies on ${p} ${countryName(LANGUAGE_SERVICE_MARKET)}`,
        subject: `${languageName(l)} films streaming on ${p} in ${countryName(LANGUAGE_SERVICE_MARKET)}`,
        filter: { kind: 'movie', provider: p, market: LANGUAGE_SERVICE_MARKET, language: l },
        siblings: () => [streamingHubPath(p, LANGUAGE_SERVICE_MARKET), languageHubPath(l),
          ...providers.filter((x) => x !== p).map((x) => streamingHubPath(x, LANGUAGE_SERVICE_MARKET, 'movie', l)),
          ...INDIAN.filter((x) => x !== l).map((x) => streamingHubPath(p, LANGUAGE_SERVICE_MARKET, 'movie', x))] })
    }
  }
  for (let y = currentYear; y >= 1950; y--) {
    add({ path: yearHubPath(y), h1: `Best movies of ${y}`, subject: `films of ${y}`, filter: { kind: 'movie', year: y },
      siblings: () => [yearHubPath(y - 1), yearHubPath(y + 1), decadeHubPath(Math.floor(y / 10) * 10)] })
  }
  for (let d = Math.floor(currentYear / 10) * 10; d >= 1930; d -= 10) {
    add({ path: decadeHubPath(d), h1: `Best movies of the ${d}s`, subject: `films of the ${d}s`, filter: { kind: 'movie', decade: d },
      siblings: () => [decadeHubPath(d - 10), decadeHubPath(d + 10), ...Array.from({ length: 10 }, (_, i) => yearHubPath(d + i))] })
  }

  // Keep hubs with enough titles, then write intros and link siblings that survived
  const counts = countTitles(films, series, streaming)
  const kept: { d: Draft; total: number }[] = []
  const seen = new Set<string>()
  for (const d of drafts) {
    if (seen.has(d.path)) continue
    seen.add(d.path)
    const total = counts.get(d.path) ?? 0
    if (total >= MIN_TITLES) kept.push({ d, total })
  }
  const exists = new Set(kept.map((k) => k.d.path))
  return kept.map(({ d, total }) => {
    const n = Math.min(total, HUB_SIZE)
    return {
      path: d.path, h1: d.h1, filter: d.filter,
      intro: `The ${n} highest-rated ${d.subject} on MOVI.GURU, ranked by IMDb rating weighted by the number of votes, out of ${total.toLocaleString('en-US')}.`,
      related: [...new Set(d.siblings())].filter((p) => p !== d.path && exists.has(p)).slice(0, 8),
    }
  })
}

/** Discover link with the same filter, so readers can go past the top 100 */
export function browseHref(hub: Hub): string {
  const f = hub.filter
  const q = new URLSearchParams()
  if (f.language) q.set('lang', f.language)
  if (f.dub) q.set('dub', f.dub)
  if (f.genre) q.set('genre', f.genre)
  const decade = f.decade ?? (f.year ? Math.floor(f.year / 10) * 10 : undefined)
  if (decade) q.set('decade', decade >= 1960 ? `${decade}s` : 'golden')
  if (f.provider) q.set('on', f.provider)
  q.set('sort', 'top')
  return `${f.kind === 'tv' ? '/tv' : '/discover'}?${q}`
}
