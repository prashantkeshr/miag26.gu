import Fuse, { type IFuseOptions } from 'fuse.js'
import type { SearchIndexEntry, SearchResult } from '@/types'
import { fold, matchRank, nearMatcher, prefixMatch, vocabulary } from '@/services/wordMatch'
import { loadAka } from '@/services/dataLoader'
import { isLocal, onRegionChange } from '@/services/regional'

let fuse: Fuse<SearchIndexEntry> | null = null
/** Films and series together (search ranks both); `films` and `seriesList` are the split views */
let indexData: SearchIndexEntry[] = []
let films: SearchIndexEntry[] = []
let seriesList: SearchIndexEntry[] = []
/**
 * Searchable names: every film's title, plus its original title once aka.json has loaded. `film`
 * points into indexData; `words` are folded for whole-word prefix matching.
 */
let names: { film: number; full: string; words: string[] }[] = []
let vocab: string[] = []
/** film id → original title, kept so films added later (the rest of the index) get theirs too */
let akaTitles: Map<string, string> | null = null
let akaLoading: Promise<void> | null = null

function prepare() {
  films = indexData.filter((e) => e.contentType !== 'tv_series')
  seriesList = indexData.filter((e) => e.contentType === 'tv_series')
  names = []
  indexData.forEach((e, film) => {
    if (akaTitles?.has(e.id)) e.aka = akaTitles.get(e.id)
    for (const t of e.aka ? [e.title, e.aka] : [e.title]) {
      const full = fold(t)
      if (full) names.push({ film, full, words: full.split(' ') })
    }
  })
  vocab = vocabulary(names.map((n) => n.words))
  fuse = null
}

/** Make original titles searchable ("sen to chihiro" → Spirited Away). Loaded on first use of search. */
export function ensureAka(): Promise<void> {
  akaLoading ??= loadAka()
    .then((rows) => {
      akaTitles = new Map(rows)
      prepare()
      bump()
    })
    .catch(() => { akaLoading = null })
  return akaLoading
}

/** Fuse indexing 50K titles is slow, so build it only if a search ever falls through to it */
function getFuse() {
  fuse ??= new Fuse(indexData, FUSE_OPTIONS)
  return fuse
}

const FUSE_OPTIONS: IFuseOptions<SearchIndexEntry> = {
  keys: [
    { name: 'title', weight: 2 },
    { name: 'normalizedTitle', weight: 1.8 },
    { name: 'aliases', weight: 1.5 },
    { name: 'keywords', weight: 0.8 },
  ],
  threshold: 0.45,
  includeScore: true,
  minMatchCharLength: 2,
  shouldSort: true,
  findAllMatches: false,
  ignoreLocation: true,
}

let version = 0
const listeners = new Set<() => void>()

function bump() {
  version++
  listeners.forEach((l) => l())
}

// The reader's country changes rankings: lists and searches recompute
onRegionChange(() => bump())

export function initSearchEngine(data: SearchIndexEntry[]) {
  indexData = data
  prepare()
  bump()
}

/** Add more films after start-up (the index loads in two parts); subscribers recompute. */
export function extendSearchEngine(more: SearchIndexEntry[]) {
  const seen = new Set(indexData.map((e) => e.id))
  indexData = [...indexData, ...more.filter((e) => !seen.has(e.id))]
  prepare()
  bump()
}

/** Add the TV series index (loaded after the films); series get their own ids (TV-1399). */
export function addSeries(entries: SearchIndexEntry[]) {
  indexData = [...indexData.filter((e) => e.contentType !== 'tv_series'), ...entries]
  prepare()
  bump()
}

let markComplete: () => void = () => {}
/** Resolves once films (both parts) and series are in the index, or failed to load */
export const catalogComplete = new Promise<void>((resolve) => { markComplete = resolve })
export const markCatalogComplete = () => markComplete()

