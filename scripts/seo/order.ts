// Which titles get a static page first. Ranked lists link to their entries, so a title near the top of any list
// comes before a more-voted title no list shows; then everything else by votes.
import type { SearchIndexEntry } from '../../src/types/index.ts'

const byVotes = (a: SearchIndexEntry, b: SearchIndexEntry) => (b.popularity ?? 0) - (a.popularity ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Titles whose best rank in any list is within `cutoff` first (by votes), then the rest by votes */
export function listedFirst(entries: SearchIndexEntry[], bestRank: Map<string, number>, cutoff: number): SearchIndexEntry[] {
  const listed = (e: SearchIndexEntry) => (bestRank.get(e.id) ?? Infinity) <= cutoff
  return [...entries.filter(listed).sort(byVotes), ...entries.filter((e) => !listed(e)).sort(byVotes)]
}
