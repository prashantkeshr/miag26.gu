// Static HTML for crawlers and first paint: the same facts, headings and answers the app shows,
// as plain semantic HTML inside #root. The app swaps itself in once it can draw the page (src/app/staticHandoff.ts).
import type { Content, Offer, PersonRecord, SearchIndexEntry, Series } from '../../src/types/index.ts'
import { esc, countryName, formatMoney, formatVotes, genreLabel, languageName } from '../../src/seo/text.ts'
import {
  filmLead, filmSections, hubLinks, languagesAnswer, list, moneyAnswer, personLead, releaseAnswer,
  seriesLead, seriesSections, seriesSpan, type Section,
} from '../../src/seo/facts.ts'
import { browseHref, type Hub } from '../../src/seo/hubs.ts'
import { genreHubPath, languageHubPath, titleHref } from '../../src/seo/paths.ts'
import { API_CREDIT, API_EXAMPLES, API_GROUPS, API_INTRO, API_NOTES, API_RULES, API_TITLE, API_URL } from '../../src/seo/api.ts'
import { LEGAL_PAGES, type LegalPage } from '../../src/seo/legal.ts'
import { SITE } from '../../src/seo/jsonld.ts'

// Styles for this markup live in src/styles/static.css, in the app's CSS bundle that every page already links

export interface PageInput {
  path: string
  title: string
  description: string
  image?: string
  type?: 'website' | 'video.movie' | 'video.tv_show' | 'profile' | 'article'
  jsonLd: object[]
  body: string
  /** Search pages and personal pages: shown to people, kept out of the index */
  noindex?: boolean
  /** 'page': the app page releases it once its data is drawn; 'app': the app shell does, once the index is in */
  handoff: 'page' | 'app'
}

/** <, > and & in JSON-LD become \u escapes, so nothing in the data can close the script */
const ldJson = (x: object[]) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')

const REPLACED_META = /\s*<meta (?:name|property)="(?:description|robots|og:title|og:description|og:image|og:url|og:type|twitter:[a-z:]+)"[^>]*>/g

export function renderPage(shell: string, p: PageInput): string {
  const defaultImage = shell.match(/<meta property="og:image" content="([^"]*)"/)?.[1]
  const image = p.image ?? defaultImage
  const url = `${SITE}${p.path}`
  const t = esc(p.title)
  const d = esc(p.description)
  const head = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}" />`,
    p.noindex ? '' : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:type" content="${p.type ?? 'website'}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    p.jsonLd.length ? `<script type="application/ld+json" id="movi-ld-json">${ldJson(p.jsonLd)}</script>` : '',
  ].filter(Boolean).join('\n    ')
  return shell
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(REPLACED_META, '')
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    // function replacers: a title like "Who the #$&% Is…" must not be read as a $-pattern
    .replace('</head>', () => `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root" data-static="${p.handoff}">${p.body}</div>`)
}

// ─── Shared parts ────────────────────────────────────────────────────────────

const a = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`

function frame(main: string, crumbs: { name: string; href?: string }[] = []): string {
  const trail = crumbs.length
    ? `<nav class="s-crumbs" aria-label="Breadcrumb">${crumbs.map((c) => (c.href ? a(c.href, c.name) : `<span>${esc(c.name)}</span>`)).join(' / ')}</nav>`
    : ''
  return `<header class="s-head"><a class="s-logo" href="/">MOVI<span>.GURU</span></a>`
    + `<nav aria-label="Main">${a('/', 'Home')}${a('/top', 'Top 250')}${a('/tv', 'Series')}${a('/discover', 'Discover')}</nav></header>`
    + `<main class="s-main">${trail}${main}</main>`
    + `<footer class="s-foot"><nav aria-label="Policies">${LEGAL_PAGES.map((p) => a(p.path, p.title)).join('')}</nav>`
    + `<p>Ratings from IMDb; posters, cast and plots from TMDB; where to watch from JustWatch via TMDB. `
    + `Uses the TMDB API but is not endorsed or certified by TMDB. A free, non-commercial project by Dhurta.org.</p></footer>`
}

const section = (heading: string, inner: string, id?: string) =>
  inner ? `<section${id ? ` id="${id}"` : ''}><h2>${esc(heading)}</h2>${inner}</section>` : ''

const ask = (qs: Section[], id: string, fallback: string) => qs.find((q) => q.id === id)?.heading ?? fallback

const runtime = (min?: number | null) => {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}

const poster = (src: string | null | undefined, title: string) =>
  src ? `<img class="s-poster" src="${esc(src.replace('/w500/', '/w342/'))}" alt="${esc(title)} poster" width="342" height="513" decoding="async" fetchpriority="high" />` : ''

const facts = (items: (string | false | null | undefined)[]) => {
  const xs = items.filter((x): x is string => !!x)
  return xs.length ? `<ul class="s-facts">${xs.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''
}

