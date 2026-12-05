# MOVI.GURU roadmap

Live at https://movi.guru/ (GitHub Pages, repo prashantkeshr/miag26.gu, deploys on push to `main`).
Last updated 2026-12-04.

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

Batch B — keeping data fresh:
4. [ ] **Refresh routine**: `scripts/refresh-streaming` clears the provider cache, reruns `build_phase4_tmdb.py`,
   recompiles and publishes data; the daily deploy then picks it up. Run monthly from Windows Task Scheduler on
   this PC (needs the PC on; about an hour).

Batch C — its own phase (largest):
5. [ ] **TV series** (Phase 7): IMDb `tvSeries`/`tvMiniSeries` titles, top ~10K by votes; TMDB `/tv` details,
   seasons, credits, providers and trailers into the cache; `tv/` shards; `/tv/:id` pages with seasons and episodes;
   a Films / Series switch in search and Discover; series in people filmographies.
