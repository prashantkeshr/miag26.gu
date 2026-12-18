// Hub pages in the app: built from the loaded index with the same functions the prerender uses,
// once the whole catalogue is in, so the app shows the same 100 titles as the static page.
import type { SearchIndexEntry } from '@/types'
import { buildHubs, hubEntries, hubIds, type Hub, type StreamingIds } from '@/seo/hubs'
import { hubMarket } from '@/seo/paths'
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

export interface HubView { hub: Hub; entries: SearchIndexEntry[]; related: Hub[] }

export async function findHub(path: string): Promise<HubView | undefined> {
  const m = hubMarket(path)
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

export { browseHref } from '@/seo/hubs'