export const getIndexVersion = () => version
export function subscribeIndex(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

interface ParsedQuery {
  q: string
  genres: string[]
  providers: string[]
  languages: string[]
  types: string[]
  markets: string[]
}

const GENRE_MAP: Record<string, string> = {
  action: 'Action', drama: 'Drama', comedy: 'Comedy', horror: 'Horror',
  romance: 'Romance', thriller: 'Thriller', documentary: 'Documentary',
  animation: 'Animation', anime: 'Animation', scifi: 'Sci-Fi',
  'sci-fi': 'Sci-Fi', 'science fiction': 'Sci-Fi',
  adventure: 'Adventure', fantasy: 'Fantasy', biography: 'Biography',
  biopic: 'Biography', sport: 'Sport', sports: 'Sport', history: 'History',
  crime: 'Crime', mystery: 'Mystery', family: 'Family',
}

const PROVIDER_MAP: Record<string, string> = {
  netflix: 'Netflix', prime: 'Prime Video', amazon: 'Prime Video',
  hotstar: 'Disney+ Hotstar', 'disney+': 'Disney+', disney: 'Disney+',
  apple: 'Apple TV+', mubi: 'MUBI', youtube: 'YouTube Movies',
  jio: 'JioCinema', zee5: 'ZEE5',
  stan: 'Stan', wavve: 'Wavve', unext: 'U-NEXT', 'u-next': 'U-NEXT',
}

const LANGUAGE_MAP: Record<string, string> = {
  hindi: 'hi', english: 'en', telugu: 'te', tamil: 'ta',
  malayalam: 'ml', kannada: 'kn', bengali: 'bn', marathi: 'mr',
  japanese: 'ja', korean: 'ko', french: 'fr', german: 'de',
  spanish: 'es',
}

const TYPE_MAP: Record<string, string> = {
  movie: 'movie', film: 'movie', documentary: 'documentary',
  docufilm: 'documentary', animated: 'animation', anime: 'anime_film',
  animation: 'animation', short: 'short_film',
}

const MARKET_MAP: Record<string, string> = {
  india: 'IN', 'in': 'IN', us: 'US', usa: 'US', america: 'US',
  uk: 'GB', britain: 'GB', england: 'GB', japan: 'JP', korea: 'KR',
  australia: 'AU',
}

export function parseQuery(raw: string): ParsedQuery {
  const lower = raw.toLowerCase()
  const result: ParsedQuery = { q: raw, genres: [], providers: [], languages: [], types: [], markets: [] }

  for (const [key, val] of Object.entries(GENRE_MAP)) {
    if (lower.includes(key)) result.genres.push(val)
  }
  for (const [key, val] of Object.entries(PROVIDER_MAP)) {
    if (lower.includes(key)) result.providers.push(val)
  }
  for (const [key, val] of Object.entries(LANGUAGE_MAP)) {
    if (lower.includes(key)) result.languages.push(val)
  }
  for (const [key, val] of Object.entries(TYPE_MAP)) {
    if (lower.includes(key)) result.types.push(val)
  }
  for (const [key, val] of Object.entries(MARKET_MAP)) {
    if (lower.includes(` ${key}`) || lower.startsWith(key + ' ') || lower === key) {
      result.markets.push(val)
    }
  }

  const hasFilters =
    result.genres.length > 0 ||
    result.providers.length > 0 ||
    result.languages.length > 0 ||
    result.types.length > 0 ||
    result.markets.length > 0

  if (hasFilters) {
    let cleaned = lower
    ;[...Object.keys(GENRE_MAP), ...Object.keys(PROVIDER_MAP),
      ...Object.keys(LANGUAGE_MAP), ...Object.keys(TYPE_MAP),
      ...Object.keys(MARKET_MAP), 'movies', 'films', 'on', 'in', 'with', 'the', 'a', 'an',
      'available', 'watch', 'streaming',
    ].forEach((kw) => { cleaned = cleaned.replace(new RegExp(`\\b${kw}\\b`, 'gi'), '') })
    result.q = cleaned.trim()
  }

  return result
}

export function search(
  query: string,
  filter?: {
    types?: string[]
    genres?: string[]
    languages?: string[]
    providers?: string[]
    market?: string
    availabilityMap?: Record<string, string[]>
  }
): SearchResult[] {
  if (!indexData.length || !query.trim()) return []

  const parsed = parseQuery(query)
  const effectiveQ = parsed.q || query

  let results: SearchResult[] = []

  if (effectiveQ.length >= 2) {
    results = rankTitles(effectiveQ, 60, true)
  }

  const genres = [...(parsed.genres), ...(filter?.genres ?? [])]
  const types = [...(parsed.types), ...(filter?.types ?? [])]
  const languages = [...(parsed.languages), ...(filter?.languages ?? [])]
  const providers = [...(parsed.providers), ...(filter?.providers ?? [])]

  if (genres.length > 0 || types.length > 0 || languages.length > 0 || providers.length > 0) {
    results = results.filter((r) => {
      if (types.length > 0 && r.item.contentType && !types.includes(r.item.contentType)) return false
      if (genres.length > 0 && r.item.genres) {
        const hasGenre = genres.some((g) => r.item.genres?.includes(g))
        if (!hasGenre) return false
      }
      return true
    })
  }

  if (results.length === 0 && (genres.length > 0 || types.length > 0)) {
    results = indexData
      .filter((item) => {
        if (item.type !== 'content') return false
        if (types.length > 0 && item.contentType && !types.includes(item.contentType)) return false
        if (genres.length > 0 && item.genres) {
          return genres.some((g) => item.genres?.includes(g))
        }
        return true
      })
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
      .slice(0, 20)
      .map((item) => ({ item, score: 0.5, type: item.type }))
  }

  return results.slice(0, 30)
}

/** Every film (not series) */
export function getAllContent(): SearchIndexEntry[] {
  return films
}

/** Every TV series, once search/tv.json has loaded */
export function getAllSeries(): SearchIndexEntry[] {
  return seriesList
}

/** Films and series */
export function getAllTitles(): SearchIndexEntry[] {
  return indexData
}

/**
 * Titles where every typed word starts a word of the title come first ("dark kn" → The Dark
 * Knight): exact and whole-word matches before partial ones, weighed against how well known each is.
 * When few titles match that way, typo matches follow ("inceptoin" → Inception). The full
 * search page (`fuzzy`) falls back to Fuse if even that finds nothing.
 */
function rankTitles(query: string, limit: number, fuzzy = false): SearchResult[] {
  const q = fold(query)
  if (q.length < 2) return []
  const terms = q.split(' ')
  const votes = (i: number) => indexData[i].popularity ?? 0
  // Best rank per film: a film can match on its title and on its original title
  const best = new Map<number, number>()
  for (const n of names) {
    if (!prefixMatch(terms, n.words)) continue
    const rank = matchRank(q, terms, n.full, n.words)
    if (rank < (best.get(n.film) ?? 9)) best.set(n.film, rank)
  }
  // Typos are only allowed in words of 5+ letters, so shorter queries can skip this pass
  if (best.size < 3 && terms.some((t) => t.length >= 5)) {
    const near = nearMatcher(terms, vocab)
    for (const n of names) if (!best.has(n.film) && near(n.words)) best.set(n.film, 3)
  }
  // Better matches first, but a far better-known title can overtake one rank step: about 50x the votes
  // ("breaking" → Breaking Bad before the 2022 film Breaking; "up" still → Up before Up in the Air).
  // Titles from the reader's country get a small lift, worth ~4x the votes: it settles near-ties
  // (which "Drishyam") without overriding a clearly better match.
  const key = (h: { i: number; rank: number }) =>
    h.rank - 0.6 * Math.log10(votes(h.i) + 1) - (isLocal(indexData[h.i]) ? 0.35 : 0)
  const hits = [...best].map(([i, rank]) => ({ i, rank }))
  hits.sort((a, b) => key(a) - key(b))
  const out: SearchResult[] = hits.slice(0, limit).map(({ i, rank }) => ({
    item: indexData[i], score: 1 - rank * 0.1, type: indexData[i].type,
  }))
  if (!out.length && fuzzy) {
    for (const r of getFuse().search(q, { limit })) out.push({ item: r.item, score: 0.5 * (1 - (r.score ?? 0)), type: r.item.type })
  }
  return out
}

export function getSuggestions(query: string): SearchIndexEntry[] {
  return rankTitles(query, 6).map((r) => r.item)
}

export function getPersonById(id: string): SearchIndexEntry | undefined {
  return indexData.find((e) => e.id === id && e.type === 'person')
}

export function resolvePersonName(id: string): string {
  if (!id.startsWith('person_')) return id
  return getPersonById(id)?.title ?? id
}
