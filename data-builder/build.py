"""
MOVI Data Builder — Phase 1: IMDb + Wikidata canonical dataset

Usage:
  python build.py                      # full build
  python build.py --limit 1000         # test with 1000 movies
  python build.py --no-wikidata        # IMDb only (no network calls)
  python build.py --limit 500 --no-wikidata
"""

import argparse
import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)


def load_config():
    with open('config/settings.json', 'r', encoding='utf-8') as f:
        return json.load(f)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit',       type=int,  default=None, help='Max movies to process')
    parser.add_argument('--no-wikidata', action='store_true',     help='Skip Wikidata enrichment')
    args = parser.parse_args()

    config      = load_config()
    imdb_dir    = config['imdb_dir']
    cache_dir   = config['cache_dir']
    output_dir  = config['output_dir']
    title_types = config.get('title_types', ['movie'])
    delay       = config.get('wikidata_delay_seconds', 0.5)
    batch_size  = config.get('wikidata_batch_size', 50)
    max_movies  = args.limit or config.get('max_movies')

    Path(cache_dir).mkdir(parents=True, exist_ok=True)
    Path(output_dir).mkdir(parents=True, exist_ok=True)

    logger.info("=" * 60)
    logger.info("MOVI Data Builder  —  Phase 1: IMDb + Wikidata")
    if max_movies:
        logger.info(f"  MODE: test run, limit={max_movies}")
    if args.no_wikidata:
        logger.info("  MODE: IMDb only (--no-wikidata)")
    logger.info("=" * 60)

    # ── Stage 1: Load IMDb ──────────────────────────────────────
    from src.imdb_reader import load_imdb, load_people

    logger.info("\n[Stage 1] Loading IMDb dataset...")
    imdb_movies = load_imdb(imdb_dir, title_types=title_types, max_movies=max_movies)
    imdb_people = load_people(imdb_dir)

    # ── Stage 2: Wikidata ID matching ───────────────────────────
    imdb_to_qid = {}

    if not args.no_wikidata:
        from src.wikidata_client import WikidataClient

        logger.info("\n[Stage 2] Matching IMDb IDs → Wikidata Q-IDs...")
        logger.info(f"  Titles to match: {len(imdb_movies):,}")
        logger.info("  NOTE: first run queries Wikidata; results cached for future runs.")

        client = WikidataClient(cache_dir, batch_size=batch_size, delay=delay)
        imdb_to_qid = client.batch_lookup_imdb_ids(list(imdb_movies.keys()))
        client.save_qid_cache()

        matched = len(imdb_to_qid)
        total   = len(imdb_movies)
        logger.info(f"  Matched {matched:,} / {total:,} ({matched/total*100:.1f}%)")
    else:
        logger.info("\n[Stage 2] Skipped (--no-wikidata)")

    # ── Stage 3: Wikidata enrichment (batch: 50 entities per API call) ──────────
    enrichments = {}

    if not args.no_wikidata and imdb_to_qid:
        from src.wikidata_client import WikidataClient
        from src.enricher import enrich_movie

        logger.info("\n[Stage 3] Fetching Wikidata entity enrichment (batch mode)...")
        client = WikidataClient(cache_dir, batch_size=batch_size, delay=delay)

        # Build ordered list of (tconst, qid) pairs
        pairs = list(imdb_to_qid.items())
        total = len(pairs)

        # Skip already-cached entities upfront
        cached_count = sum(
            1 for _, qid in pairs
            if (client.entity_dir / f'{qid}.json').exists()
        )
        logger.info(f"  {cached_count:,} already cached, {total - cached_count:,} to fetch")

        # Process in batches of 50
        BATCH = 50
        for i in range(0, total, BATCH):
            chunk       = pairs[i:i + BATCH]
            qids        = [qid for _, qid in chunk]
            entities    = client.get_entities_batch(qids)

            for tconst, qid in chunk:
                enrichments[tconst] = enrich_movie(entities.get(qid, {}))

            done = i + len(chunk)
            if done % 5000 == 0 or done == total:
                cached_now = sum(
                    1 for _, qid in pairs
                    if (client.entity_dir / f'{qid}.json').exists()
                )
                logger.info(
                    f"  Enriched {done:,}/{total:,} ({done/total*100:.1f}%) "
                    f"— {cached_now:,} entities cached"
                )

        logger.info(f"  Enrichment complete: {len(enrichments):,} records")
    else:
        logger.info("\n[Stage 3] Skipped")

    # ── Stage 4: Merge ──────────────────────────────────────────
    from src.merger import merge_movie, merge_person

    logger.info("\n[Stage 4] Merging records...")
    canonical_movies  = []
    imdb_map          = {}
    wikidata_map      = {}

    for i, (tconst, imdb_rec) in enumerate(imdb_movies.items()):
        qid        = imdb_to_qid.get(tconst)
        enrichment = enrichments.get(tconst, {})
        movie      = merge_movie(imdb_rec, enrichment, movie_index=i + 1, qid=qid)

        canonical_movies.append(movie)
        imdb_map[tconst] = movie['id']
        if qid:
            wikidata_map[qid] = movie['id']

    # Only export people referenced by at least one movie
    referenced = set()
    for m in canonical_movies:
        for nconst in m['people']['directors'] + m['people']['writers'] + m['people']['cast']:
            referenced.add(nconst)

    canonical_people = []
    for j, nconst in enumerate(referenced):
        if nconst in imdb_people:
            canonical_people.append(merge_person(imdb_people[nconst], person_index=j + 1))

    logger.info(f"  Movies merged : {len(canonical_movies):,}")
    logger.info(f"  People merged : {len(canonical_people):,}")

    # ── Stage 5: Export ─────────────────────────────────────────
    from src.exporter import (
        export_movies, export_people, export_mappings,
        export_search_index, export_manifest,
    )

    logger.info("\n[Stage 5] Exporting JSON files...")
    export_movies(canonical_movies, output_dir)
    export_people(canonical_people, output_dir)
    export_mappings(imdb_map, wikidata_map, output_dir)
    export_search_index(canonical_movies, output_dir)
    export_manifest(
        {
            'built_at':         datetime.now(timezone.utc).isoformat(),
            'movies':           len(canonical_movies),
            'people':           len(canonical_people),
            'wikidata_matched': len(imdb_to_qid),
        },
        output_dir,
    )

    # ── Summary ─────────────────────────────────────────────────
    logger.info("\n" + "=" * 60)
    logger.info("BUILD COMPLETE")
    logger.info(f"  Movies          : {len(canonical_movies):,}")
    logger.info(f"  People          : {len(canonical_people):,}")
    logger.info(f"  Wikidata matched: {len(imdb_to_qid):,}")
    logger.info(f"  Output          : {output_dir}/")
    logger.info("=" * 60)


if __name__ == '__main__':
    main()
