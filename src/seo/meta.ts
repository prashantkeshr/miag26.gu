// <title> and meta description for every kind of page, shared by the app and the static pages.
import type { Content, Offer, PersonRecord, SearchIndexEntry, Series } from '../types/index.ts'
import { clip, genreLabel, languageName } from './text.ts'
import { list, personLead, seriesSpan } from './facts.ts'

export interface PageMeta { title: string; description: string }

const SUFFIX = ' | MOVI.GURU'
const MAX_TITLE = 65

/** "{base} – part, part | MOVI.GURU", dropping parts from the end until it fits */
function titleWith(base: string, parts: string[]): string {
  const p = [...parts]
  while (p.length) {
    const t = `${base} – ${p.join(', ')}${SUFFIX}`
    if (t.length <= MAX_TITLE) return t
    p.pop()
  }
  return `${base}${SUFFIX}`
}

const STREAM = new Set(['subscription', 'free', 'ad_supported'])
function streamingLine(offers: Offer[] = []): string {
  const uniq = (xs: Offer[]) => [...new Set(xs.map((o) => o.p))].slice(0, 2)
  const stream = uniq(offers.filter((o) => STREAM.has(o.t)))
  if (stream.length) return `Streaming on ${list(stream)} in India.`
  const pay = uniq(offers.filter((o) => o.t === 'rent' || o.t === 'buy'))
  return pay.length ? `Rent or buy on ${list(pay)} in India.` : ''
}

/** Other language versions released in India, Hindi first */
function dubs(x: { releaseLanguages?: Record<string, string[]> | null }): string[] {
  const [orig, ...rest] = x.releaseLanguages?.IN ?? []
  if (!orig) return []
  return [...rest.filter((l) => l === 'hi'), ...rest.filter((l) => l !== 'hi')]
}

const genreWords = (genres: string[] = []) => genres.slice(0, 2).map((g) => genreLabel(g).toLowerCase()).join(' ')

export function filmMeta(c: Content): PageMeta {
  const d = dubs(c)
  const original = c.releaseLanguages?.IN?.[0] ?? c.languages?.[0]
  // the title promises only sections the page has
  const parts: string[] = []
  if (c.cast?.length || c.directors?.length) parts.push('Cast')
  if (Object.values(c.availability ?? {}).some((o) => o?.length)) parts.push('Where to Watch')
  if (original !== 'hi' && d.includes('hi')) parts.push('Hindi')
  if (c.revenue) parts.push('Box Office')
  const title = titleWith(c.year ? `${c.title} (${c.year})` : c.title, parts)

  const kind = [c.year || '', c.languages?.[0] ? languageName(c.languages[0]) : '', genreWords(c.genres), 'film'].filter(Boolean).join(' ')
  const desc = [
    `${c.title}: ${kind}${c.directors?.length ? ` by ${list(c.directors.slice(0, 2))}` : ''}.`,
    streamingLine(c.availability?.IN),
    d.length ? `Also in ${list(d.map(languageName))}.` : '',
    c.rating ? `IMDb ${c.rating.toFixed(1)}/10.` : '',
    c.budget || c.revenue ? 'Cast, budget and box office.' : c.cast?.length ? 'Cast and crew.' : '',
  ].filter(Boolean).join(' ')
  return { title, description: clip(desc) }
}

export function seriesMeta(s: Series): PageMeta {
  const span = seriesSpan(s).replace(/^since (\d+)$/, '$1–')
  const base = `${s.title} (${s.mini ? 'Limited Series' : 'TV Series'}${span ? ` ${span}` : ''})`
  const title = titleWith(base, ['Episodes', 'Where to Watch', 'Cast'])
  const d = dubs(s)
  const kind = [s.language ? languageName(s.language) : '', genreWords(s.genres), 'series'].filter(Boolean).join(' ')
  const desc = [
    `${s.title}: ${kind}${s.networks?.length ? ` on ${s.networks[0].name}` : ''}${span ? ` (${span})` : ''}${(s.seasonCount ?? 0) > 1 ? `, ${s.seasonCount} seasons` : ''}.`,
    streamingLine(s.availability?.IN),
    d.length ? `Also in ${list(d.map(languageName))}.` : '',
    s.rating ? `IMDb ${s.rating.toFixed(1)}/10.` : '',
    'Episode ratings, cast and where to watch.',
  ].filter(Boolean).join(' ')
  return { title, description: clip(desc) }
}

export function personMeta(p: PersonRecord, knownFor: SearchIndexEntry[]): PageMeta {
  return {
    title: titleWith(p.name, ['Movies and TV Shows']),
    description: clip(`${personLead(p, knownFor)} Filmography with ratings and where to watch.`),
  }
}

export function hubMeta(h: { h1: string; intro: string }): PageMeta {
  return { title: `${h.h1}${SUFFIX}`, description: clip(h.intro) }
}

export function pageMeta(title: string, description: string): PageMeta {
  return { title: `${title}${SUFFIX}`, description: clip(description) }
}