const dl = (rows: [string, string | null | undefined | false][]) => {
  const xs = rows.filter((r): r is [string, string] => !!r[1])
  return xs.length ? `<dl class="s-dl">${xs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''
}

const STREAM = new Set(['subscription', 'free', 'ad_supported'])
const VERB: Record<string, string> = { stream: 'Stream on', rent: 'Rent on', buy: 'Buy on' }

/** "In India: stream on Netflix and Zee5; rent on Apple TV." — India first, then the other countries */
function offersHtml(availability?: Record<string, Offer[]> | null, asOf?: string): string {
  if (!availability) return ''
  const markets = Object.keys(availability).filter((m) => availability[m]?.length)
    .sort((x, y) => (x === 'IN' ? -1 : y === 'IN' ? 1 : countryName(x).localeCompare(countryName(y))))
  const rows = markets.map((m) => {
    const by: Record<string, string[]> = {}
    for (const o of availability[m]) {
      const k = STREAM.has(o.t) ? 'stream' : o.t === 'rent' ? 'rent' : o.t === 'buy' ? 'buy' : ''
      if (k && !(by[k] ??= []).includes(o.p)) by[k].push(o.p)
    }
    const parts = Object.entries(by).map(([k, ps]) => `${VERB[k]} ${esc(list(ps))}`)
    return parts.length ? `<li><strong>${esc(countryName(m))}:</strong> ${parts.join('; ')}.</li>` : ''
  }).filter(Boolean)
  return rows.length ? `<ul class="s-list">${rows.join('')}</ul><p class="s-note">Where-to-watch data from JustWatch through TMDB${asOf ? `, as of ${asOf}` : ''}; check the service for current availability.</p>` : ''
}

function entryLinks(entries: SearchIndexEntry[]): string {
  if (!entries.length) return ''
  return `<ul class="s-cols">${entries.map((e) => `<li>${a(titleHref(e), e.title)}${e.year ? ` (${e.year})` : ''}</li>`).join('')}</ul>`
}

const chips = (links: { href: string; label: string }[]) =>
  links.length ? `<ul class="s-chips">${links.map((l) => `<li>${a(l.href, l.label)}</li>`).join('')}</ul>` : ''

const versions = (x: { releaseLanguages?: Record<string, string[]> | null }) => x.releaseLanguages?.IN ?? []

// ─── Film ────────────────────────────────────────────────────────────────────

export interface BodyContext {
  /** Hub paths that exist, for "Ranked lists with …" */
  hubPaths: Set<string>
  /** "Movies like …" */
  related: SearchIndexEntry[]
  /** When the where-to-watch data was fetched, "7 December 2026" */
  asOf?: string
}

export function filmBody(c: Content, ctx: BodyContext): string {
  const qs = filmSections(c, 'IN')
  const T = c.title
  const cert = c.certifications?.find((x) => x.market === 'IN') ?? c.certifications?.find((x) => x.market === 'US')
  const cast = [...(c.cast ?? [])].sort((x, y) => (x.order ?? 99) - (y.order ?? 99)).slice(0, 15)
  const crew = (role: string) => (c.crew ?? []).filter((x) => x.role === role)
  const people = (xs: { personId: string; name: string }[]) => xs.map((x) => a(`/person/${x.personId}`, x.name)).join(', ')
  const directors = crew('director').length ? people(crew('director')) : c.directors?.length ? esc(list(c.directors)) : ''
  const writers = crew('writer').length ? people(crew('writer')) : c.writers?.length ? esc(list(c.writers)) : ''
  const v = versions(c)
  const languages = languagesAnswer(c)
  const money = moneyAnswer(c)
  const release = releaseAnswer(c, 'IN')

  const hero = `<div class="s-hero">${poster(c.posterPath, T)}<div>`
    + `<h1>${esc(T)}</h1>`
    + (c.originalTitle && c.originalTitle !== T ? `<p class="s-sub">Original title: ${esc(c.originalTitle)}</p>` : '')
    + `<p class="s-lead">${esc(filmLead(c))}</p>`
    + facts([c.year ? String(c.year) : '', runtime(c.runtime), c.languages?.[0] ? esc(languageName(c.languages[0])) : '', cert?.rating ? `Rated ${esc(cert.rating)}` : '',
      c.rating ? `IMDb ${c.rating.toFixed(1)}/10${c.popularity ? ` (${formatVotes(c.popularity)} votes)` : ''}` : ''])
    + (c.genres?.length ? `<p class="s-tags">${c.genres.map((g) => a(genreHubPath(g), genreLabel(g))).join('')}</p>` : '')
    + `</div></div>`

  const castHtml = (cast.length ? `<ul class="s-cols">${cast.map((m) => `<li>${a(`/person/${m.personId}`, m.name)}${m.character ? ` as ${esc(m.character)}` : ''}</li>`).join('')}</ul>` : '')
    + dl([['Directed by', directors], ['Written by', writers], ['Music', people(crew('composer'))], ['Cinematography', people(crew('cinematographer'))]])

  const body = hero
    + section('Storyline', (c.tagline ? `<p class="s-tagline">${esc(c.tagline)}</p>` : '') + (c.overview ? `<p>${esc(c.overview)}</p>` : ''), 'story')
    + section(ask(qs, 'cast', 'Cast and crew'), castHtml, 'cast')
    + section(ask(qs, 'watch', 'Where to watch'), offersHtml(c.availability, ctx.asOf), 'watch')
    + (v.length > 1 && languages ? section(ask(qs, 'languages', 'Languages'), `<p>${esc(languages)}</p>`, 'languages') : '')
    + (money ? section(ask(qs, 'money', 'Budget and box office'), `<p>${esc(money)}</p><p class="s-note">In US dollars, as reported to TMDB.</p>`) : '')
    + (release ? section(ask(qs, 'release', 'Release date'), `<p>${esc(release)}</p>`) : '')
    + section('Details', dl([
      ['Runtime', runtime(c.runtime)],
      ['Budget', c.budget ? formatMoney(c.budget) : ''],
      ['Box office (worldwide)', c.revenue ? formatMoney(c.revenue) : ''],
      [c.languages && c.languages.length > 1 ? 'Spoken languages' : 'Language', c.languages?.map((l) => esc(languageName(l))).join(', ')],
      ['Released in India in', v.length > 1 ? v.map((l, i) => esc(languageName(l)) + (i === 0 ? ' (original)' : '')).join(', ') : ''],
      [c.countries && c.countries.length > 1 ? 'Countries' : 'Country', c.countries?.map((x) => esc(countryName(x))).join(', ')],
      ['Production companies', c.productionCompanies?.length ? esc(c.productionCompanies.join(', ')) : ''],
      ['Also known as', c.alternativeTitles?.length ? esc(c.alternativeTitles.slice(0, 6).join(', ')) : ''],
    ]), 'details')
    + section(ask(qs, 'similar', 'More like this'), entryLinks(ctx.related), 'more')
    + section(`Ranked lists with ${T}`, chips(hubLinks(c, ctx.hubPaths)))

  return frame(`<article>${body}</article>`, [{ name: 'Home', href: '/' }, { name: 'Movies', href: '/discover' }, { name: T }])
}

// ─── Series ──────────────────────────────────────────────────────────────────

export function seriesBody(s: Series, ctx: BodyContext): string {
  const qs = seriesSections(s, 'IN')
  const T = s.title
  const span = seriesSpan(s)
  const creators = (s.crew ?? []).filter((x) => x.job === 'Creator')
  const v = versions(s)
  const languages = languagesAnswer(s)
  const seasons = (s.seasons ?? []).filter((x) => x.number > 0)

  const hero = `<div class="s-hero">${poster(s.posterPath, T)}<div>`
    + `<h1>${esc(T)}</h1>`
    + (s.originalTitle && s.originalTitle !== T ? `<p class="s-sub">Original title: ${esc(s.originalTitle)}</p>` : '')
    + `<p class="s-lead">${esc(seriesLead(s))}</p>`
    + facts([span, s.seasonCount ? `${s.seasonCount} ${s.seasonCount === 1 ? 'season' : 'seasons'}` : '', s.episodeCount ? `${s.episodeCount} episode${s.episodeCount === 1 ? '' : 's'}` : '',
      s.language ? esc(languageName(s.language)) : '', s.rating ? `IMDb ${s.rating.toFixed(1)}/10${s.votes ? ` (${formatVotes(s.votes)} votes)` : ''}` : ''])
    + (s.genres?.length ? `<p class="s-tags">${s.genres.map((g) => a(genreHubPath(g, 'tv'), genreLabel(g))).join('')}</p>` : '')
    + `</div></div>`

  const seasonList = seasons.length
    ? `<ol class="s-list">${seasons.map((x) => `<li>${esc(x.name || `Season ${x.number}`)}${x.airDate ? ` (${x.airDate.slice(0, 4)})` : ''}: ${x.episodes} episode${x.episodes === 1 ? '' : 's'}</li>`).join('')}</ol>`
    : ''
  const cast = (s.cast ?? []).slice(0, 15)
  const castHtml = (cast.length ? `<ul class="s-cols">${cast.map((m) => `<li>${a(`/person/${m.personId}`, m.name)}${m.character ? ` as ${esc(m.character)}` : ''}</li>`).join('')}</ul>` : '')
    + dl([['Created by', creators.map((x) => a(`/person/${x.personId}`, x.name)).join(', ')]])
  const watch = (v.length > 1 && languages ? `<h3>${esc(ask(qs, 'languages', 'Languages'))}</h3><p>${esc(languages)}</p>` : '') + offersHtml(s.availability, ctx.asOf)

  const body = hero
    + section('Storyline', (s.tagline ? `<p class="s-tagline">${esc(s.tagline)}</p>` : '') + (s.overview ? `<p>${esc(s.overview)}</p>` : ''), 'story')
    + section(ask(qs, 'seasons', 'Episodes'), seasonList, 'episodes')
    + section(ask(qs, 'cast', 'Cast and crew'), castHtml, 'cast')
    + section(ask(qs, 'watch', 'Where to watch'), watch, 'watch')
    + section('Details', dl([
      ['Network', s.networks?.length ? esc(list(s.networks.map((n) => n.name))) : ''],
      ['Episode runtime', s.runtime ? `${runtime(s.runtime)} each` : ''],
      ['Language', s.language ? esc(languageName(s.language)) : ''],
      ['Country', s.countries?.length ? s.countries.map((x) => esc(countryName(x))).join(', ') : ''],
      ['Status', s.status ? esc(s.status) : ''],
    ]), 'details')
    + section('More series like this', entryLinks(ctx.related), 'more')
    + section(`Ranked lists with ${T}`, chips([
      ...(s.language ? [{ href: languageHubPath(s.language, 'tv'), label: `Best ${languageName(s.language)} TV series` }] : []),
      ...(s.genres ?? []).map((g) => ({ href: genreHubPath(g, 'tv'), label: `Best ${genreLabel(g).toLowerCase()} TV series` })),
    ].filter((l) => ctx.hubPaths.has(l.href))))

  return frame(`<article>${body}</article>`, [{ name: 'Home', href: '/' }, { name: 'TV series', href: '/tv' }, { name: T }])
}

// ─── Person ──────────────────────────────────────────────────────────────────

export interface PersonCredit { entry: SearchIndexEntry; role: string; character?: string | null }

const ROLE: Record<string, string> = {
  actor: 'Actor', director: 'Director', writer: 'Writer', composer: 'Music', cinematographer: 'Cinematography',
  producer: 'Producer', editor: 'Editor', cast: 'Actor', creator: 'Creator',
}

export function personBody(p: PersonRecord, ctx: { knownFor: SearchIndexEntry[]; credits: PersonCredit[]; bio?: string | null }): string {
  const years = p.born ? `Born ${p.born}${p.died ? `, died ${p.died}` : ''}` : ''
  const rows = [...ctx.credits].sort((x, y) => (y.entry.year ?? 0) - (x.entry.year ?? 0))
  const filmography = rows.length
    ? `<ul class="s-list">${rows.map((c) => `<li>${a(titleHref(c.entry), c.entry.title)}${c.entry.year ? ` (${c.entry.year})` : ''}, ${esc(ROLE[c.role] ?? c.role)}${c.character ? ` as ${esc(c.character)}` : ''}</li>`).join('')}</ul>`
    : ''
  const body = `<div class="s-hero">${p.photo ? `<img class="s-poster" src="https://image.tmdb.org/t/p/w342${esc(p.photo)}" alt="${esc(p.name)}" width="342" height="513" decoding="async" />` : ''}<div>`
    + `<h1>${esc(p.name)}</h1>`
    + (ctx.knownFor.length ? `<p class="s-lead">${esc(personLead(p, ctx.knownFor))}</p>` : '')
    + facts([years])
    + `</div></div>`
    + section('Biography', ctx.bio ? `<p>${esc(ctx.bio)}</p>` : '')
    + section('Known for', entryLinks(ctx.knownFor.slice(0, 8)))
    + section('Filmography', filmography)
  return frame(`<article>${body}</article>`, [{ name: 'Home', href: '/' }, { name: p.name }])
}

// ─── Hubs, policies, app pages ───────────────────────────────────────────────

export function hubBody(hub: Hub, entries: SearchIndexEntry[], related: Hub[]): string {
  const items = entries.map((e, i) => `<li value="${i + 1}">${a(titleHref(e), e.title)}${e.year ? ` (${e.year})` : ''}`
    + `${e.rating ? `, IMDb ${e.rating.toFixed(1)}/10${e.popularity ? ` from ${formatVotes(e.popularity)} votes` : ''}` : ''}</li>`).join('')
  const body = `<h1>${esc(hub.h1)}</h1><p class="s-lead">${esc(hub.intro)}</p>`
    + `<ol class="s-rank">${items}</ol>`
    + `<p>${a(browseHref(hub), 'See every title and filter')}</p>`
    + section('Related lists', chips(related.map((r) => ({ href: r.path, label: r.h1 }))))
  return frame(body, [{ name: 'Home', href: '/' }, { name: hub.h1 }])
}

export function legalBody(page: LegalPage): string {
  const updated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${page.updated}T00:00:00Z`))
  const sections = page.sections.map((s) => `<section><h2>${esc(s.heading)}</h2>${s.paragraphs.map((x) => `<p>${esc(x)}</p>`).join('')}`
    + (s.list?.length ? `<ul class="s-list">${s.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') + `</section>`).join('')
  return frame(`<article><h1>${esc(page.title)}</h1><p class="s-note">Last updated ${updated}</p>${sections}</article>`,
    [{ name: 'Home', href: '/' }, { name: page.title }])
}

/** Home, Top 250, Discover…: a heading, what the page is for, and links into the ranked lists */
export function appPageBody(h1: string, intro: string, links: { href: string; label: string }[]): string {
  return frame(`<h1>${esc(h1)}</h1><p class="s-lead">${esc(intro)}</p>${section('Ranked lists', chips(links))}`)
}

/** The API guide, whole: people and crawlers can read it before (or without) the app */
export function apiBody(): string {
  const groups = API_GROUPS.map((g) => `<h3>${esc(g.title)}</h3><p>${esc(g.intro)}</p><dl class="s-api">${g.endpoints.map((e) =>
    `<div><dt><a href="${API_URL}/${esc(e.example)}"><code>/${esc(e.path)}</code></a></dt><dd>${esc(e.desc)}${e.columns ? `<br><span class="s-note">Columns: ${esc(e.columns.join(', '))}.</span>` : ''}</dd></div>`).join('')}</dl>`).join('')
  const pre = (code: string) => `<pre class="s-code"><code>${esc(code)}</code></pre>`
  return frame(`<article><h1>${esc(API_TITLE)}</h1><p class="s-lead">${esc(API_INTRO)}</p><p>Every address starts with <code>${API_URL}</code>.</p>`
    + section('Get started', API_EXAMPLES.map((e) => `<h3>${esc(e.label)}</h3>${pre(e.code)}`).join(''), 'start')
    + section('Files', groups, 'files')
    + section('Reading the data', `<dl class="s-dl">${API_NOTES.map((n) => `<div><dt>${esc(n.term)}</dt><dd>${esc(n.text)}</dd></div>`).join('')}</dl>`, 'reading')
    + section('Rules of use', `<ul class="s-list">${API_RULES.map((r) => `<li>${esc(r)}</li>`).join('')}</ul><h3>Credit line</h3>${pre(API_CREDIT)}<p>${a('/sources', 'Sources and attribution')} has the terms each source sets.</p>`, 'rules')
    + `</article>`, [{ name: 'Home', href: '/' }, { name: API_TITLE }])
}

/** A film series: every part in release order */
export function collectionBody(name: string, parts: SearchIndexEntry[]): string {
  const items = parts.map((e) => `<li>${a(titleHref(e), e.title)}${e.year ? ` (${e.year})` : ''}${e.rating ? `, IMDb ${e.rating.toFixed(1)}/10` : ''}</li>`).join('')
  return frame(`<h1>${esc(name)}: every film in order</h1><p class="s-lead">${esc(`All ${parts.length} ${name} films in release order, with ratings.`)}</p><ol class="s-rank">${items}</ol>`,
    [{ name: 'Home', href: '/' }, { name: 'Film series', href: '/collections' }, { name }])
}
