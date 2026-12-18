// schema.org JSON-LD for every kind of page. No aggregateRating: the ratings come from IMDb, and Google's rules
// forbid marking up ratings aggregated from other sites. No FAQPage either (rich results limited to gov/health).
import type { Content, ExternalIdentifier, PersonRecord, SearchIndexEntry, Series } from '../types/index.ts'
import { countryName, genreLabel, isoDuration } from './text.ts'

export const SITE = 'https://movi.guru'
export type Ld = Record<string, unknown>

const abs = (path: string) => (path.startsWith('http') ? path : `${SITE}${path}`)
const img = (p?: string | null, size = 'w500') => (!p ? undefined : p.startsWith('http') ? p : `https://image.tmdb.org/t/p/${size}${p}`)

/** Drop undefined, null, '', empty arrays and empty objects, recursively */
function strip<T>(v: T): T {
  if (Array.isArray(v)) return v.map(strip).filter((x) => !isEmpty(x)) as T
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) {
      const s = strip(x)
      if (!isEmpty(s)) out[k] = s
    }
    return out as T
  }
  return v
}
const isEmpty = (x: unknown) =>
  x === undefined || x === null || x === '' || (Array.isArray(x) && !x.length) ||
  (typeof x === 'object' && x !== null && !Array.isArray(x) && !Object.keys(x).length)

const person = (name: string, id?: string) => ({ '@type': 'Person', name, url: id ? `${SITE}/person/${id}` : undefined })

function externalUrl(e: ExternalIdentifier, kind: 'movie' | 'tv'): string | undefined {
  if (e.url) return e.url
  if (e.source === 'imdb') return `https://www.imdb.com/title/${e.id}/`
  if (e.source === 'tmdb') return `https://www.themoviedb.org/${kind}/${e.id}`
  if (e.source === 'wikidata') return `https://www.wikidata.org/wiki/${e.id}`
  return undefined
}

function trailerLd(title: string, key: string | undefined, uploadDate: string | undefined) {
  if (!key || !uploadDate) return undefined
  return {
    '@type': 'VideoObject', name: `${title} trailer`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${key}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${key}/hqdefault.jpg`, uploadDate,
  }
}

const youtubeTrailer = (c: Content) => c.trailers?.find((t) => t.site === 'youtube' && t.publishedAt)

export function movieLd(c: Content): Ld {
  const directorIds = new Map((c.crew ?? []).filter((x) => x.role === 'director').map((x) => [x.name, x.personId]))
  const names = [c.originalTitle, ...(c.alternativeTitles ?? [])].filter((t): t is string => !!t && t !== c.title)
  return strip({
    '@context': 'https://schema.org', '@type': 'Movie',
    name: c.title, url: `${SITE}/movie/${c.id}`,
    alternateName: [...new Set(names)].slice(0, 6),
    datePublished: c.releaseDate || (c.year ? String(c.year) : undefined),
    description: c.overview,
    image: img(c.posterPath),
    genre: (c.genres ?? []).map(genreLabel),
    duration: isoDuration(c.runtime),
    inLanguage: c.languages?.[0],
    countryOfOrigin: (c.countries ?? []).map((code) => ({ '@type': 'Country', name: countryName(code) })),
    director: (c.directors ?? []).map((n) => person(n, directorIds.get(n))),
    actor: [...(c.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).slice(0, 10).map((x) => person(x.name, x.personId)),
    productionCompany: (c.productionCompanies ?? []).map((name) => ({ '@type': 'Organization', name })),
    contentRating: c.certifications?.find((x) => x.market === 'IN')?.rating,
    // only with the date YouTube reports: a release date is not an upload date
    trailer: trailerLd(c.title, youtubeTrailer(c)?.key, youtubeTrailer(c)?.publishedAt),
    sameAs: (c.externalIds ?? []).map((e) => externalUrl(e, 'movie')),
  })
}

export function seriesLd(s: Series): Ld {
  const ended = s.status === 'Ended' || s.status === 'Canceled'
  return strip({
    '@context': 'https://schema.org', '@type': 'TVSeries',
    name: s.title, url: `${SITE}/tv/${s.tmdbId}`,
    alternateName: s.originalTitle && s.originalTitle !== s.title ? s.originalTitle : undefined,
    startDate: s.firstAirDate || (s.startYear ? String(s.startYear) : undefined),
    endDate: ended ? s.lastAirDate || (s.endYear ? String(s.endYear) : undefined) : undefined,
    numberOfSeasons: s.seasonCount, numberOfEpisodes: s.episodeCount,
    description: s.overview, image: img(s.posterPath), genre: (s.genres ?? []).map(genreLabel),
    inLanguage: s.language,
    countryOfOrigin: (s.countries ?? []).map((code) => ({ '@type': 'Country', name: countryName(code) })),
    actor: (s.cast ?? []).slice(0, 10).map((x) => person(x.name, x.personId)),
    creator: (s.crew ?? []).filter((x) => x.job === 'Creator').map((x) => person(x.name, x.personId)),
    contentRating: s.certification?.IN,
    sameAs: [s.imdbId ? `https://www.imdb.com/title/${s.imdbId}/` : undefined, `https://www.themoviedb.org/tv/${s.tmdbId}`],
  })
}

export function personLd(p: PersonRecord): Ld {
  return strip({
    '@context': 'https://schema.org', '@type': 'Person',
    name: p.name, url: `${SITE}/person/${p.id}`,
    image: img(p.photo, 'h632'),
    birthDate: p.born ? String(p.born) : undefined,
    deathDate: p.died ? String(p.died) : undefined,
    sameAs: p.id.startsWith('nm') ? [`https://www.imdb.com/name/${p.id}/`] : undefined,
  })
}

export function itemListLd(entries: SearchIndexEntry[], hrefOf: (e: SearchIndexEntry) => string): Ld {
  return {
    '@context': 'https://schema.org', '@type': 'ItemList',
    itemListElement: entries.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(hrefOf(e)) })),
  }
}

export function breadcrumbLd(items: { name: string; url: string }[]): Ld {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: abs(x.url) })),
  }
}

/** Other ways people write the site's name, so Google can match them to MOVI.GURU */
const SITE_NAMES = ['MoviGuru', 'Movi Guru', 'movi.guru']

export function siteLd(): Ld[] {
  return [
    {
      '@context': 'https://schema.org', '@type': 'Organization', name: 'MOVI.GURU', alternateName: SITE_NAMES, url: `${SITE}/`, email: 'contact@dhurta.org',
      parentOrganization: { '@type': 'Organization', name: 'Dhurta.org', url: 'https://dhurta.org' },
    },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'MOVI.GURU', alternateName: SITE_NAMES, url: `${SITE}/`, inLanguage: 'en' },
  ]
}
