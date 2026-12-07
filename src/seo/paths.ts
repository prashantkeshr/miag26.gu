// URLs of hub pages: the one place film pages, hub lists, sitemaps and the app agree on them.
import { genreLabel, languageName, slugify } from './text.ts'

export type HubKind = 'movie' | 'tv'

/** Country part of streaming hub URLs: /streaming/netflix-india */
export const MARKET_SLUG: Record<string, string> = { IN: 'india', US: 'us', GB: 'uk', AU: 'australia', JP: 'japan', KR: 'korea' }

const prefix = (kind: HubKind) => (kind === 'tv' ? '/tv' : '')

export const languageHubPath = (code: string, kind: HubKind = 'movie') => `${prefix(kind)}/language/${slugify(languageName(code))}`
export const dubbedHubPath = (code: string) => `/${slugify(languageName(code))}-dubbed`
export const genreHubPath = (genre: string, kind: HubKind = 'movie', lang?: string) =>
  `${prefix(kind)}/genre/${slugify(genreLabel(genre))}${lang ? `/${slugify(languageName(lang))}` : ''}`
export const yearHubPath = (year: number) => `/year/${year}`
export const decadeHubPath = (decade: number) => `/decade/${decade}s`
export const streamingHubPath = (provider: string, market: string, kind: HubKind = 'movie') =>
  `${prefix(kind)}/streaming/${slugify(provider)}-${MARKET_SLUG[market] ?? market.toLowerCase()}`
