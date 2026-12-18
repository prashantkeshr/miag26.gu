// Answer-first facts and question-style section headings, shared by the app pages and the static pages.
// Every function omits what the data can't support; nothing here says "not available".
import type { Content, Offer, PersonRecord, SearchIndexEntry, Series } from '../types/index.ts'
import { countryName, formatMoney, formatVotes, genreLabel, languageName } from './text.ts'
import { genreHubPath, languageHubPath, languageYearHubPath, streamingHubPath, yearHubPath } from './paths.ts'

export type SectionId = 'watch' | 'languages' | 'cast' | 'money' | 'release' | 'similar' | 'seasons'
export interface Section { id: SectionId; heading: string }

/** "A, B and C" */
export function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** "a" or "an" by sound: an Urdu, an 1800s, but a Ukrainian, a European, a one-off */
const article = (next: string) => (/^(?:uk|uy|eu|one)/i.test(next) ? 'a' : /^(?:[aeiou]|8|1[18]\d\d\b)/i.test(next) ? 'an' : 'a')

const genreWords = (genres: string[] = []) => list(genres.slice(0, 2).map((g) => genreLabel(g).toLowerCase()))

function ratingSentence(rating?: number, votes?: number) {
  if (!rating) return ''
  return ` It is rated ${rating.toFixed(1)}/10 on IMDb${votes ? ` from ${formatVotes(votes)} votes` : ''}.`
}

const hasOffers = (a?: Record<string, Offer[]> | null) => !!a && Object.values(a).some((o) => o?.length)

