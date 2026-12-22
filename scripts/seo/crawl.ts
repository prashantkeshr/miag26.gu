// Files for crawlers: llms.txt (a map of the site for AI assistants) and .well-known/security.txt.
// robots.txt is static (public/robots.txt); robotsAllowsEveryone() guards it in the tests.
import { readFileSync } from 'node:fs'
import type { Hub } from '../../src/seo/hubs.ts'
import { CONTACT, LEGAL_PAGES } from '../../src/seo/legal.ts'
import { SITE } from '../../src/seo/jsonld.ts'
import { DATA_SITE } from '../../src/seo/paths.ts'

const link = (label: string, path: string, note = '') => `- [${label}](${SITE}${path})${note ? `: ${note}` : ''}`

export interface LlmsInput {
  /** "7 December 2026" */
  dataDate: string
  hubs: Hub[]
  counts: { films: number; series: number }
  /** Prerendered pages per group, formatted */
  pages: { films: string; series: string; people: string; hubs: string }
}

export function llmsTxt({ dataDate, hubs, counts, pages }: LlmsInput): string {
  const pick = (re: RegExp, n: number) => hubs.filter((h) => re.test(h.path)).slice(0, n).map((h) => link(h.h1, h.path))
  return [
    '# MOVI.GURU',
    '',
    `> MOVI.GURU is a free film and TV catalogue: ${counts.films.toLocaleString('en-US')} films and ${counts.series.toLocaleString('en-US')} TV series with IMDb ratings and vote counts, `
    + 'cast and crew, plot, budget and box office, release dates and certificates, the language versions released in India (original and dubbed), '
    + 'and where each title streams, rents or sells in India, the USA, the UK, Australia, Japan and South Korea. '
    + 'Rankings weight IMDb ratings by the number of votes. Indian-language cinema (Hindi, Telugu, Tamil, Malayalam, Kannada and more) is covered alongside world cinema.',
    '',
    `Sources: ratings and vote counts from IMDb datasets; titles, cast, posters and plots from TMDB; where-to-watch data from JustWatch through TMDB; `
    + `language and country links from Wikidata. Data as of ${dataDate}. A free, non-commercial project by Dhurta.org. Cite pages by their URL.`,
    '',
    '## Key pages',
    '',
    link('Top 250 films', '/top', 'highest-ranked films, weighted by rating and votes'),
    link('Top 250 TV series', '/top/tv'),
    link('TV series', '/tv', 'browse and filter every series'),
    link('Discover films', '/discover', 'filter by genre, decade, language, country, streaming service'),
    link('Film series', '/collections', 'franchises and sagas in release order'),
    ...pick(/^\/language\/[^/]+$/, 12),
    ...pick(/-dubbed$/, 6),
    ...pick(/^\/streaming\/[^/]+-india$/, 10),
    ...pick(/^\/genre\/[^/]+$/, 12),
    '',
    '## URL patterns',
    '',
    `- Film: ${SITE}/movie/MOV-{8-digit TMDB id}, for example ${SITE}/movie/MOV-00726588 (RRR)`,
    `- TV series: ${SITE}/tv/{TMDB id}, for example ${SITE}/tv/1396 (Breaking Bad)`,
    `- Person: ${SITE}/person/{IMDb id}, for example ${SITE}/person/nm1442514`,
    `- Best films by language: ${SITE}/language/{language}; by genre: ${SITE}/genre/{genre}; by genre in a language: ${SITE}/genre/{genre}/{language}`,
    `- Best films by year or decade: ${SITE}/year/{yyyy}, ${SITE}/decade/{yyyy}s; dubbed films: ${SITE}/{language}-dubbed`,
    `- Best titles on a streaming service: ${SITE}/streaming/{service}-{country}; TV lists start with ${SITE}/tv/`,
    `- Search: ${SITE}/search?q={query}`,
    `- Prerendered pages: ${pages.films} films, ${pages.series} series, ${pages.people} people and ${pages.hubs} ranked lists; every other title loads in the browser.`,
    '',
    '## Data',
    '',
    link('Film and TV data API', '/developers', 'how to fetch the JSON files behind the site: addresses, examples and rules; no key, non-commercial use with credit'),
    `- [Dataset manifest](${DATA_SITE}/manifest.json): counts and build date`,
    link('Sitemap index', '/sitemap.xml'),
    '',
    '## Policies',
    '',
    ...LEGAL_PAGES.map((p) => link(p.title, p.path)),
    `- Contact: ${CONTACT}`,
    '',
  ].join('\n')
}

/** RFC 9116 */
export function securityTxt(expiresIso: string): string {
  return [
    `Contact: mailto:${CONTACT}`,
    `Expires: ${expiresIso}`,
    'Preferred-Languages: en',
    `Canonical: ${SITE}/.well-known/security.txt`,
    `Policy: ${SITE}/corrections`,
    '',
  ].join('\n')
}

const MUST_ALLOW = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bingbot']

/** public/robots.txt blocks nothing, names the AI crawlers explicitly, and points at the sitemap index */
export function robotsAllowsEveryone(file = new URL('../../public/robots.txt', import.meta.url)): boolean {
  const txt = readFileSync(file, 'utf8')
  const lines = txt.split(/\r?\n/).map((l) => l.trim())
  const blocks = lines.some((l) => /^Disallow:\s*\S/i.test(l))
  const agents = new Set(lines.filter((l) => /^User-agent:/i.test(l)).map((l) => l.split(':')[1].trim()))
  return !blocks && agents.has('*') && MUST_ALLOW.every((a) => agents.has(a)) && lines.includes(`Sitemap: ${SITE}/sitemap.xml`)
}
