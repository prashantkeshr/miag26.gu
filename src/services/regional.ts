import type { SearchIndexEntry } from '@/types'

/**
 * What counts as "local" for the reader's country (the header's country picker): titles made there
 * or in its languages. India's cinema is told apart mostly by language (Hindi, Tamil, Telugu…).
 */
export interface Region { name: string; adjective: string; country: string; languages: string[] }

export const REGIONS: Record<string, Region> = {
  IN: { name: 'India', adjective: 'Indian', country: 'IN', languages: ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa', 'gu', 'or', 'as'] },
  KR: { name: 'South Korea', adjective: 'Korean', country: 'KR', languages: ['ko'] },
  JP: { name: 'Japan', adjective: 'Japanese', country: 'JP', languages: ['ja'] },
  GB: { name: 'the UK', adjective: 'British', country: 'GB', languages: [] },
  AU: { name: 'Australia', adjective: 'Australian', country: 'AU', languages: [] },
  US: { name: 'the US', adjective: 'American', country: 'US', languages: [] },
}

let market = 'GLOBAL'
/** Film and series ids streaming (subscription, free or with ads) in the reader's country */
let streamingHere: Set<string> | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export const getMarket = () => market
export const region = (m = market): Region | undefined => REGIONS[m]
export function onRegionChange(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function setMarket(m: string) {
  if (m === market) return
  market = m
  streamingHere = null
  notify()
}

export function setStreamingHere(m: string, ids: Set<string>) {
  if (m !== market) return
  streamingHere = ids
  notify()
}

/** Made mainly in the reader's country (its first-listed country; Bridge of Spies lists India third), or in
 *  one of its languages */
export function isLocal(e: SearchIndexEntry, m = market) {
  const r = REGIONS[m]
  if (!r) return false
  return e.countries?.[0] === r.country || (!!e.language && r.languages.includes(e.language))
}

export const isStreamingHere = (e: SearchIndexEntry) => streamingHere?.has(e.id) ?? false

/**
 * "Popular in India" score: how well known and how good (log of votes plus rating), with a lift
 * for local titles (worth ~15x the votes) and for ones you can stream here (~3x). Global hits
 * still rank; they just stop crowding out local ones.
 */
export function localScore(e: SearchIndexEntry) {
  const votes = e.popularity ?? 0
  const rating = e.rating ?? 0
  return Math.log10(votes + 1) + 0.35 * rating + (isLocal(e) ? 1.2 : 0) + (isStreamingHere(e) ? 0.45 : 0)
}
