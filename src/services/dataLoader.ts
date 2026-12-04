import type {
  DataManifest,
  Content,
  ContentSummary,
  SearchIndexEntry,
  Provider,
  Market,
  PersonRecord,
  CollectionRecord,
} from '@/types'

const BASE = '/data'
const cache = new Map<string, unknown>()

async function fetchJSON<T>(path: string): Promise<T> {
  if (cache.has(path)) return cache.get(path) as T
  const res = await fetch(path)
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`)
  const data = await res.json() as T
  cache.set(path, data)
  return data
}

export async function loadManifest(): Promise<DataManifest> {
  return fetchJSON<DataManifest>(`${BASE}/manifest.json`)
}

export async function loadSearchIndex(): Promise<SearchIndexEntry[]> {
  return fetchJSON<SearchIndexEntry[]>(`${BASE}/search/index.json`)
}

export async function loadContent(id: string): Promise<Content> {
  const num = id.includes('-') ? id.split('-')[1] : id
  const shardKey = num.slice(0, 5)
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
export async function loadPerson(id: string): Promise<PersonRecord> {
  const shard = id.replace(/\D/g, '').slice(-3).padStart(3, '0')
  const people = await fetchJSON<Record<string, PersonRecord>>(`${BASE}/people/${shard}.json`)
  const person = people[id]
  if (!person) throw new Error(`Person ${id} not found`)
  return person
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
