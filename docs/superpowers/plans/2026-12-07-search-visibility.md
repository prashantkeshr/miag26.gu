# Search Visibility, AI Indexing and Governance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every important MOVI.GURU page readable without JavaScript, answer the questions people search, carry correct structured data, add hub pages and governance pages, and harden the site for corporate devices — all within GitHub Pages' 1 GB limit.

**Architecture:** A new pure-TypeScript module set `src/seo/` (no DOM, no React, no app state) builds facts, titles, descriptions, JSON-LD, hub lists and legal text from data records. The React app and a rewritten Node prerender (`scripts/seo/`, run with Node 24's native TypeScript) both call it, so the static HTML and the app can't disagree. A static-handoff step keeps the prerendered page on screen until the app can draw the same route.

**Tech Stack:** React 19, Vite 8, TypeScript 6 (erasable syntax), Node 24 (`node --test`, native type stripping), Tailwind v4, GitHub Pages + Actions, Fontsource.

**Spec:** `docs/superpowers/specs/2026-12-07-search-visibility-design.md`

## Global Constraints

- Whole published `dist/` ≤ **960,000,000 bytes** (real bytes, `du -b`), checked in CI before upload.
- No `aggregateRating` anywhere; no `FAQPage` markup. Ratings appear as text: "rated {r}/10 on IMDb from {votes} votes".
- Never claim what the data doesn't hold: omit a section when its data is missing (never write "not available in Hindi").
- Static HTML must not say more than the app shows for the same URL.
- No third-party request before a user action; no cookies; no analytics; fonts self-hosted.
- Wording: "where to watch", "streaming", never "watch free", "download", "full movie".
- Contact everywhere: **contact@dhurta.org**. Operator: **Dhurta.org**, Indian law (DPDP Act 2023, IT Rules 2021). Non-commercial. Grievance Officer named by role; acknowledgement within 24 hours, resolution within 15 days.
- `src/seo/*` imports only types from `@/types` and other `src/seo` files, using relative paths with `.ts` extensions (Node runs them directly).
- Keep URLs: `/movie/MOV-xxxxxxxx`, `/tv/{tmdbId}`, `/person/{id}`, `/collection/{id}`.
- Commits as Prashant Keshri <prashantkeshr@gmail.com> via `git -c user.name=… -c user.email=…`, no Co-Authored-By. Never commit `data-builder/config/settings.json`.

## Review Focus

1. A title with missing fields (no director, no cast, no year, no poster, no availability) — the lead sentence, meta and JSON-LD must stay grammatical and valid, with no "undefined", "null", "NaN" or empty `[]` properties. Test in Task 2.
2. Text with HTML/JSON-breaking characters (`<`, `&`, `"`, `</script>`, Devanagari, emoji) in titles, plots, character names — escaped in HTML, safe inside `<script type="application/ld+json">`. Test in Task 7.
3. A visitor opens a prerendered URL, the app fails to load (data 404, JS error) — the static page must stay on screen, not turn blank. Test in Task 6.
4. A hub with fewer than 20 titles, or a provider/language with an odd name (`Disney+ Hotstar`, `Apple TV+`, `ZEE5`) — slug is stable and URL-safe, thin hubs are not generated, the app and the static page list the same 100 titles in the same order. Test in Task 3.
5. Budget exhaustion mid-group — generation stops cleanly, sitemaps list only pages that exist, the build log states counts per group. Test in Task 7.

---

### Task 1: Node 24 test harness and shared pure helpers

**Files:**
- Modify: `package.json` (scripts), `.github/workflows/deploy.yml` (`node-version: '24'`)
- Create: `src/seo/text.ts`, `src/seo/rank.ts`, `src/seo/text.test.ts`, `src/seo/rank.test.ts`
- Modify: `src/services/catalog.ts` (delegate to the moved functions; keep its exports)

**Interfaces:**
- Produces (`src/seo/text.ts`): `esc(s: string): string` (HTML-escape `& < > "`), `clip(s: string, n?: number): string` (default 155, cut on a word, append `…`), `languageName(code: string): string`, `countryName(code: string): string`, `genreLabel(g: string): string`, `GENRE_ORDER: string[]`, `formatMoney(usd?: number | null): string`, `formatVotes(n?: number): string` ("228K", "1.2M"), `isoDuration(min?: number): string | undefined` ("PT3H7M"), `slugify(s: string): string` (lowercase ASCII, `+`→`plus`, non-alphanumerics → `-`, trimmed).
- Produces (`src/seo/rank.ts`): `weightedScore(rating: number, votes: number, mean: number, m?: number): number` (m default 25000; same formula as `catalog.weighted`), `meanRating(pool: { rating?: number }[]): number`, `relatedFrom(pool: SearchIndexEntry[], content: Pick<Content,'id'|'genres'|'year'>, limit?: number): SearchIndexEntry[]` (body moved verbatim from `catalog.related`).

- [ ] **Step 1:** Add scripts: `"test": "node --test \"src/seo/**/*.test.ts\" \"scripts/seo/**/*.test.ts\""`, and change `build` to `tsc -b && vite build && node scripts/seo/prerender.ts` (prerender.ts arrives in Task 7; until then keep the old `node scripts/prerender.mjs` and switch in Task 7). Set CI Node to 24.
- [ ] **Step 2: Write failing tests** `text.test.ts`: `esc('<a href="x">&</a>')` → `'&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;'`; `clip('a '.repeat(100), 20).length <= 20` and ends with `…`; `languageName('te') === 'Telugu'`, `languageName('yue') === 'Cantonese'`; `formatMoney(69_000_000) === '$69 million'`; `formatVotes(228_000) === '228K'`; `isoDuration(187) === 'PT3H7M'`, `isoDuration(undefined) === undefined`; `slugify('Disney+ Hotstar') === 'disney-plus-hotstar'`, `slugify('ZEE5') === 'zee5'`, `slugify('Apple TV+') === 'apple-tv-plus'`. `rank.test.ts`: `weightedScore(8, 0, 6.5) === 6.5`; `weightedScore(9, 1e9, 6.5) ≈ 9` (to 3 decimals); `relatedFrom` excludes the film itself and films without shared genres.
- [ ] **Step 3:** Run `npm test` → FAIL (modules missing).
- [ ] **Step 4:** Implement both files (move `LANGUAGE_NAMES`, `languageName`, `GENRE_ORDER`, `GENRE_LABEL`, `genreLabel`, `countryName`, `formatMoney`, `formatVotes` bodies from `catalog.ts`); make `catalog.ts` import and re-export them, and implement `weighted`/`related` via `weightedScore`/`relatedFrom`.
- [ ] **Step 5:** `npm test` → PASS; `npx tsc -b` → exit 0; preview `/movie/MOV-00726588` still shows "Movies like this".
- [ ] **Step 6: Commit** `seo: shared pure helpers, Node 24 test harness`.

### Task 2: Facts, page meta and JSON-LD

**Files:**
- Create: `src/seo/facts.ts`, `src/seo/meta.ts`, `src/seo/jsonld.ts`, and a `.test.ts` beside each

**Interfaces:**
- Consumes: Task 1 helpers; types `Content`, `Series`, `PersonRecord`, `SearchIndexEntry`, `Offer` from `@/types`.
- Produces (`facts.ts`):
  - `type Section = { id: 'watch' | 'languages' | 'cast' | 'money' | 'release' | 'similar'; heading: string }`
  - `filmLead(c: Content): string` — "{Title} is a {year} {Language} {genre1 and genre2} film directed by {Director}, starring {A}, {B} and {C}. It is rated {r}/10 on IMDb from {votes} votes." Clauses drop out when their data is missing.
  - `filmSections(c: Content, market?: string): Section[]` — headings exactly: `Where to watch {T} online in {Country}` (market default `IN` → "India"), `Is {T} available in Hindi?` (only when `releaseLanguages.IN` has `hi` or original language is `hi`; when the original is Hindi use `Which languages is {T} available in?`), `{T} cast and crew`, `{T} budget and box office collection` (only with budget or revenue), `{T} release date`, `Movies like {T}`.
  - `languagesAnswer(c: Content | Series): string | null` — "Yes. {T} was released in India in Telugu (original), Hindi, Tamil, Kannada and Malayalam." / null.
  - `moneyAnswer(c: Content): string | null` — "{T} was made on a reported budget of $69 million and earned $167 million worldwide (2.4× its budget)."
  - `seriesLead(s: Series): string`, `seriesSections(s: Series, market?: string): Section[]` (watch, languages, cast, seasons: `{T} seasons and episodes`).
  - `personLead(p: PersonRecord, knownFor: SearchIndexEntry[]): string` — "{Name} is known for {A} ({y}), {B} ({y}) and {C} ({y})."
  - `hubLinks(c: Content): { href: string; label: string }[]` — language hub, each genre hub, year hub, streaming hubs for the film's IN providers that have a hub (takes `hubSlugs: Set<string>` as second param).
- Produces (`meta.ts`): `filmMeta(c: Content): { title: string; description: string }`, `seriesMeta(s: Series)`, `personMeta(p: PersonRecord, knownFor: SearchIndexEntry[])`, `hubMeta(h: Hub)`, `pageMeta(title: string, description: string)`. Film title: `{T} ({year}) – {parts} | MOVI.GURU` with parts in order `Cast`, `Where to Watch`, `Hindi` (only when `languagesAnswer` is non-null and original ≠ `hi`), `Box Office` (only with revenue); drop parts from the end while length > 65; with none left `{T} ({year}) | MOVI.GURU`. Description ≤ 155 via `clip`: "{year} {Language} {genres} film by {Director}. Streaming on {P1} and {P2} in India. {Available in Hindi, Tamil…}. IMDb {r}/10. Cast, budget and box office."
- Produces (`jsonld.ts`): `movieLd(c)`, `seriesLd(s)`, `personLd(p, knownFor)`, `itemListLd(entries: SearchIndexEntry[], hrefOf: (e) => string)` (`ItemList` of `ListItem{position, url}`), `breadcrumbLd(items: {name: string; url: string}[])`, `siteLd()` (`Organization` name MOVI.GURU, url, `parentOrganization` Dhurta.org, `email` contact@dhurta.org; plus `WebSite`). All return plain objects with no `undefined`/`null`/empty-array values (strip them), absolute URLs on `https://movi.guru`. `movieLd` fields per spec (name, alternateName ≤ 6, datePublished = `releaseDate` or year, director, actor ≤ 10, genre labels, duration via `isoDuration`, image, description, inLanguage, countryOfOrigin, productionCompany, contentRating = IN certificate, trailer `VideoObject` {name, embedUrl `https://www.youtube-nocookie.com/embed/{key}`, thumbnailUrl `https://i.ytimg.com/vi/{key}/hqdefault.jpg`, uploadDate = releaseDate or `{year}-01-01`} when a YouTube key exists, sameAs IMDb/Wikidata/TMDB URLs).

- [ ] **Step 1: Write failing tests** with a full RRR-like fixture and a bare fixture (`{id, title, year}` only):
  - `filmLead(rrr)` equals `'RRR is a 2022 Telugu action and drama film directed by S.S. Rajamouli, starring N.T. Rama Rao Jr., Ram Charan and Ajay Devgn. It is rated 7.8/10 on IMDb from 228K votes.'` (fixture values chosen to match).
  - `filmLead(bare)` contains no `undefined|null|NaN` and ends with `.`.
  - `filmSections(bare).map(s => s.id)` equals `['release']` only when it has a year; `filmSections(rrr)` contains `languages` with heading `Is RRR available in Hindi?`.
  - `filmMeta(rrr).title.length <= 65` and starts with `RRR (2022) – Cast`; a 70-char title falls back to `{T} ({year}) | MOVI.GURU`.
  - `JSON.stringify(movieLd(rrr))` does not contain `aggregateRating`, `undefined`, `null`, `[]`; `movieLd(rrr).duration === 'PT3H7M'`; `movieLd(bare)['@type'] === 'Movie'`.
  - `itemListLd` positions are 1..n and urls absolute.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement the three modules.
- [ ] **Step 4:** `npm test` → PASS; `npx tsc -b` → 0.
- [ ] **Step 5: Commit** `seo: facts, meta and JSON-LD builders`.

### Task 3: Hub definitions and ranking

**Files:**
- Create: `src/seo/hubs.ts`, `src/seo/hubs.test.ts`

**Interfaces:**
- Consumes: Task 1 (`weightedScore`, `meanRating`, `slugify`, `languageName`, `genreLabel`, `GENRE_ORDER`).
- Produces:
  - `type HubFilter = { kind: 'movie' | 'tv'; language?: string; dub?: string; genre?: string; year?: number; decade?: number; provider?: string; market?: string }`
  - `type Hub = { path: string; h1: string; intro: string; filter: HubFilter; related: string[] }`
  - `buildHubs(input: { films: SearchIndexEntry[]; series: SearchIndexEntry[]; streaming: Record<string /*market*/, { movie: Record<string, string[]>; tv: Record<string, string[]> }>; currentYear: number }): Hub[]` — only hubs whose `hubEntries` length ≥ **20**.
  - `hubEntries(hub: Hub, pool: SearchIndexEntry[], ids?: Set<string>): SearchIndexEntry[]` — filter, then sort by `weightedScore(rating, votes, meanRating(pool))` descending, tie-break by votes then id; first **100**.
  - `MARKET_SLUG = { IN: 'india', US: 'us', GB: 'uk', AU: 'australia', JP: 'japan', KR: 'korea' }`.
- Hub set (paths exact):
  - `/language/{name-slug}` for `hi ta te ml kn bn mr pa gu ko ja zh fr es de it` — h1 `Best {Language} movies`.
  - `/{name-slug}-dubbed` for `hi ta te ml kn` — films whose `versions` include the code and whose `language` differs — h1 `Best {Language} dubbed movies`.
  - `/genre/{slug}` for each `GENRE_ORDER` genre — h1 `Best {genre label} movies`; `/genre/{slug}/{lang-slug}` for genres `action comedy drama thriller romance crime horror family` × `hi ta te ml kn` — h1 `Best {Language} {genre label} movies`.
  - `/year/{yyyy}` for 1950..currentYear — h1 `Best movies of {yyyy}`; `/decade/{yyyy}s` for 1930..2020 — h1 `Best movies of the {yyyy}s`.
  - `/streaming/{provider-slug}-{market-slug}` for every provider in every market — h1 `Best movies on {Provider} {Country}`.
  - Series: `/tv/language/{slug}`, `/tv/genre/{slug}`, `/tv/streaming/{provider}-{market}` with h1 `Best {…} TV series…`.
  - `intro`: one factual sentence with the count, e.g. "The 100 highest-rated Telugu films by IMDb rating, weighted by number of votes, from 1,284 on MOVI.GURU." `related`: up to 8 sibling hub paths (same language other genres, neighbouring years, etc.).

- [ ] **Step 1: Write failing tests:** with a synthetic pool (30 Telugu films, 5 Bengali): `buildHubs` contains `/language/telugu` and not `/language/bengali`; `hubEntries` returns ≤ 100, sorted by weighted score, stable across two calls; provider `Disney+ Hotstar` in IN yields `/streaming/disney-plus-hotstar-india`; every hub path matches `/^\/[a-z0-9\-\/]+$/`; no duplicate paths.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement. **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `seo: hub definitions and ranking`.

### Task 4: Governance pages

**Files:**
- Create: `src/seo/legal.ts`, `src/seo/legal.test.ts`, `src/pages/Legal/index.tsx`
- Modify: `src/App.tsx` (routes), `src/components/layout/Footer.tsx` (links)

**Interfaces:**
- Produces: `type LegalPage = { path: string; title: string; description: string; updated: string /* 2026-12-07 */; sections: { heading: string; paragraphs: string[]; list?: string[] }[] }`; `LEGAL_PAGES: LegalPage[]` with paths `/privacy /terms /about /sources /disclaimer /corrections /accessibility /contact`; `legalPage(path: string): LegalPage | undefined`.
- Content requirements (write plain-language copy, dated "Last updated 7 December 2026"):
  - Privacy: no accounts, no cookies, no analytics, no ads; localStorage keys (list the real keys found by grepping `localStorage` in `src/`) and that they never leave the device; third parties: GitHub Pages (hosting logs IP addresses per GitHub's privacy statement), image.tmdb.org (images), www.youtube-nocookie.com (only after pressing play on a trailer); links to streaming services are plain links; rights under DPDP Act 2023 and GDPR; children; contact contact@dhurta.org; Grievance Officer, Dhurta.org.
  - Terms: free, non-commercial information service by Dhurta.org; no warranty on data accuracy; acceptable use (no scraping that harms the service — the JSON under `/data` may be used per the Sources page licences); governing law India.
  - About: who runs it; how rankings work (weighted rating formula in words, regional preference, language-version rules); no paid placement; data freshness.
  - Sources: IMDb non-commercial datasets (personal and non-commercial use), TMDB ("This product uses the TMDB API but is not endorsed or certified by TMDB"), JustWatch via TMDB for streaming, Wikidata (CC0).
  - Disclaimer: MOVI.GURU does not host, stream or link to unauthorised copies; links go to official services; not affiliated with studios or services; trademarks belong to owners.
  - Corrections & takedown: how to report wrong data or request removal; Grievance Officer by role; acknowledgement within 24 hours, resolution within 15 days.
  - Accessibility: WCAG 2.2 AA target, keyboard and screen-reader support, known gaps, contact.
  - Contact: contact@dhurta.org, what to include.
- [ ] **Step 1: Write failing test** `legal.test.ts`: 8 pages; every page has `updated === '2026-12-07'`, ≥ 2 sections; privacy and corrections text contains `contact@dhurta.org`; corrections contains `15 days`; no page contains `free movies` or `download`.
- [ ] **Step 2:** FAIL. **Step 3:** write `legal.ts`; `Legal/index.tsx` renders `<h1>`, updated line, sections as `<h2>`/`<p>`/`<ul>`, uses `useDocumentMeta`; add the 8 routes (lazy) before `*`; Footer gets a second link list "About · Privacy · Terms · Sources · Disclaimer · Corrections · Accessibility · Contact".
- [ ] **Step 4:** `npm test` PASS; `npx tsc -b` 0; preview `/privacy` shows the h1 and contact address; footer links navigate.
- [ ] **Step 5: Commit** `Governance pages: privacy, terms, about, sources, disclaimer, corrections, accessibility, contact`.

### Task 5: App pages use the shared builders; hub page

**Files:**
- Modify: `src/pages/Movie/index.tsx`, `src/pages/Series/index.tsx`, `src/pages/Person/index.tsx`, `src/hooks/useDocumentMeta.ts` (accept `jsonLd` as object or array)
- Create: `src/pages/Hub/index.tsx`, `src/services/hubs.ts` (app-side: builds hubs once from the loaded index + streaming files, exposes `findHub(path)`)
- Modify: `src/App.tsx` (hub routes)

**Interfaces:**
- Consumes: Tasks 2 and 3. Produces: `findHub(path: string): Promise<Hub | undefined>`, `hubPaths(): Promise<Set<string>>` in `src/services/hubs.ts`.
- [ ] **Step 1:** Movie page: `useDocumentMeta({ ...filmMeta(film), jsonLd: [movieLd(film), breadcrumbLd(...)] })`; remove the inline JSON-LD with `aggregateRating`; under the h1 show `filmLead(film)` as a paragraph; existing sections get the headings from `filmSections(film, market)` (Where to watch, languages answer paragraph from `languagesAnswer`, cast, a "budget and box office" block using `moneyAnswer` above the Details rows, release date block, "Movies like {T}" rail title); add a "Browse more" row of `hubLinks` chips. Same for Series (`seriesLead`, `seriesSections`, `seriesLd`) and Person (`personLead`, `personLd`, `personMeta`).
- [ ] **Step 2:** Hub page: route patterns `/language/:slug`, `/:slug-dubbed` (implement as `/:dubbed` with a check), `/genre/:slug`, `/genre/:slug/:lang`, `/year/:y`, `/decade/:d`, `/streaming/:slug`, `/tv/language/:slug`, `/tv/genre/:slug`, `/tv/streaming/:slug`. Renders h1, intro, the `hubEntries` grid (PosterCard, rank number), related hub chips, and a "Filter all {n} titles" link to `/discover?…` (or `/tv?…`) with the matching params; `useDocumentMeta({ ...hubMeta(hub), jsonLd: [itemListLd(...), breadcrumbLd(...)] })`; unknown hub → `NotFoundPage`.
- [ ] **Step 3:** `npx tsc -b` 0; preview: `/movie/MOV-00726588` shows the lead sentence and "Is RRR available in Hindi?"; page source of `document.querySelector('#movi-ld-json')` has no `aggregateRating`; `/language/telugu` lists 100 films, RRR among them; `/streaming/netflix-india` works; `/hindi-dubbed` works.
- [ ] **Step 4: Commit** `App pages share SEO facts and JSON-LD; hub pages; drop aggregateRating`.

### Task 6: Static handoff (no flash, no blank page)

**Files:**
- Create: `src/app/staticHandoff.ts`, `src/hooks/useReleaseStatic.ts`
- Modify: `src/main.tsx`, `src/App.tsx`, Movie/Series/Person/Hub/Legal pages (call the hook)

**Interfaces:**
- Produces: `startApp(render: (el: HTMLElement) => void): void` — if `#root` has `data-static`, create `<div id="app" hidden>` after `#root`, render into it; else render into `#root` as today. `releaseStatic(): void` — idempotent; removes `#root` contents, unhides `#app`, scrolls to top only if the user hasn't scrolled. `useReleaseStatic(ready: boolean): void` — calls `releaseStatic()` when `ready` becomes true. Prerendered roots carry `data-static="page"` (film, series, person, hub, legal pages: the page itself releases once its data is drawn) or `data-static="app"` (everything else: `App` releases when the search index is ready). A 10-second timeout releases anyway **only if the app has drawn something** (`#app` has children); otherwise the static page stays (Review Focus 3).
- [ ] **Step 1:** Implement; `App` calls `useReleaseStatic(ready && root.dataset.static === 'app')`; each listed page calls `useReleaseStatic(dataLoaded)`.
- [ ] **Step 2:** Verify in preview against a locally built `dist` (`npm run build && npx vite preview --port 5201`): open `/movie/MOV-00726588` with network throttled — the static page stays until the app page appears, no loader in between; block `/data/search/core.json` via DevTools request blocking — static page stays visible after 10 s; navigation between routes works as before.
- [ ] **Step 3: Commit** `Keep the prerendered page on screen until the app can draw it`.

### Task 7: Static renderer, budgeted prerender, sitemaps

**Files:**
- Create: `scripts/seo/prerender.ts` (orchestrator), `scripts/seo/html.ts` (renderers), `scripts/seo/data.ts` (reads `dist/data`), `scripts/seo/budget.ts`, `scripts/seo/sitemaps.ts`, `scripts/seo/static.css` (inlined into static pages — ≤ 3 KB, matches the app's colours and fonts), tests `scripts/seo/html.test.ts`, `scripts/seo/budget.test.ts`, `scripts/seo/sitemaps.test.ts`
- Delete: `scripts/prerender.mjs` (its folder-index copy rule and 404.html write move into `prerender.ts`)
- Modify: `package.json` build → `node scripts/seo/prerender.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `renderPage(shell: string, p: { path: string; title: string; description: string; image?: string; jsonLd: object[]; body: string; handoff: 'page' | 'app' }): string` — injects head tags (title, description, og:*, twitter:*, canonical, `robots max-image-preview:large`, JSON-LD scripts with `<` escaped as `<`) and replaces `<div id="root"></div>` with `<div id="root" data-static="{handoff}">{body}</div>` plus a `<style>` of `static.css`. Body builders `filmBody(c, ctx)`, `seriesBody(s, ctx)`, `personBody(p, ctx)`, `hubBody(hub, entries)`, `legalBody(page)` produce semantic HTML using the Task 2 headings and answers (same order as the app), header nav links (Home, Top 250, Series, Discover) and footer governance links.
  - `class Budget { constructor(limitBytes: number, usedBytes: number); fits(bytes: number): boolean; add(group: string, bytes: number): void; report(): string }`.
  - `writeSitemaps(dir: string, groups: Record<string, string[]>, lastmod: string): string[]` — writes `sitemap.xml` (index) and `sitemap-{group}[-n].xml` (≤ 50,000 URLs each), returns file names.
- Order and limits: governance + static pages → hubs → films by votes → series by votes → film series (≤ 600) → people by film count; each group stops when `budget.fits()` fails. Budget = 960,000,000 − bytes already in `dist/` (measured by walking `dist/` before writing).
- [ ] **Step 1: Write failing tests:** `renderPage` with a title `A <b>"Q"</b> & </script>` → output has exactly one `<title>`, escaped; the JSON-LD script contains `</script` and parses with `JSON.parse` after extraction; `data-static="page"` present; `filmBody(bareFixture)` has one `<h1>` and no `undefined`. `Budget(100, 90)`: `fits(5)` true, `fits(11)` false. `writeSitemaps` with 120,000 film URLs writes `sitemap-films-1.xml`..`-3.xml` and an index listing all files.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `npm run build` locally; check log lists counts and MB per group and total ≤ 960,000,000 (`du -sb dist`); open three random static files (film, hub, legal) and confirm one h1, canonical, JSON-LD parses; `curl`-style check via `npx vite preview`: `/movie/MOV-00726588` HTML contains "Is RRR available in Hindi?".
- [ ] **Step 6: Commit** `Budgeted prerender with real page content, JSON-LD and sitemap index`.

### Task 8: Crawl files, IndexNow, CSP and fonts

**Files:**
- Modify: `public/robots.txt`, `index.html` (remove Google Fonts links/preconnects; add `<meta name="referrer" content="strict-origin-when-cross-origin">`), `src/styles/globals.css` or `src/main.tsx` (import Fontsource CSS), `vite.config.ts` (build-only plugin injecting the CSP meta), `.github/workflows/deploy.yml` (IndexNow step), `scripts/seo/prerender.ts` (write `llms.txt` and `.well-known/security.txt`)
- Create: `public/{indexnow-key}.txt` (32 lowercase hex chars, content = the key), `scripts/seo/indexnow.ts`
- Add deps: `@fontsource/big-shoulders-display`, `@fontsource/instrument-sans` (weights 500/700/800/900 and 400/500/600/700, latin subset only)

**Interfaces:**
- `robots.txt`: `User-agent: *` `Allow: /`; explicit `Allow: /` groups for GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Google-Extended, Applebot-Extended, CCBot, Bingbot; `Sitemap: https://movi.guru/sitemap.xml`.
- CSP (exact): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://image.tmdb.org https://i.ytimg.com; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests` — build only (dev HMR needs inline scripts).
- `llms.txt`: title, one-paragraph summary, sources and data date, sections "Key pages" (Top 250, TV, language hubs, dubbed hubs, streaming hubs), "URL patterns", "Data" (link to `/developers` and `/data/manifest.json`), "Policies" (governance links).
- `security.txt`: `Contact: mailto:contact@dhurta.org`, `Expires:` build date + 365 days (ISO 8601), `Preferred-Languages: en`, `Canonical: https://movi.guru/.well-known/security.txt`, `Policy: https://movi.guru/corrections`.
- `indexnow.ts <sitemap-dir>`: reads every sitemap file, POSTs to `https://api.indexnow.org/indexnow` in batches of 10,000 `{ host: 'movi.guru', key, keyLocation: 'https://movi.guru/{key}.txt', urlList }`; logs status; exits 0 even on failure. Workflow: after `deploy-pages`, a job with Node 24 checks out main, downloads the Pages artifact or rebuilds sitemap list from the artifact, runs it with `continue-on-error: true`. Submit all URLs on push to main and workflow_dispatch; on the daily cron submit only when `data/manifest.json` build date changed (compare with the live `https://movi.guru/data/manifest.json` before deploy).
- [ ] **Step 1:** Implement all of the above.
- [ ] **Step 2:** `npm run build && npx vite preview --port 5201`; in the browser pane: zero console CSP errors on `/`, `/movie/MOV-00726588` (including pressing "Play trailer"), `/tv/1399`, `/language/telugu`, `/privacy`; Network panel shows no request to `fonts.googleapis.com`/`fonts.gstatic.com`; fonts render (computed `font-family` resolves to the loaded faces).
- [ ] **Step 3:** `npm test` PASS, `npx tsc -b` 0.
- [ ] **Step 4: Commit** `robots, llms.txt, security.txt, IndexNow, CSP and self-hosted fonts`.

### Task 9: Owner checklist, roadmap, ship and verify live

**Files:**
- Create: `docs/search-setup.md`
- Modify: `ROADMAP.md`, memory `project_movi.md`

- [ ] **Step 1:** Write `docs/search-setup.md`: Google Search Console (Domain property via DNS TXT at the registrar; submit `https://movi.guru/sitemap.xml`; URL-inspect `/movie/MOV-00726588`, `/language/telugu`; where to watch Pages/Performance), Bing Webmaster Tools (import from GSC; confirm IndexNow submissions appear), web-filter categorisation requests (Zscaler, Fortinet FortiGuard, Palo Alto URL Filtering, Cisco Talos, Broadcom WebPulse, Forcepoint, Trellix, Check Point) asking for "Entertainment"/"Movies", backlink ideas (Dhurta.org sites, film communities, the open JSON dataset), and what to expect (weeks to months; long-tail first).
- [ ] **Step 2:** ROADMAP: new "Search visibility (2026-12-07)" section with these tasks done; add a gate under future work: "Ads or affiliate links need commercial arrangements with IMDb and TMDB first."
- [ ] **Step 3:** `npm test`, `npx tsc -b`, `npm run build` (local size check ≤ 960,000,000); push main (data unchanged, no publish needed); wait for the deploy run on the commit to succeed.
- [ ] **Step 4: Verify live:** `curl -s https://movi.guru/movie/MOV-00726588` contains "Is RRR available in Hindi?" and an `application/ld+json` block without `aggregateRating`; `https://movi.guru/sitemap.xml` is an index; `robots.txt`, `llms.txt`, `.well-known/security.txt`, `/privacy`, `/language/telugu`, `/hindi-dubbed` return 200; Actions log shows IndexNow 200/202; the built-in browser shows no CSP errors on the live home and RRR pages.
- [ ] **Step 5:** Update memory and commit `Search setup checklist and roadmap`.
