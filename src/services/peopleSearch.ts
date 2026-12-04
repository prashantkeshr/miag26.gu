import type { PersonHit } from '@/types'
import { loadPeopleIndex } from '@/services/dataLoader'
import { fold, matchRank, nearMatcher, prefixMatch, vocabulary } from '@/services/wordMatch'

/** `fame`: row position in the index, which is ordered by total votes on each person's films */
interface Entry { hit: PersonHit; full: string; words: string[]; fame: number }

let entries: Entry[] | null = null
let vocab: string[] = []
let loading: Promise<void> | null = null

/** Load the people index once (first focus of a search box); later calls reuse it. */
export function ensurePeople(): Promise<void> {
  loading ??= loadPeopleIndex()
    .then((people) => {
      entries = people.map((hit, fame) => { const full = fold(hit.name); return { hit, full, words: full.split(' '), fame } })
      vocab = vocabulary(entries.map((e) => e.words))
    })
    .catch(() => { loading = null })
  return loading
}

/**
 * People whose name matches, best first. Every typed word must start a word of the name
 * ("nolan" → Christopher Nolan, "tom h" → Tom Hanks); exact names win, then the best-known.
 * Only when nothing matches that way are typos allowed ("christoper nolan"). Empty until loaded.
 */
export function searchPeople(query: string, limit = 3): PersonHit[] {
  const q = fold(query)
  if (!entries || q.length < 2) return []
  const terms = q.split(' ')
  const hits = entries
    .filter((e) => prefixMatch(terms, e.words))
    .map((e) => ({ e, rank: matchRank(q, terms, e.full, e.words) }))
    .sort((a, b) => a.rank - b.rank || a.e.fame - b.e.fame)
    .map((h) => h.e)
  if (hits.length) return hits.slice(0, limit).map((e) => e.hit)
  if (!terms.some((t) => t.length >= 5)) return []
  const near = nearMatcher(terms, vocab)
  const found = entries.filter((e) => near(e.words))
  return found.slice(0, limit).map((e) => e.hit)
}
