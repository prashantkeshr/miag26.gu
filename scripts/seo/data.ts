// Reads the built site's JSON (dist/data) with the same row parsers the app uses (src/seo/rows.ts).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { CollectionRecord, Content, PersonBio, PersonRecord, PersonSeriesRecord, SearchIndexEntry, Series } from '../../src/types/index.ts'
import { filmRows, seriesRows, streamingIds, type CompactIndex, type CompactSeriesIndex } from '../../src/seo/rows.ts'
import { MARKET_SLUG } from '../../src/seo/paths.ts'
import type { StreamingIds } from '../../src/seo/hubs.ts'

export const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const readIf = <T>(file: string, fallback: T): T => (existsSync(file) ? readJson<T>(file) : fallback)

export interface SiteIndex {
  films: SearchIndexEntry[]
  series: SearchIndexEntry[]
  streaming: StreamingIds
  collections: CollectionRecord[]
}

export function loadSiteIndex(dataDir: string): SiteIndex {
  const films = (['core', 'rest'] as const).flatMap((part) => filmRows(readJson<CompactIndex>(join(dataDir, 'search', `${part}.json`))))
  const tvIndex = join(dataDir, 'search', 'tv.json')
  const series = existsSync(tvIndex) ? seriesRows(readJson<CompactSeriesIndex>(tvIndex)) : []
  const streaming: StreamingIds = {}
  for (const m of Object.keys(MARKET_SLUG)) {
    const movie = readIf<{ providers: Record<string, number[]> }>(join(dataDir, 'search', `streaming-${m}.json`), { providers: {} })
    const tv = readIf<{ providers: Record<string, number[]> }>(join(dataDir, 'search', `tv-streaming-${m}.json`), { providers: {} })
    streaming[m] = { movie: streamingIds(movie.providers, false), tv: streamingIds(tv.providers, true) }
  }
  const collections = readIf<CollectionRecord[]>(join(dataDir, 'collections', 'index.json'), [])
  return { films, series, streaming, collections }
}

/** A few hundred shards in memory at a time: pages are written in vote order, which jumps between shards */
class Shards<T> {
  private cache = new Map<string, T>()
  private readonly file: (key: string) => string
  private readonly empty: T
  private readonly max: number
  constructor(file: (key: string) => string, empty: T, max = 400) {
    this.file = file
    this.empty = empty
    this.max = max
  }
  get(key: string): T {
    let v = this.cache.get(key)
    if (v === undefined) {
      v = readIf<T>(this.file(key), this.empty)
      if (this.cache.size >= this.max) this.cache.delete(this.cache.keys().next().value!)
      this.cache.set(key, v)
    }
    return v
  }
}

const personShard = (id: string) => id.replace(/\D/g, '').slice(-3).padStart(3, '0')

export function readers(dataDir: string) {
  const content = new Shards<Content[]>((k) => join(dataDir, 'content', `${k}.json`), [])
  const tv = new Shards<Record<string, Series>>((k) => join(dataDir, 'tv', `${k}.json`), {})
  const bios = new Shards<Record<string, PersonBio>>((k) => join(dataDir, 'people-bio', `${k}.json`), {})
  const personTv = new Shards<Record<string, PersonSeriesRecord>>((k) => join(dataDir, 'people-tv', `${k}.json`), {})
  return {
    film: (id: string) => content.get(id.split('-')[1].slice(0, 6)).find((c) => c.id === id),
    series: (id: string) => { const n = id.replace(/^TV-/, ''); return tv.get(n.slice(-3).padStart(3, '0'))[`TV-${n}`] },
    bio: (id: string) => bios.get(personShard(id))[id]?.bio ?? null,
    personSeries: (id: string) => personTv.get(personShard(id))[id] ?? null,
  }
}

/** Everyone with credits, most films first */
export function allPeople(dataDir: string): PersonRecord[] {
  const dir = join(dataDir, 'people')
  if (!existsSync(dir)) return []
  const out: { p: PersonRecord; n: number }[] = []
  for (const f of readdirSync(dir)) {
    for (const p of Object.values(readJson<Record<string, PersonRecord>>(join(dir, f)))) out.push({ p, n: new Set(p.credits.map((c) => c[0])).size })
  }
  return out.sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1)).map((x) => x.p)
}
