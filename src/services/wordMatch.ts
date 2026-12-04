/** Lower-case, strip accents and punctuation (any script's letters survive): "Amélie!" → "amelie" */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()

// Two reusable rows for the edit-distance table (words are short)
let prevRow = new Int32Array(64)
let curRow = new Int32Array(64)

/** Edit distance between a and b is at most `max` (gives up early once it can't be) */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  if (b.length >= prevRow.length) { prevRow = new Int32Array(b.length * 2); curRow = new Int32Array(b.length * 2) }
  for (let j = 0; j <= b.length; j++) prevRow[j] = j
  for (let i = 1; i <= a.length; i++) {
    curRow[0] = i
    let low = i
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prevRow[j] + 1, curRow[j - 1] + 1, prevRow[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      curRow[j] = v
      if (v < low) low = v
    }
    if (low > max) return false
    const t = prevRow; prevRow = curRow; curRow = t
  }
  return prevRow[b.length] <= max
}

/** Every typed word starts some word of the name: "dark kn" matches "the dark knight" */
export const prefixMatch = (terms: string[], words: string[]) => terms.every((t) => words.some((w) => w.startsWith(t)))

/** 0 for an exact match, 1 when every typed word is a whole word, 2 for prefixes only */
export function matchRank(q: string, terms: string[], full: string, words: string[]): number {
  if (full === q || full === `the ${q}`) return 0
  return terms.every((t) => words.includes(t)) ? 1 : 2
}

/** A typed word matches if it starts a word, or (5+ letters) is one typo away, (9+) two */
function near(t: string, w: string): boolean {
  if (w.startsWith(t)) return true
  const max = t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0
  // A one-typo match must at least get the first letter right
  if (!max || (max < 2 && w[0] !== t[0])) return false
  return within(t, w, max) || (w.length > t.length && within(t, w.slice(0, t.length), max))
}

/** Every distinct word in a list of word lists, for nearMatcher */
export function vocabulary(lists: string[][]): string[] {
  const all = new Set<string>()
  for (const ws of lists) for (const w of ws) all.add(w)
  return [...all]
}

/**
 * Typo-tolerant version of prefixMatch ("christoper nolan" matches "christopher nolan"). Works out
 * once which words of the vocabulary each typed word is near, so testing each title is cheap.
 */
export function nearMatcher(terms: string[], vocab: string[]): (words: string[]) => boolean {
  const ok = terms.map((t) => new Set(vocab.filter((w) => near(t, w))))
  return (words) => ok.every((set) => set.size > 0 && words.some((w) => set.has(w)))
}
