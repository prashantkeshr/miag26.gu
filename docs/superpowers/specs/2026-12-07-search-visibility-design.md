# MOVI.GURU — search visibility, AI indexing and governance

Date: 2026-12-07. Status: ready for owner approval.

## Intent

The owner wants MOVI.GURU (https://movi.guru, static React SPA on GitHub Pages, 50,000 films and 9,785 TV series)
to show up high when people search any engine — Google, Bing, and AI assistants (ChatGPT search, Gemini/AI
Overviews, Perplexity, Claude) — for a film or anything about a film: cast, where to watch / OTT, Hindi dubbed,
budget and box office, release date, rating, similar films, "best X movies". It must also carry a privacy policy and
governance pages, and work without friction on locked-down corporate devices.

This is "the most important stage" for the owner: the site only matters if people find it.

## What exists today (audited 2026-12-07)

- `scripts/prerender.mjs` runs after `vite build`. It writes one HTML file per route for the top 5,000 films,
  2,500 series, 600 film series, 3,000 people and 8 static pages, by swapping `<title>`, meta description,
  og: tags and a canonical into the SPA shell. **The body is empty** (`<div id="root"></div>`); content appears
  only after JavaScript runs. Every other route is served from `404.html` with **HTTP 404**.
- `sitemap.xml`: one flat file of the prerendered URLs. `robots.txt`: allow all.
- No structured data (JSON-LD). No privacy, terms or about pages. Fonts load from fonts.googleapis.com.
  Trailers use youtube-nocookie.com. Watchlist/preferences live in localStorage. No analytics, no cookies.
- GitHub Pages: no custom HTTP headers, hard-ish 1 GB published-site limit. `public/data` is 757 MB today, so
  about 240 MB is left for HTML pages and assets. URLs are `/movie/MOV-00726588`, `/tv/1399`, `/person/nm…`.
- The client sets `document.title`, description and its own JSON-LD per route (`src/hooks/useDocumentMeta.ts`,
  `Movie/index.tsx`, `Series/index.tsx`). **That JSON-LD includes `aggregateRating` built from IMDb votes**,
  which must be removed (see Anti-goals).
- `App.tsx` shows a full-screen "Loading films" screen until `search/core.json` (~770 KB) loads.

## Goals

1. **Crawlers get real content without JavaScript.** Every prerendered page carries the page's facts as plain
   HTML inside `#root` (React's `createRoot` replaces it on load), plus JSON-LD.
2. **Many more indexable pages**, chosen by search demand and fitted to the size budget: target ~20,000 films
   (by IMDb votes), all 9,785 series, the top ~8,000 people, film series, and new hub pages.
3. **Pages answer the questions people type.** Headings and copy follow real query patterns (see Keyword map),
   answer-first, using only data we hold.
4. **Hub pages for list searches**: best films by language, genre, year/decade, streaming service in India, and
   "Hindi dubbed" — each a real ranked list with a short factual intro.
5. **AI/GEO readiness**: answer-first facts, `llms.txt`, AI crawlers explicitly allowed, Bing fed via IndexNow
   (Bing's index also powers ChatGPT search and Copilot).
6. **Governance pages**: Privacy, Terms of use, About & methodology, Sources & attribution, Disclaimer (no
   streaming, not affiliated), Corrections & takedown, Accessibility, Contact; `/.well-known/security.txt`.
7. **Corporate-device safe**: no third-party scripts, no cookies, no trackers, self-hosted fonts, a strict
   Content-Security-Policy meta tag, a referrer policy, HTTPS only, nothing that looks like piracy.
8. **An owner checklist** for the steps only the owner can do (Search Console, Bing Webmaster Tools, web-filter
   categorisation, backlinks).

## Non-goals

- Guaranteed #1 rankings. Competing for head terms ("RRR") against IMDb, Wikipedia and JustWatch is not
  realistic for a new domain; the realistic wins are long-tail intent queries and AI citations.
- Hidden keyword lists, `meta keywords`, doorway pages, or text shown to crawlers but not users.
- Changing URLs to slugs (GitHub Pages can't 301-redirect; the gain is small). Keep current URLs.
- Hindi-language UI pages (a strong future option; not now).
- On-site analytics. Success is measured in Google Search Console and Bing Webmaster Tools.
- Moving hosts or adding Cloudflare (owner chose to stay on GitHub Pages for now; revisit if the size limit or
  header needs bite).

## Anti-goals (would be a failure even if it "works")

- Any Google structured-data violation that risks a manual action. In particular **no `aggregateRating`** built
  from IMDb/TMDB ratings: Google's review-snippet rules forbid ratings aggregated from other sites. Ratings stay
  visible as text ("IMDb rating 7.8/10 from 228K votes").
- Claims the data doesn't support (no "ending explained", no songs, no unverified OTT dates).
- Breaking the app: no flash of broken layout, no blank loader replacing visible static content, no hydration
  errors.
- Static HTML that says more than the app shows (that is cloaking): the app pages show the same facts and
  headings as the static pages.
- Going over the 1 GB Pages limit.
- Any third-party request before the user acts (trailer iframe only on click, as today).

## Approaches considered

1. **Stay on GitHub Pages, budgeted prerender (chosen by the owner).** Free; coverage is the most-searched
   titles that fit in ~240 MB; long tail stays app-only (HTTP 404 → not indexed). No real security headers, only
   meta equivalents.
2. GitHub Pages + Cloudflare proxy in front. Same coverage, adds real headers and crawler stats; needs a DNS move.
3. Move hosting to Cloudflare (~$5/month). Full coverage of every title.

Upgrade path: if Search Console shows demand for long-tail titles, or a corporate client needs real headers,
move to 2 or 3; the page generator is host-independent.

## Design

### Page generator (`scripts/prerender.mjs`, rewritten as a small module set under `scripts/seo/`)

- **Budget-driven coverage.** A size budget (default: whole `dist/` ≤ 960 MB) is checked as pages are written;
  generation order is: static + governance pages → hubs → films by votes → series by votes → film series →
  people by film count. Stops a group when its share is spent; logs counts and MB per group.
- **Lean page template.** Same `<head>` as the shell (built CSS/JS links) plus page meta; body = `#root` holding
  semantic static HTML (`<header>`, `<main>`, `<article>`, `<h1>`, `<h2>` sections, `<dl>` facts, link lists)
  styled by a small, dedicated CSS block so it reads fine for the half second before React mounts. Target
  ≤ 6 KB per film page, ≤ 5 KB per series page, ≤ 3 KB per person page.
- **Film page content (answer-first)**, only sections with data:
  - Lead sentence: "{Title} is a {year} {language} {genres} film directed by {director}, starring {top 3}. It is
    rated {r}/10 on IMDb from {votes} votes." Then the plot.
  - "Where to watch {Title} online in India" (+ other markets in a compact list), naming services and offer
    type (stream / rent / buy). Date of the data stated.
  - "Is {Title} available in Hindi?" — from release languages: "Yes: released in India in Telugu (original),
    Hindi, Tamil…" or omitted when unknown (never "no").
  - "{Title} cast and crew" (top 10 cast with characters, director, writers, music).
  - "{Title} budget and box office collection" (USD as reported; multiple of budget).
  - "{Title} release date" (India / reader-neutral: list markets) and certificates ("UA in India, PG-13 in US").
  - Also known as (alternative titles), spoken languages, countries, production companies.
  - "Movies like {Title}" (the same related-films logic the app uses, 8 links) and links to its hubs
    (language, genre, year, streaming service).
  - Sources line: "Ratings: IMDb (updated {date}). Streaming: JustWatch via TMDB."
- **Series page**: same pattern (seasons/episodes count, networks, years, top-rated episodes, where to watch,
  Hindi availability, cast).
- **Person page**: known-for list, roles, short bio, filmography links (top 20).
- **JSON-LD** (`<script type="application/ld+json">`): `Movie` (name, alternateName, datePublished, director,
  actor, genre, duration ISO-8601, image, description, inLanguage, countryOfOrigin, productionCompany,
  contentRating, trailer as `VideoObject` when we have a YouTube key, `sameAs` IMDb/Wikidata/TMDB);
  `TVSeries`; `Person`; `ItemList` of `Movie` on hub and top pages (Google's movie carousel); `BreadcrumbList`
  everywhere; `Organization` + `WebSite` on the home page. No `aggregateRating`, no `FAQPage` markup (Google
  limits FAQ rich results to gov/health sites; the questions stay as visible headings).
- **Titles/descriptions**: templates that fit ~60 / ~155 characters and lead with the most-searched facts, e.g.
  `RRR (2022) – Cast, Where to Watch, Hindi, Box Office | MOVI.GURU` (drop parts when long);
  description built from genre, director, streaming services in India, languages, rating.
- `og:image` per page (poster), `twitter:card`, canonical, `<meta name="robots" content="max-image-preview:large">`.

### App changes (so users and Google's renderer see what the static page says)

Decided during review (builder's questions, settled by the designer):
- **Same content in the app.** Movie, Series and Person pages get the same answer-first lead sentence and the same
  question-style section headings as the static pages ("Where to watch RRR online in India", "Is RRR available in
  Hindi?", "RRR budget and box office collection", "RRR release date", "Movies like RRR") and links to their hubs.
  Most facts are already on the page (Details rows); this is restructuring and headings, not new data.
- **One source of truth for page meta and JSON-LD**: a shared module (used by both `prerender` and the app) builds
  title, description and JSON-LD from a record, so they can't drift. `aggregateRating` removed everywhere.
- **No flash**: when `#root` already holds prerendered content, the app keeps it on screen and mounts only once
  the route can render (search index loaded), instead of showing the full-screen loader. Routes without static
  content keep today's loader.
- **Hub mode in Browse**: hub routes render a fixed list — weighted rating, not the regional sort, first 100 in the
  same order as the static page and its `ItemList` — with the hub's h1 and intro; filters still work below it.

### Hub pages (new SPA routes + prerendered)

Each hub = h1, 1–2 sentence factual intro, ranked list (top 100, weighted rating), links to related hubs.
- `/language/{hindi|tamil|telugu|malayalam|kannada|bengali|marathi|korean|japanese|…}` — "Best {Language} movies".
- `/hindi-dubbed` (+ `/tamil-dubbed`, `/telugu-dubbed`) — films released in India in that language, not original.
- `/genre/{slug}` — "Best {genre} movies"; `/genre/{slug}/{language}` for Indian languages × top genres.
- `/year/{yyyy}` (1950→now) and `/decade/{1990s}` — "Best movies of {year}".
- `/streaming/{service}-india` (and other markets as data allows) — "Best movies on {Netflix} India".
- Matching series hubs under `/tv/…` where data is enough (≥ 20 titles).
- In the SPA each hub route renders the existing Browse page with the right filter preset and the hub's h1/intro,
  so the URL works for users too.

### Crawl and index plumbing

- `sitemap.xml` becomes a sitemap index → `sitemap-pages.xml`, `sitemap-hubs.xml`, `sitemap-films-N.xml`
  (≤ 50,000 URLs each), `sitemap-tv.xml`, `sitemap-people.xml`; `lastmod` = data build date.
- `robots.txt`: allow all; name and allow the AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot,
  Claude-SearchBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot, Bingbot); point to the sitemap
  index; keep `/data/` allowed (the developer JSON is useful to AI agents).
- `llms.txt` at the root: what the site is, data sources and freshness, key hubs, URL patterns, developer JSON.
- **IndexNow**: key file in `public/`, a deploy-workflow step after `deploy-pages` that submits changed URLs
  (all on first run; afterwards the diff against the previous sitemap kept as a build artifact or recomputed
  from the data build date). Failures don't fail the deploy.
- `404.html` stays the SPA fallback (status 404 keeps unknown routes out of the index).

### Governance pages (SPA routes + prerendered, linked from the footer)

`/privacy`, `/terms`, `/about` (who runs it — Dhurta.org; methodology for rankings, regional ranking, language
data; editorial independence; no paid placement), `/sources` (IMDb non-commercial datasets, TMDB API notice
with logo text, JustWatch via TMDB, Wikidata CC0), `/disclaimer` (we don't host or stream video; links go to
official services; not affiliated), `/corrections` (how to report wrong data or request removal; response
target), `/accessibility` (WCAG 2.2 AA target, known gaps, contact), `/contact`. Plain language, dated, with a
"last updated" line. Privacy covers: no cookies, no analytics, no accounts; localStorage keys and what they hold;
third parties contacted (GitHub Pages hosting logs, image.tmdb.org for images, youtube-nocookie.com only after
pressing play); rights under India's DPDP Act 2023 and GDPR; children; changes; contact.
`/.well-known/security.txt` with contact and expiry.

**Owner's answers (2026-12-07):**
- Contact for privacy, corrections/takedown and security: **contact@dhurta.org**.
- Operator: **Dhurta.org**, governed by **Indian law** (DPDP Act 2023, IT Rules 2021); no street address published.
- Money: **non-commercial for now, maybe later.** Terms and Sources say MOVI.GURU is a free, non-commercial
  project, matching the IMDb (personal, non-commercial) and TMDB terms. Adding ads or affiliate links later needs
  commercial arrangements with IMDb and TMDB first — recorded in ROADMAP as a gate.
- Grievance officer: **role only** — "Grievance Officer, Dhurta.org", contact@dhurta.org, acknowledgement within
  24 hours of a takedown request and resolution within 15 days.
- `security.txt` expiry: one year from the build date, regenerated on each deploy.

### Corporate-device hardening

- Self-host the two fonts (woff2, latin subset) and drop the Google Fonts links and preconnects.
- `<meta http-equiv="Content-Security-Policy">`: `default-src 'self'; img-src 'self' https://image.tmdb.org data:;
  frame-src https://www.youtube-nocookie.com; connect-src 'self'; style-src 'self' 'unsafe-inline';
  script-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`
  (adjusted to whatever the build actually needs; verified with zero CSP console errors).
- `<meta name="referrer" content="strict-origin-when-cross-origin">`; outbound provider links
  `rel="noopener noreferrer"`.
- Wording check: "where to watch legally", never "watch free"/"download", so web filters don't class the site
  as piracy.

### Owner checklist (a doc in the repo, `docs/search-setup.md`)

Google Search Console (Domain property, DNS TXT at the registrar; submit sitemap index; watch Coverage and
Performance), Bing Webmaster Tools (import from GSC), IndexNow key confirmation, web-filter categorisation
requests (Zscaler, Fortinet FortiGuard, Palo Alto URL Filtering, Cisco Talos, Broadcom/Symantec WebPulse,
Forcepoint, Trellix, Check Point) asking for "Entertainment"/"Movies" (not "Streaming Media"), and backlink ideas
(Dhurta.org sites, Wikidata "described at URL" is not allowed for self-promotion — skip; film communities, the
developer JSON as a public dataset).

## Keyword map (what pages are built to answer)

| Intent people type | Answered on |
|---|---|
| {film} cast / star cast / director | film page: lead + cast section |
| {film} where to watch / OTT / streaming on / Netflix | film page: where-to-watch section; streaming hubs |
| {film} hindi dubbed / in hindi / tamil version | film page: language section; dubbed hubs |
| {film} budget / box office collection / hit or flop | film page: budget section (with multiple) |
| {film} release date / certificate / runtime | film page: release section and facts |
| {film} rating / IMDb rating / review | film page: lead sentence (rating as text) |
| {film} story / plot | film page: plot |
| movies like {film} | film page: similar films |
| best {language} movies / {genre} movies / movies of {year} | hubs |
| best movies on {Netflix/Prime Video/Hotstar} India | streaming hubs |
| {actor} movies list | person page |
| {series} seasons / episodes / best episodes | series page |

## Constraints

- Whole published site ≤ 1 GB (budget 960 MB, measured in CI before upload).
- Build time in GitHub Actions stays reasonable (target < 10 min for prerender).
- Prerender reads the same data the app reads (`public/data`), so data and pages never disagree.
- Commits as Prashant Keshri, no Co-Authored-By; never commit `data-builder/config/settings.json`.

## Size budget decision

Data in `public/data` stays as it is: `/developers` and `llms.txt` advertise it as a public dataset. When space is
short, **pages stay rich and the page count gives way** (lowest-vote titles drop first): a thin page ranks for
nothing, a missing long-tail page costs little. Realistic page sizes are 8–10 KB for films, so expect roughly
12–18K films, all or most series, and fewer people; the build logs the actual counts. The budget is measured on
real bytes in CI (`du -b`), not OneDrive's local figure.

## Left to the builder

Exact CSS for the static markup, module layout under `scripts/seo/`, hub list thresholds (min titles per hub),
title-template fallbacks, how IndexNow computes "changed", per-group budget shares, test approach
(unit tests for templates and JSON-LD shape; a check that every prerendered page parses and has one h1,
a canonical and valid JSON-LD).
