#!/usr/bin/env python3
"""
Release languages per country (which language versions a film came out in: Avengers: Endgame in India
was English, Hindi, Tamil and Telugu), from IMDb's title.akas regional titles.

IMDb also generated a transliterated title in several big languages (Hindi, Japanese, French…) for
millions of titles; those rows have no release type, so for those languages only typed rows count.
Smaller languages keep untyped rows too (RRR's Kannada and Malayalam titles are untyped).

Reads  : imdb_dir/title.akas.tsv.gz, movi/public/data/content/*.json (site films, for IMDb ids),
         cache/tv_imdb.json (site series)
Writes : movie-data-builder/cache/release_languages.json   {"tt4154796": {"IN": ["en", "hi", "ta", "te"], ...}}

compile_frontend_data.py adds these to each film as `releaseLanguages`.

Usage: python build_release_languages.py
"""
import csv
import gzip
import json
import logging
import sys
from collections import defaultdict
from pathlib import Path

logging.basicConfig(level=logging.INFO, format='%(asctime)s  %(message)s', datefmt='%H:%M:%S')
log = logging.getLogger(__name__)
csv.field_size_limit(min(sys.maxsize, 2147483647))

HERE = Path(__file__).parent
CONTENT_DIR = HERE.parent / 'public' / 'data' / 'content'
OUT = Path('C:/Users/prash/OneDrive/Projects/Claude project/movie-data-builder/cache/release_languages.json')
MARKETS = {'IN', 'US', 'GB', 'JP', 'KR', 'AU'}
NULL = '\\N'
# Languages IMDb bulk-generated untyped titles in (millions of rows each): only typed rows are evidence
BULK = {'hi', 'ja', 'fr', 'es', 'de', 'it', 'pt', 'en'}
INDIC = {'hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'gu', 'pa', 'or', 'as', 'ur'}
# IMDb uses ISO 639-3 for Chinese varieties
RENAME = {'cmn': 'zh', 'yue': 'yue'}


def main():
    imdb_dir = Path(json.loads((HERE / 'config' / 'settings.json').read_text(encoding='utf-8'))['imdb_dir'])
    site = set()
    for shard in CONTENT_DIR.glob('*.json'):
        for c in json.loads(shard.read_text(encoding='utf-8')):
            imdb = next((e['id'] for e in (c.get('externalIds') or []) if e.get('source') == 'imdb'), None)
            if imdb:
                site.add(imdb)
    n_films = len(site)
    # TV series too (Phase 7 list)
    tv_list = OUT.parent / 'tv_imdb.json'
    if tv_list.exists():
        site.update(s['imdb'] for s in json.loads(tv_list.read_text(encoding='utf-8')))
    log.info(f'{n_films:,} site films and {len(site) - n_films:,} series; scanning title.akas …')

    found: dict[str, dict[str, list]] = defaultdict(lambda: defaultdict(list))
    with gzip.open(imdb_dir / 'title.akas.tsv.gz', 'rt', encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            tid, region, lang = r['titleId'], r['region'], r['language']
            if tid not in site or region not in MARKETS or lang == NULL or lang.startswith('q'):
                continue
            if lang in BULK and r['types'] == NULL:
                continue
            # India: IMDb shows English titles under Indian-language labels ("Breaking Bad" as hi, imdbDisplay)
            # for thousands of titles. Evidence of a real version: a title in the language's own script (or a
            # transliteration with diacritics), a 'dubbed version' note, or a release type other than display.
            if region == 'IN' and lang in INDIC and r['title'].isascii()                     and 'dubbed' not in r['attributes'] and r['types'] in (NULL, 'imdbDisplay'):
                continue
            lang = RENAME.get(lang, lang)
            langs = found[tid][region]
            if lang not in langs:
                langs.append(lang)

    out = {tid: dict(regions) for tid, regions in found.items()}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    india = sum(1 for r in out.values() if len(r.get('IN', [])) > 1)
    log.info(f'{len(out):,} films with release languages; {india:,} released in India in 2+ languages → {OUT.name}')
    for tid in ('tt4154796', 'tt8178634', 'tt1375666', 'tt0903747', 'tt9544034'):
        log.info(f'  {tid}: {out.get(tid)}')


if __name__ == '__main__':
    main()
