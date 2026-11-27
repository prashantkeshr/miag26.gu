import json
import logging
from collections import defaultdict
from pathlib import Path

logger = logging.getLogger(__name__)


def _shard(canonical_id):
    # MOV-00000001 → '00'
    return canonical_id.split('-')[1][:2]


def _write_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def export_movies(movies, output_dir):
    shards = defaultdict(list)
    for m in movies:
        shards[_shard(m['id'])].append(m)

    out = Path(output_dir) / 'movies'
    out.mkdir(parents=True, exist_ok=True)

    for key, items in shards.items():
        _write_json(out / f'{key}.json', items)

    logger.info(f"  {len(movies):,} movies → {len(shards)} shard files")


def export_people(people, output_dir):
    shards = defaultdict(list)
    for p in people:
        shards[_shard(p['id'])].append(p)

    out = Path(output_dir) / 'people'
    out.mkdir(parents=True, exist_ok=True)

    for key, items in shards.items():
        _write_json(out / f'{key}.json', items)

    logger.info(f"  {len(people):,} people → {len(shards)} shard files")


def export_mappings(imdb_map, wikidata_map, output_dir):
    out = Path(output_dir) / 'mappings'
    out.mkdir(parents=True, exist_ok=True)

    _write_json(out / 'imdb_to_canonical.json', imdb_map)
    _write_json(out / 'wikidata_to_canonical.json', wikidata_map)
    logger.info(f"  {len(imdb_map):,} IMDb mappings, {len(wikidata_map):,} Wikidata mappings")


def export_search_index(movies, output_dir):
    out = Path(output_dir) / 'search'
    out.mkdir(parents=True, exist_ok=True)

    index = [
        {
            'id': m['id'],
            't': m['title']['primary'],
            'y': m['release'].get('year'),
            'a': [a['title'] for a in m['title'].get('aliases', [])[:5]],
        }
        for m in movies
    ]
    _write_json(out / 'titles.json', index)
    logger.info(f"  Search index: {len(index):,} entries")


def export_manifest(stats, output_dir):
    _write_json(
        Path(output_dir) / 'manifest.json',
        {
            'version':    '1.0.0',
            'built_at':   stats['built_at'],
            'sources':    ['imdb', 'wikidata'],
            'counts': {
                'movies':           stats['movies'],
                'people':           stats['people'],
                'wikidata_matched': stats['wikidata_matched'],
            },
        }
    )
    logger.info("  manifest.json written")
