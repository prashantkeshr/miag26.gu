// Hub pages in the app: built from the loaded index with the same functions the prerender uses,
// once the whole catalogue is in, so the app shows the same 100 titles as the static page.
import type { SearchIndexEntry } from '@/types'
import { buildHubs, hubEntries, hubIds, type Hub, type StreamingIds } from '@/seo/hubs'
import { MARKET_SLUG } from '@/seo/paths'
import { catalogComplete, getAllContent, getAllSeries } from '@/services/searchEngine'
import { loadStreaming } from '@/services/dataLoader'

interface HubSet { hubs: Hub[]; byPath: Map<string, Hub>; streaming: StreamingIds }
const built = new Map<string, Promise<HubSet>>()

async function hubSet(markets: string[]): Promise<HubSet> {
  const key = markets.join(',')
  if (!built.has(key)) {
    built.set(key, (async () => {
      await catalogComplete
      const streaming: StreamingIds = {}
      await Promise.all(markets.map(async (m) => {
        const [movie, tv] = await Promise.all([loadStreaming(m, 'movie'), loadStreaming(m, 'tv')])
        streaming[m] = { movie, tv }
      }))
      const hubs = buildHubs({ films: getAllContent(), series: getAllSeries(), streaming, currentYear: new Date().getFullYear() })
      return { hubs, byPath: new Map(hubs.map((h) => [h.path, h])), streaming }
    })())
  }
  return built.get(key)!
}

const MARKET_BY_SLUG = Object.fromEntries(Object.entries(MARKET_SLUG).map(([m, s]) => [s, m]))

/** The market a streaming hub path belongs to: /streaming/netflix-india → IN */
function marketOf(path: string): string | undefined {
  if (!path.includes('/streaming/')) return undefined
  return MARKET_BY_SLUG[path.slice(path.lastIndexOf('-') + 1)]
}

export interface HubView { hub: Hub; entries: SearchIndexEntry[]; related: Hub[] }

export async function findHub(path: string): Promise<HubView | undefined> {
  const m = marketOf(path)
  const set = await hubSet(m ? [m] : [])
  const hub = set.byPath.get(path)
  if (!hub) return undefined
  const pool = hub.filter.kind === 'tv' ? getAllSeries() : getAllContent()
  return {
    hub,
    entries: hubEntries(hub, pool, hubIds(hub, set.streaming)),
    related: hub.related.map((p) => set.byPath.get(p)).filter((h): h is Hub => !!h),
  }
}

/** Hub paths a film page can link to (India streaming hubs included) */
export async function hubPaths(): Promise<Set<string>> {
  const set = await hubSet(['IN'])
  return new Set(set.byPath.keys())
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
