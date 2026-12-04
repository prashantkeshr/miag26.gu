# MOVI.GURU roadmap

Live at https://movi.guru/ (GitHub Pages, repo prashantkeshr/miag26.gu, deploys on push to `main`).
Last updated 2026-12-04.

## Done

- [x] Data pipeline phases 1–2: IMDb + Wikidata + TMDB, 758K films; slim 50K build in `public/data/`
- [x] GitHub Actions deploy to Pages
- [x] UI rebuild ("Projection booth"): home rails, Top 250, Discover/Search filters, moods, decades, movie page, watchlist
- [x] Domain: standardised on **movi.guru** (`public/CNAME`, robots.txt, sitemap, canonical URLs)
- [x] SEO: `scripts/prerender.mjs` runs after `vite build` and writes a real HTML page with its own title,
      description and canonical link for each route, the top 5,000 films and the top 600 film series
      (these return HTTP 200), plus `404.html` as the SPA fallback and a generated `sitemap.xml`
- [x] **Cast photos and characters** (Phase 5, `build_phase5_credits.py`): TMDB credits for all 47.6K site films
- [x] **People pages**: 380K people (IMDb ids, or `t{tmdbId}` for TMDB-only crew) with portrait, stats, "Known for"
      and filmography by role, in `public/data/people/{last 3 digits}.json`
- [x] **Film series**: 1,951 TMDB collections with 2+ films on the site; `/collections`, `/collection/:id`,
      a home rail, a menu link and a "Part of the … series" rail on movie pages
- [x] **Where to watch** (Phase 4, `build_phase4_tmdb.py`): TMDB's official watch/providers endpoint (data by JustWatch),
      6 countries, embedded in each film's record, with provider logos, grouped Stream / Free / Free with ads / Rent / Buy.
      The old `build_phase4.py` used JustWatch's unofficial API, which now answers 403; it's kept but marked deprecated.
- [x] **Trailers**: compile now reads the best YouTube trailer straight from the TMDB cache, so it no longer depends on
      Phase 3's final merge step (before this only 10 site films had trailers)
- [x] Removed legacy `v1` sample data (old `content_001` ids) and the unused intelligenceEngine; Developers page documents the real files

## Running now

- [ ] **Phase 3 trailers** (`build_phase3_tmdb.py`, "Phase 3 trailers" terminal tab): fetching the last ~36K low-vote films,
  which rarely have trailers (~7%). It doesn't block the site any more. When it finishes, a recompile picks up the extras.

## Remaining

1. [ ] **Refresh data occasionally.** To pick up new offers, trailers and films:
   delete `movie-data-builder/cache/tmdb_providers/` (offers go stale), rerun `build_phase4_tmdb.py`, then
   `python data-builder/compile_frontend_data.py --top 50000`, `npm run build`, commit and push.
2. [ ] **Optional: person biographies.** TMDB `/person/{id}` has bios and birthplaces; another fetch (~380K people) if wanted.
3. [ ] **Optional: movi.dhurta.org.** GitHub Pages serves one custom domain per repo, so DNS alone won't make the old address
   work. It would need a redirect from elsewhere (e.g. a tiny Pages repo for movi.dhurta.org whose page redirects to movi.guru)
   plus a CNAME `movi` → `prashantkeshr.github.io` at the dhurta.org DNS provider.
