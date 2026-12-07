# MOVI.GURU roadmap

Live at https://movi.guru/ (GitHub Pages, repo prashantkeshr/miag26.gu, deploys on push to `main`).
Last updated 2026-12-07.

## Done

- [x] Data pipeline phases 1–2: IMDb + Wikidata + TMDB, 758K films; slim 50K build in `public/data/`
- [x] UI rebuild ("Projection booth"): home rails, Top 250, Discover/Search filters, moods, decades, movie page, watchlist
- [x] Domain standardised on **movi.guru**; GitHub Actions deploy to Pages
- [x] **Cast photos and characters** (Phase 5): TMDB credits for all 47.6K site films
- [x] **People pages**: 380K people with portrait, stats, "Known for" and filmography by role
- [x] **Film series**: 1,951 TMDB collections; `/collections`, `/collection/:id`, home rail, movie-page rail
- [x] **Where to watch** (Phase 4, `build_phase4_tmdb.py`): TMDB watch/providers (JustWatch data), 6 countries, 40.3K films
- [x] **Trailers**: 36.6K films, read straight from the TMDB cache at compile time
- [x] **Speed**: search index split into core (8K films, 366 KB gzipped) + rest, compact rows; first load went from
      a 2.9 MB / 5.5 s blocking download to 0.37 MB / 0.75 s. Posters load at the displayed size (w92–w342, not w500).
- [x] **SEO**: 8,607 prerendered pages (routes, 5,000 films, 600 series, 3,000 people) with their own titles,
      descriptions and canonical links; generated `sitemap.xml`; `404.html` fallback for everything else
- [x] **Biographies** (Phase 6, `build_phase6_people.py`): TMDB bio, birth date and birthplace for 80,635 people
- [x] **Smaller movie shards**: content keyed by the first 6 id digits, so a movie page loads 15 KB gzipped (was 72 KB)
- [x] **People search**: `search/people.json` (top 20,000 names, ordered by total votes on their films). The search
      box suggests people above films; `/search` shows a People strip
- [x] **Better search ranking**: every typed word must start a word of the title or name ("dark kn" → The Dark
      Knight), exact and best-known first; typos tolerated in 5+ letter words ("inceptoin", "christoper nolan");
      Fuse.js is only the last resort on the results page
- [x] **Discover filters**: "Streaming in {country}" (provider chips with counts; ad-tier plans merged into the
      service) and "Language" (top 14 languages); they combine with genres, decades and ratings
- [x] **One record per person**: TMDB credits whose name didn't match the film's IMDb credits now join the IMDb
      person through Phase 6's id map (52,643 duplicates such as `t1032` = Martin Scorsese merged)

- [x] **Repo weight**: `public/data` left `main`; it is published to the `data` branch as one commit with no history
      (`node scripts/publish-data.mjs`, force-push). The deploy checks out both branches, on every push to `main`, daily
      at 03:00 IST (picks up data-only rebuilds) and on "Run workflow". Old history in `main` was left as it was.
- [x] **Search ranking weighs fame**: a title with ~50x the votes can overtake one rank step ("breaking" → Breaking
      Bad before the 2022 film Breaking; "up" still → Up). The "On this page" nav now tracks the section being read
      (it stuck on "Details" because of the side column).
- [x] **Regional preference** (`services/regional.ts`): the header's country now shapes rankings. Discover and Series
      open on "Popular in {country}" (votes and rating, plus a lift for titles made there or in its languages and
      for ones streaming there); a home shelf "Popular in India" (films, new releases, series); an "All Indian"
      filter; search settles near-ties toward local titles ("don" → Don 2006). Top 250 charts stay global.

## Search visibility (2026-12-07)

Spec `docs/superpowers/specs/2026-12-07-search-visibility-design.md`, plan `docs/superpowers/plans/2026-12-07-search-visibility.md`.
Owner steps (Search Console, Bing, web-filter categories, links): `docs/search-setup.md`.

- [x] Shared SEO layer `src/seo/` (pure TS, used by the app and the Node prerender): titles, descriptions, answer-first
      lead sentences, question headings ("Is RRR available in Hindi?", "{T} budget and box office collection"),
      JSON-LD (Movie, TVSeries, Person, ItemList, BreadcrumbList, Organization/WebSite). No aggregateRating, no FAQPage.
- [x] 843 ranked list pages (top 100 by vote-weighted rating, only lists with 20+ titles): languages, genres, genre in
      Indian languages, years, decades, dubbed, streaming services per market, TV lists.
- [x] Policy pages: privacy, terms, about, sources, disclaimer, corrections (grievance officer), accessibility, contact.
- [x] Budgeted prerender (`scripts/seo/`): ~17,700 static pages within 960 MB (films by votes, series, film series,
      people), sitemap index, folder-index copies; the app swaps in without a flash (`src/app/staticHandoff.ts`).
