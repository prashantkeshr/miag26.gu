// URLs of hub pages: the one place film pages, hub lists, sitemaps and the app agree on them.
import { genreLabel, languageName, slugify } from './text.ts'

export type HubKind = 'movie' | 'tv'

/** The data site (repo movi-data on GitHub Pages): the JSON the app loads, kept apart so this site's 1 GB is for pages */
export const DATA_SITE = 'https://data.movi.guru'

/** Country part of streaming hub URLs: /streaming/netflix-india */
export const MARKET_SLUG: Record<string, string> = { IN: 'india', US: 'us', GB: 'uk', AU: 'australia', JP: 'japan', KR: 'korea' }

const prefix = (kind: HubKind) => (kind === 'tv' ? '/tv' : '')

// Hub counting calls these once per title per facet; slugs are cached by their input
const memo = new Map<string, string>()
const slug = (s: string) => memo.get(s) ?? (memo.set(s, slugify(s)), memo.get(s)!)

export const languageHubPath = (code: string, kind: HubKind = 'movie') => `${prefix(kind)}/language/${slug(languageName(code))}`
/** /language/telugu/2024 */
export const languageYearHubPath = (code: string, year: number) => `${languageHubPath(code)}/${year}`
export const dubbedHubPath = (code: string) => `/${slug(languageName(code))}-dubbed`
export const genreHubPath = (genre: string, kind: HubKind = 'movie', lang?: string) =>
  `${prefix(kind)}/genre/${slug(genreLabel(genre))}${lang ? `/${slug(languageName(lang))}` : ''}`
export const yearHubPath = (year: number) => `/year/${year}`
export const decadeHubPath = (decade: number) => `/decade/${decade}s`
export const streamingHubPath = (provider: string, market: string, kind: HubKind = 'movie', lang?: string) =>
  `${prefix(kind)}/streaming/${slug(provider)}-${MARKET_SLUG[market] ?? market.toLowerCase()}${lang ? `/${slug(languageName(lang))}` : ''}`

const MARKET_BY_SLUG = Object.fromEntries(Object.entries(MARKET_SLUG).map(([m, s]) => [s, m]))

/** The market of a streaming hub path: /streaming/netflix-india/tamil → IN; undefined for other hubs */
export function hubMarket(path: string): string | undefined {
  const m = path.match(/\/streaming\/[^/]*-([a-z]+)(?:\/|$)/)
  return m ? MARKET_BY_SLUG[m[1]] : undefined
}

/** /movie/MOV-… or /tv/1396 */
export const titleHref = (e: { id: string }) => (e.id.startsWith('TV-') ? `/tv/${e.id.slice(3)}` : `/movie/${e.id}`)
