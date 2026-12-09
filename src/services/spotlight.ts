import type { SearchIndexEntry } from '../types/index.ts'

export interface SpotlightOptions {
  /** How many films the hero shows */
  n: number
  /** Made in the reader's country or one of its languages */
  isLocal: (e: SearchIndexEntry) => boolean
  /** How many of the best-known recent films the draw is made from: larger means more variety */
  poolSize?: number
  random?: () => number
}

const MIN_VOTES = 500
const MIN_RATING = 6

const fame = (e: SearchIndexEntry) => Math.log10((e.popularity ?? 0) + 1) + 0.35 * (e.rating ?? 0)

/**
 * The home page hero: a random handful of the best-known films of the last three years from the reader's
 * country, topped up with the best-known recent films anywhere when the country has too few. A new
 * draw on every visit, so the hero changes each time someone comes back.
 */
export function pickSpotlight(films: SearchIndexEntry[], o: SpotlightOptions): SearchIndexEntry[] {
  const random = o.random ?? Math.random
  const poolSize = Math.max(o.poolSize ?? 24, o.n)
  const latest = films.reduce((y, e) => Math.max(y, e.year ?? 0), 0)
  const recent = films
    .filter((e) => (e.year ?? 0) >= latest - 2 && (e.popularity ?? 0) >= MIN_VOTES && (e.rating ?? 0) >= MIN_RATING)
    .sort((a, b) => fame(b) - fame(a))

  const local = recent.filter(o.isLocal).slice(0, poolSize)
  const pool = local.length >= o.n ? local : [...local, ...recent.filter((e) => !o.isLocal(e)).slice(0, poolSize - local.length)]

  // Fisher–Yates over the pool, keeping the region's own films ahead of the top-up when there are too few
  const draw = (xs: SearchIndexEntry[]) => {
    const a = [...xs]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const own = draw(pool.filter(o.isLocal))
  const rest = draw(pool.filter((e) => !o.isLocal(e)))
  return [...own, ...rest].slice(0, o.n)
}

/** Most films the hero rotates through */
export const SPOTLIGHT_MAX = 6

/**
 * Add a film to the hero as soon as its details arrive, so a slow connection shows the first film
 * instead of waiting for all of them. A hero needs a backdrop; no repeats; at most six.
 */
export function addToSpotlight<T extends { id: string; backdropPath?: string | null }>(shown: T[], film: T): T[] {
  if (!film.backdropPath || shown.length >= SPOTLIGHT_MAX || shown.some((f) => f.id === film.id)) return shown
  return [...shown, film]
}