- [x] Crawl files: robots.txt (search + AI crawlers allowed), llms.txt, .well-known/security.txt, IndexNow after deploy.
- [x] Corporate-device hardening: CSP meta, self-hosted fonts, strict referrer, no third-party requests before a click.
- [ ] Owner: Search Console + Bing Webmaster + web-filter categorisation (see `docs/search-setup.md`).

Future work gate: **ads or affiliate links need commercial arrangements with IMDb and TMDB first** (both licences are
non-commercial as used today).

## Backlog plan

Batch A — done 2026-12-05:
1. [x] **Trailers**: the Phase 3 run (ordered by votes) had passed every film in the site's top 50K before it stopped;
   the films it hadn't reached aren't on the site, so nothing is missing.
2. [x] **Country filter** on Discover: search rows carry up to 3 production countries; "Country" filter group (top 16)
   that combines with the others ("Thriller films from South Korea": 150 films).
3. [x] **Original titles in search**: `search/aka.json` (13,479 original titles, 212 KB gzipped, loaded on first use of
   search) matched with the same word-prefix and typo rules: "sen to chihiro" → Spirited Away, "la vita" → Life Is
   Beautiful, "gisaengchung" → Parasite. The suggestion shows the original title it matched.
4. [x] **`compile_frontend_data.py --search-only`**: rebuilds the search files from the content shards already in
   `public/data` in ~20 seconds instead of a 40-minute full compile.

Batch B — keeping data fresh (script done 2026-12-06):
5. [x] **Refresh routine**: `scripts/refresh-streaming.ps1` re-asks TMDB for where-to-watch answers older than 25 days
   (`build_phase4_tmdb.py --max-age 25`, overwrites in place so a stopped run keeps the old data), refreshes TV
   series details and the latest season of running shows, recompiles films and TV, checks the build has ~50K films,
   then publishes. The daily 03:00 IST deploy puts it live. Log: `logs/refresh-YYYY-MM-DD.log`.
6. [ ] **Schedule it**: Windows Task Scheduler, monthly on the 1st at 2:00 AM (the owner sets this up; steps are
   in the chat of 2026-12-06). Needs the PC on or asleep, about an hour.

Film facts (built 2026-12-06):
10. [x] Budget and box office (USD, as TMDB reports them, with the multiple), release date in the reader's market,
    age certificates per market (`build_phase8_release.py`, TMDB `release_dates`), production companies, official
    website, spoken languages, up to 6 alternative titles.
11. [x] **Language versions released in India** (`build_release_languages.py`, IMDb `title.akas`): "Released in India
    in English (original), Hindi, Tamil, Telugu" on film and series pages, and an "Available in (India)" filter on
    Discover for films and series (`?dub=hi`). India only: other markets' akas rows are mostly display titles.
    Conservative on purpose: IMDb lists English titles under Hindi/Tamil labels for thousands of titles, so a row
    counts only with a native-script title, a "dubbed version" note or a real release type (about 3,000 titles;
    misses some real dubs, such as Endgame in Tamil, rather than showing false ones).
    Budgets stay in USD: converting a 1990s budget at today's rupee rate would mislead.
12. [x] People suggestions in search start at 3 letters (two letters matched obscure names).
13. [x] **Language fix**: the Wikidata language-id table had wrong ids (Tamil films shown as Bengali, Telugu as
    Gujarati, Malayalam as Tamil, Norwegian as Arabic…) and missed Turkish, Kannada, Bengali, Swedish, Polish,
    Portuguese. Rebuilt from the data: each id maps to TMDB's original language for films listing only that id.
    Ids with no evidence are left out; TMDB's language fills the gap.

Batch C — TV series (Phase 7, built 2026-12-06):
7. [x] **Data**: `build_phase7_tv.py` takes the 10,000 most-voted IMDb `tvSeries`/`tvMiniSeries`, finds them on TMDB
   and caches details (cast with episode counts, crew, networks, trailers, providers, certificates) and every season's
   episodes. `compile_tv_data.py` writes `tv/`, `tv-seasons/`, `search/tv.json`, `search/tv-streaming-*.json` and
   `people-tv/` without touching the film files.
8. [x] **Pages**: `/tv/:id` with an episode-ratings grid (seasons × episodes, click to jump), season picker and episode
   guide, cast and crew, where to watch, details and similar series; `/tv` (Discover for series) and `/top/tv`.
9. [x] **Everywhere else**: series in search suggestions and results (Everything / Films / Series), home "TV series"
   shelf, watchlist and recently viewed, person pages ("TV series" tab with episode counts; TV-only people get a
   page), 2,500 prerendered series pages in the sitemap.