export function filmLead(c: Content): string {
  const lang = c.languages?.[0] ? languageName(c.languages[0]) : ''
  const desc = [c.year ? String(c.year) : '', lang, genreWords(c.genres), 'film'].filter(Boolean).join(' ')
  let s = `${c.title} is ${article(desc)} ${desc}`
  if (c.directors?.length) s += ` directed by ${list(c.directors)}`
  const stars = [...(c.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).slice(0, 3).map((x) => x.name)
  if (stars.length) s += `${c.directors?.length ? ',' : ''} starring ${list(stars)}`
  return `${s}.${ratingSentence(c.rating, c.popularity)}`
}

/** India language versions, original first, Hindi next */
function indiaVersions(x: { releaseLanguages?: Record<string, string[]> | null }): string[] | null {
  const l = x.releaseLanguages?.IN
  if (!l || l.length < 2) return null
  const [orig, ...rest] = l
  return [orig, ...rest.filter((v) => v === 'hi'), ...rest.filter((v) => v !== 'hi')]
}

const asksHindi = (v: string[]) => v[0] !== 'hi' && v.includes('hi')

function languagesHeading(title: string, x: { releaseLanguages?: Record<string, string[]> | null }) {
  const v = indiaVersions(x)
  if (!v) return null
  return asksHindi(v) ? `Is ${title} available in Hindi?` : `Which languages is ${title} available in?`
}

export function languagesAnswer(x: Content | Series): string | null {
  const v = indiaVersions(x)
  if (!v) return null
  const names = v.map((l, i) => (i === 0 ? `${languageName(l)} (original)` : languageName(l)))
  return `${asksHindi(v) ? 'Yes. ' : ''}${x.title} was released in India in ${list(names)}.`
}

export function moneyAnswer(c: Content): string | null {
  const { budget, revenue } = c
  if (!budget && !revenue) return null
  if (budget && revenue) {
    return `${c.title} was made on a reported budget of ${formatMoney(budget)} and earned ${formatMoney(revenue)} worldwide (${(revenue / budget).toFixed(1)}× its budget).`
  }
  return budget ? `${c.title} was made on a reported budget of ${formatMoney(budget)}.` : `${c.title} earned ${formatMoney(revenue)} worldwide.`
}

const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

export function releaseAnswer(c: Content, market = 'IN'): string | null {
  const local = c.releaseDates?.find((d) => d.market === market)?.date
  let s = local ? `${c.title} was released in ${countryName(market)} on ${longDate(local)}.`
    : c.releaseDate ? `${c.title} was released on ${longDate(c.releaseDate)}.`
      : c.year ? `${c.title} was released in ${c.year}.` : ''
  if (!s) return null
  const certs = [...(c.certifications ?? [])].filter((x) => x.rating)
    .sort((a, b) => (a.market === market ? -1 : b.market === market ? 1 : countryName(a.market).localeCompare(countryName(b.market))))
  if (certs.length) s += ` Certificates: ${certs.map((x) => `${x.rating} in ${countryName(x.market)}`).join(', ')}.`
  return s
}

/** ' in India', or nothing in the global mode (no country chosen or detected) */
const inCountry = (market: string) => (market === 'GLOBAL' ? '' : ` in ${countryName(market)}`)

export function filmSections(c: Content, market = 'IN'): Section[] {
  const out: Section[] = []
  const T = c.title
  if (hasOffers(c.availability)) out.push({ id: 'watch', heading: `Where to watch ${T} online${inCountry(market)}` })
  const lh = languagesHeading(T, c)
  if (lh) out.push({ id: 'languages', heading: lh })
  if (c.cast?.length || c.directors?.length) out.push({ id: 'cast', heading: `${T} cast and crew` })
  if (c.budget || c.revenue) out.push({ id: 'money', heading: `${T} budget and box office collection` })
  if (c.releaseDate || c.year) out.push({ id: 'release', heading: `${T} release date` })
  if (c.genres?.length) out.push({ id: 'similar', heading: `Movies like ${T}` })
  return out
}

/** "2008–2013", "since 2016", "2019" */
export function seriesSpan(s: Pick<Series, 'startYear' | 'endYear' | 'mini' | 'status'>): string {
  const a = s.startYear
  if (!a) return ''
  if (s.endYear && s.endYear !== a) return `${a}–${s.endYear}`
  const running = !s.endYear && !s.mini && s.status !== 'Ended' && s.status !== 'Canceled'
  return running ? `since ${a}` : String(a)
}

export function seriesLead(s: Series): string {
  const lang = s.language ? languageName(s.language) : ''
  const desc = [lang, genreWords(s.genres), s.mini ? 'limited series' : 'TV series'].filter(Boolean).join(' ')
  let out = `${s.title} is ${article(desc)} ${desc}`
  if (s.networks?.length) out += ` on ${list(s.networks.slice(0, 2).map((n) => n.name))}`
  const span = seriesSpan(s)
  if (span) out += ` (${span})`
  const eps = s.episodeCount ? `${s.episodeCount} episode${s.episodeCount === 1 ? '' : 's'}` : ''
  if ((s.seasonCount ?? 0) > 1) out += `, with ${s.seasonCount} seasons${eps ? ` and ${eps}` : ''}`
  else if (eps) out += `, with ${eps}`
  return `${out}.${ratingSentence(s.rating, s.votes)}`
}

export function seriesSections(s: Series, market = 'IN'): Section[] {
  const out: Section[] = []
  const T = s.title
  if (hasOffers(s.availability)) out.push({ id: 'watch', heading: `Where to watch ${T} online${inCountry(market)}` })
  const lh = languagesHeading(T, s)
  if (lh) out.push({ id: 'languages', heading: lh })
  if (s.cast?.length || s.crew?.length) out.push({ id: 'cast', heading: `${T} cast and crew` })
  if (s.seasonCount || s.episodeCount) out.push({ id: 'seasons', heading: `${T} seasons and episodes` })
  return out
}

export function personLead(p: PersonRecord, knownFor: SearchIndexEntry[]): string {
  const known = knownFor.slice(0, 3).map((e) => (e.year ? `${e.title} (${e.year})` : e.title))
  return known.length ? `${p.name} is known for ${list(known)}.` : `${p.name}: films and series on MOVI.GURU.`
}

const STREAM_TYPES = new Set(['subscription', 'free', 'ad_supported'])

/** Links from a film page to the hubs it belongs to (only hubs that exist) */
export function hubLinks(c: Content, hubPaths: Set<string>): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = []
  const add = (href: string, label: string) => { if (hubPaths.has(href) && !out.some((l) => l.href === href)) out.push({ href, label }) }
  const lang = c.languages?.[0]
  if (lang) add(languageHubPath(lang), `Best ${languageName(lang)} movies`)
  if (lang && c.year) add(languageYearHubPath(lang, c.year), `Best ${languageName(lang)} movies of ${c.year}`)
  const streams = (c.availability?.IN ?? []).filter((o) => STREAM_TYPES.has(o.t))
  if (lang) for (const o of streams) add(streamingHubPath(o.p, 'IN', 'movie', lang), `Best ${languageName(lang)} movies on ${o.p} India`)
  if (lang) for (const g of c.genres ?? []) add(genreHubPath(g, 'movie', lang), `Best ${languageName(lang)} ${genreLabel(g).toLowerCase()} movies`)
  for (const g of c.genres ?? []) add(genreHubPath(g), `Best ${genreLabel(g).toLowerCase()} movies`)
  if (c.year) add(yearHubPath(c.year), `Best movies of ${c.year}`)
  for (const o of streams) add(streamingHubPath(o.p, 'IN'), `Best movies on ${o.p} India`)
  return out
}
