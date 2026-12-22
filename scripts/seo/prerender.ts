// Post-build: write a real HTML page for each route worth indexing, inside a size budget, then the sitemaps.
// GitHub Pages serves /movie/X from movie/X.html with HTTP 200; everything else falls back to 404.html (the app).
// Run: node scripts/seo/prerender.ts  (Node 24 runs TypeScript directly)
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { SearchIndexEntry } from '../../src/types/index.ts'
import { buildHubs, hubEntries, hubIds, type Hub } from '../../src/seo/hubs.ts'
import { relatedFrom } from '../../src/seo/rank.ts'
import { filmMeta, hubMeta, pageMeta, personMeta, seriesMeta } from '../../src/seo/meta.ts'
import { breadcrumbLd, itemListLd, movieLd, personLd, seriesLd, siteLd } from '../../src/seo/jsonld.ts'
import { LEGAL_PAGES } from '../../src/seo/legal.ts'
import { titleHref } from '../../src/seo/paths.ts'
import { Budget, dirSize } from './budget.ts'
import { allPeople, loadSiteIndex, readers } from './data.ts'
import {
  apiBody, appPageBody, collectionBody, filmBody, hubBody, legalBody, personBody, renderPage, seriesBody,
  type PageInput, type PersonCredit,
} from './html.ts'
import { API_INTRO, API_PATH, API_TITLE } from '../../src/seo/api.ts'
import { writeSitemaps } from './sitemaps.ts'
import { listedFirst } from './order.ts'
import { llmsTxt, securityTxt } from './crawl.ts'

const DIST = 'dist'
// The JSON is served by its own site (data.movi.guru), so it is read from public/ and kept out of dist/
const DATA = join('public', 'data')
const LIMIT = 960_000_000
const MAX_COLLECTIONS = 600
const RELATED = 18 // the app's "More like this" rail shows 18
/** Titles ranked this high in any list get their page before more-voted titles that no list shows */
const LISTED_FILMS = 30
const LISTED_SERIES = 50
/** Share of the space left after the fixed pages and hubs; a group's unspent share passes to the next */
const SHARES = { films: 0.62, series: 0.22, collections: 0.03, people: 0.13 }
/** Kept free for folder copies, sitemaps, llms.txt and security.txt, which are written last */
const RESERVE = 12_000_000 // ~100,000 URLs make about 8.5 MB of sitemaps

