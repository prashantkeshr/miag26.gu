// Pure ranking helpers shared by the app and the Node prerender.
import type { Content, SearchIndexEntry } from '../types/index.ts'

const votes = (e: SearchIndexEntry) => e.popularity ?? 0
const rating = (e: SearchIndexEntry) => e.rating ?? 0

/** IMDb-style Bayesian weighted rating: pulls low-vote titles toward the catalogue mean. */
export function weightedScore(r: number, v: number, mean: number, m = 25000): number {
  return (v / (v + m)) * r + (m / (v + m)) * mean
}

export function meanRating(pool: { rating?: number }[]): number {
  return pool.reduce((s, x) => s + (x.rating ?? 0), 0) / Math.max(1, pool.length)
}

/** Films that share genres and era with this one, best known first */
export function relatedFrom(pool: SearchIndexEntry[], content: Pick<Content, 'id' | 'genres' | 'year'>, limit = 16): SearchIndexEntry[] {
  const mine = new Set(content.genres)
  const scored: { e: SearchIndexEntry; s: number }[] = []
  for (const e of pool) {
    if (e.id === content.id || !e.posterPath) continue
    const shared = (e.genres ?? []).filter((g) => mine.has(g)).length
    if (!shared) continue
    const exact = shared === mine.size && (e.genres?.length ?? 0) === mine.size ? 1.5 : 0
    const era = content.year && e.year ? Math.max(0, 1 - Math.abs(content.year - e.year) / 30) : 0
    scored.push({ e, s: shared * 2 + exact + era + rating(e) * 0.4 + Math.log10(votes(e) + 1) * 0.6 })
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.e)
}