const started = Date.now()
const shell = readFileSync(join(DIST, 'index.html'), 'utf8')
const site = loadSiteIndex(DATA)
const read = readers(DATA)
const manifest = existsSync(join(DATA, 'manifest.json')) ? JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')) : {}
const dataDate: string = (manifest.generatedAt ?? new Date().toISOString()).slice(0, 10)
const asOf = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${dataDate}T00:00:00Z`))

// The shell itself is the SPA fallback; keep a pristine copy before index.html is replaced by the home page
writeFileSync(join(DIST, '404.html'), shell)
rmSync(join(DIST, 'data'), { recursive: true, force: true })
const budget = new Budget(LIMIT, dirSize(DIST))
const written: Record<string, string[]> = {}

function fileFor(path: string) {
  return join(DIST, path === '/' ? 'index.html' : `${path.slice(1)}.html`)
}

/** Write one page if it fits the group's allowance; false when it doesn't (the group stops there) */
function write(group: string, p: PageInput, sitemap = true, allowance = Infinity): boolean {
  const html = renderPage(shell, p)
  const bytes = Buffer.byteLength(html)
  if (!budget.fits(bytes) || groupBytes(group) + bytes > allowance) return false
  const file = fileFor(p.path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html)
  budget.add(group, bytes)
  bytesBy.set(group, groupBytes(group) + bytes)
  if (sitemap) (written[group] ??= []).push(p.path)
  return true
}
const bytesBy = new Map<string, number>()
const groupBytes = (g: string) => bytesBy.get(g) ?? 0
const crumbs = (...xs: [string, string][]) => breadcrumbLd([{ name: 'Home', url: '/' }, ...xs.map(([name, url]) => ({ name, url }))])

// ─── Hubs (built first: home and film pages link to them) ────────────────────
const hubs = buildHubs({ films: site.films, series: site.series, streaming: site.streaming, currentYear: new Date().getFullYear() })
const hubByPath = new Map(hubs.map((h) => [h.path, h]))
const hubPaths = new Set(hubByPath.keys())
const hubLinksFor = (pred: (h: Hub) => boolean, n = 40) => hubs.filter(pred).slice(0, n).map((h) => ({ href: h.path, label: h.h1 }))

// ─── Fixed pages: home, app sections, policies ────────────────────────────────
const homeTitle = shell.match(/<title>([^<]*)<\/title>/)?.[1] ?? 'MOVI.GURU'
const homeDesc = shell.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''
const featured = hubLinksFor((h) => /^\/(language|streaming|genre)\/[^/]+$/.test(h.path) || /-dubbed$/.test(h.path), 60)
write('pages', {
  path: '/', title: homeTitle, description: homeDesc, jsonLd: siteLd(), handoff: 'app',
  body: appPageBody('Ratings, rankings and where to watch', 'Find any film or series: ratings, cast, budget and box office, language versions, and where it streams in India and five other countries.', featured),
})
const APP_PAGES: [string, string, string, ((h: Hub) => boolean)?][] = [
  ['/top', 'Top 250 films', 'The highest-ranked films on MOVI.GURU, weighted by rating and number of votes.', (h) => h.path.startsWith('/decade/')],
  ['/top/tv', 'Top 250 TV series', 'The highest-ranked TV series on MOVI.GURU, weighted by rating and number of votes.', (h) => h.path.startsWith('/tv/')],
  ['/tv', 'TV series', 'Browse 10,000 TV series by genre, decade, country and streaming service, with episode guides and ratings.', (h) => h.path.startsWith('/tv/')],
  ['/discover', 'Discover films', 'Filter 50,000 films by genre, decade, language, mood and rating.', (h) => /^\/(genre|language)\/[^/]+$/.test(h.path)],
  ['/collections', 'Film series', 'Trilogies, sagas and franchises, every part in release order.'],
]
for (const [path, h1, intro, pick] of APP_PAGES) {
  const m = pageMeta(h1, intro)
  write('pages', { path, ...m, jsonLd: [crumbs([h1, path])], handoff: 'app', body: appPageBody(h1, intro, pick ? hubLinksFor(pick) : []) })
}
write('pages', { path: API_PATH, ...pageMeta(API_TITLE, API_INTRO), type: 'article', jsonLd: [crumbs([API_TITLE, API_PATH])], handoff: 'page', body: apiBody() })
for (const [path, h1, intro] of [['/watchlist', 'Your watchlist', 'Films and series you saved on this device.'], ['/search', 'Search', 'Search 50,000 films, 10,000 series and 20,000 people.']]) {
  write('pages', { path, ...pageMeta(h1, intro), jsonLd: [], handoff: 'app', noindex: true, body: appPageBody(h1, intro, []) }, false)
}
for (const lp of LEGAL_PAGES) {
  write('pages', { path: lp.path, ...pageMeta(lp.title, lp.description), type: 'article', jsonLd: [crumbs([lp.title, lp.path])], handoff: 'page', body: legalBody(lp) })
}

// ─── Hub pages: ranked now, written last ─────────────────────────────────────
// Titles near the top of a list get their static page first, and a list's ItemList names only titles that have
// one (the visible list keeps all 100: the app draws any title). Space for the lists is set aside up front.
const hubViews = hubs.map((hub) => ({
  hub,
  entries: hubEntries(hub, hub.filter.kind === 'tv' ? site.series : site.films, hubIds(hub, site.streaming)),
  related: hub.related.map((p) => hubByPath.get(p)).filter((h): h is Hub => !!h),
}))
const bestRank = new Map<string, number>()
for (const v of hubViews) v.entries.forEach((e, i) => bestRank.set(e.id, Math.min(bestRank.get(e.id) ?? Infinity, i + 1)))
const hubPage = (v: (typeof hubViews)[number], hasPage: (e: SearchIndexEntry) => boolean): PageInput => ({
  path: v.hub.path, ...hubMeta(v.hub), handoff: 'page', image: v.entries[0]?.posterPath, body: hubBody(v.hub, v.entries, v.related),
  jsonLd: [itemListLd(v.entries.filter(hasPage), titleHref), crumbs([v.hub.h1, v.hub.path])],
})
const hubBytes = hubViews.reduce((n, v) => n + Buffer.byteLength(renderPage(shell, hubPage(v, () => true))), 0)

// ─── Titles and people, each group within its share of what is left ──────────
const left = LIMIT - RESERVE - hubBytes - budget.total
let carry = 0
function allowanceFor(group: keyof typeof SHARES) {
  const a = Math.floor(left * SHARES[group]) + carry
  return { a, done: () => { carry = Math.max(0, a - groupBytes(group)) } }
}

const filmsWithPoster = site.films.filter((e) => e.posterPath)
const seriesWithPoster = site.series.filter((e) => e.posterPath)
const entryById = new Map([...site.films, ...site.series].map((e) => [e.id, e]))

{
  const { a, done } = allowanceFor('films')
  for (const e of listedFirst(site.films, bestRank, LISTED_FILMS)) {
    const c = read.film(e.id)
    if (!c) continue
    const ok = write('films', {
      path: `/movie/${c.id}`, ...filmMeta(c), image: c.posterPath, type: 'video.movie',
      jsonLd: [movieLd(c), crumbs(['Movies', '/discover'], [c.title, `/movie/${c.id}`])], handoff: 'page',
      body: filmBody(c, { hubPaths, related: relatedFrom(filmsWithPoster, c, RELATED), asOf }),
    }, true, a)
    if (!ok) break
  }
  done()
}

{
  const { a, done } = allowanceFor('series')
  for (const e of listedFirst(site.series, bestRank, LISTED_SERIES)) {
    const s = read.series(e.id)
    if (!s) continue
    const ok = write('series', {
      path: `/tv/${s.tmdbId}`, ...seriesMeta(s), image: s.posterPath ?? undefined, type: 'video.tv_show',
      jsonLd: [seriesLd(s), crumbs(['TV series', '/tv'], [s.title, `/tv/${s.tmdbId}`])], handoff: 'page',
      body: seriesBody(s, { hubPaths, related: relatedFrom(seriesWithPoster, { id: s.id, genres: s.genres, year: s.startYear ?? 0 }, RELATED), asOf }),
    }, true, a)
    if (!ok) break
  }
  done()
}

{
  const { a, done } = allowanceFor('collections')
  const filmPages = new Set(written.films ?? [])
  for (const col of site.collections.slice(0, MAX_COLLECTIONS)) {
    const parts = col.parts.map((id) => entryById.get(id)).filter((x): x is SearchIndexEntry => !!x)
    if (!parts.length) continue
    const name = col.name.replace(/\s+Collection$/i, '')
    const ok = write('collections', {
      path: `/collection/${col.id}`, ...pageMeta(`${name}: every film in order`, `All ${parts.length} ${name} films in release order, with ratings and where to watch.`),
      image: parts[0].posterPath, jsonLd: [itemListLd(parts.filter((e) => filmPages.has(titleHref(e))), titleHref), crumbs(['Film series', '/collections'], [name, `/collection/${col.id}`])],
      handoff: 'app', body: collectionBody(name, parts),
    }, true, a)
    if (!ok) break
  }
  done()
}

{
  const { a } = allowanceFor('people')
  for (const p of allPeople(DATA)) {
    const credits: PersonCredit[] = []
    for (const [id, role, character] of p.credits) {
      const entry = entryById.get(id)
      if (entry) credits.push({ entry, role, character })
    }
    for (const [tid, role, character] of read.personSeries(p.id)?.credits ?? []) {
      const entry = entryById.get(`TV-${tid}`)
      if (entry) credits.push({ entry, role, character: role === 'cast' ? character : null })
    }
    if (!credits.length) continue
    const seen = new Set<string>()
    const knownFor = credits.map((c) => c.entry).sort((x, y) => (y.popularity ?? 0) - (x.popularity ?? 0))
      .filter((e) => !seen.has(e.id) && !!seen.add(e.id)).slice(0, 16)
    const ok = write('people', {
      path: `/person/${p.id}`, ...personMeta(p, knownFor), type: 'profile',
      image: p.photo ? `https://image.tmdb.org/t/p/h632${p.photo}` : undefined,
      jsonLd: [personLd(p), crumbs([p.name, `/person/${p.id}`])], handoff: 'page',
      body: personBody(p, { knownFor, credits, bio: read.bio(p.id) }),
    }, true, a)
    if (!ok) break
  }
}

// ─── The lists, with JSON-LD naming only titles that got a page ───────────────
{
  const pages = new Set([...(written.films ?? []), ...(written.series ?? [])])
  for (const v of hubViews) write('hubs', hubPage(v, (e) => pages.has(titleHref(e))))
}

// ─── A page whose path is also a folder (/tv and /tv/1399, /genre/action and /genre/action/telugu):
// put the same page at folder/index.html too, so /tv/ works as well as /tv
for (const paths of Object.values(written)) {
  for (const u of paths) {
    const dir = join(DIST, u.slice(1))
    if (u === '/' || !existsSync(dir) || !statSync(dir).isDirectory()) continue
    const src = `${dir}.html`
    copyFileSync(src, join(dir, 'index.html'))
    budget.add('folder copies', statSync(src).size)
  }
}

const files = writeSitemaps(DIST, written, dataDate)
for (const f of ['sitemap.xml', ...files]) budget.add('sitemaps', statSync(join(DIST, f)).size)

// ─── Crawl files ────────────────────────────────────────────────────────────────
const count = (g: string) => (written[g]?.length ?? 0).toLocaleString('en-US')
const llms = llmsTxt({ dataDate: asOf, hubs, counts: { films: site.films.length, series: site.series.length }, pages: { films: count('films'), series: count('series'), people: count('people'), hubs: count('hubs') } })
writeFileSync(join(DIST, 'llms.txt'), llms)
budget.add('crawl files', Buffer.byteLength(llms))
mkdirSync(join(DIST, '.well-known'), { recursive: true })
const expires = new Date(Date.now() + 365 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
const security = securityTxt(expires)
writeFileSync(join(DIST, '.well-known', 'security.txt'), security)
budget.add('crawl files', Buffer.byteLength(security))
// The data build these pages were written from; the deploy compares it with the latest data
const version = `${manifest.generatedAt ?? ''}\n`
writeFileSync(join(DIST, 'data-version.txt'), version)
budget.add('crawl files', Buffer.byteLength(version))
console.log(`prerender: ${Object.values(written).reduce((n, x) => n + x.length, 0)} indexable pages in ${((Date.now() - started) / 1000).toFixed(1)} s`)
console.log(budget.report())
console.log(`  sitemaps: sitemap.xml → ${files.join(', ')}`)
if (budget.total > LIMIT) {
  console.error(`prerender: site is ${budget.total} bytes, over the ${LIMIT} budget`)
  process.exit(1)
}
