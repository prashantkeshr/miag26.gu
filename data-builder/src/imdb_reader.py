import gzip
import csv
import os
import sys
import logging
from collections import defaultdict

logger = logging.getLogger(__name__)

# Some IMDb fields (especially akas) exceed the default 131072-char limit
csv.field_size_limit(min(sys.maxsize, 2147483647))


def _null(v):
    return None if v == '\\N' else v


def read_tsv_gz(filepath):
    with gzip.open(filepath, 'rt', encoding='utf-8') as f:
        reader = csv.DictReader(f, delimiter='\t')
        for row in reader:
            yield {k: _null(v) for k, v in row.items()}


def load_imdb(imdb_dir, title_types=None, max_movies=None):
    if title_types is None:
        title_types = ['movie']

    # --- title.basics ---
    logger.info("Reading title.basics...")
    movies = {}
    for row in read_tsv_gz(os.path.join(imdb_dir, 'title.basics.tsv.gz')):
        if row['titleType'] not in title_types:
            continue
        tconst = row['tconst']
        movies[tconst] = {
            'tconst': tconst,
            'type': row['titleType'],
            'primary_title': row['primaryTitle'],
            'original_title': row['originalTitle'],
            'year': int(row['startYear']) if row['startYear'] else None,
            'runtime_minutes': int(row['runtimeMinutes']) if row['runtimeMinutes'] else None,
            'genres': row['genres'].split(',') if row['genres'] else [],
            'aliases': [],
            'directors': [],
            'writers': [],
            'cast': [],
            'rating': None,
            'votes': None,
        }
        if max_movies and len(movies) >= max_movies:
            break
    logger.info(f"  {len(movies):,} titles of type(s): {title_types}")

    # --- title.ratings ---
    logger.info("Reading title.ratings...")
    matched = 0
    for row in read_tsv_gz(os.path.join(imdb_dir, 'title.ratings.tsv.gz')):
        if row['tconst'] in movies:
            movies[row['tconst']]['rating'] = float(row['averageRating'])
            movies[row['tconst']]['votes'] = int(row['numVotes'])
            matched += 1
    logger.info(f"  {matched:,} ratings matched")

    # --- title.akas ---
    logger.info("Reading title.akas...")
    aka_count = 0
    for row in read_tsv_gz(os.path.join(imdb_dir, 'title.akas.tsv.gz')):
        tconst = row['titleId']
        if tconst not in movies:
            continue
        movies[tconst]['aliases'].append({
            'title': row['title'],
            'region': row['region'],
            'language': row['language'],
            'is_original': row['isOriginalTitle'] == '1',
        })
        aka_count += 1
    logger.info(f"  {aka_count:,} aliases loaded")

    # --- title.crew ---
    logger.info("Reading title.crew...")
    crew_count = 0
    for row in read_tsv_gz(os.path.join(imdb_dir, 'title.crew.tsv.gz')):
        tconst = row['tconst']
        if tconst not in movies:
            continue
        if row['directors']:
            movies[tconst]['directors'] = [d for d in row['directors'].split(',') if d]
        if row['writers']:
            movies[tconst]['writers'] = [w for w in row['writers'].split(',') if w]
        crew_count += 1
    logger.info(f"  {crew_count:,} crew records matched")

    # --- title.principals ---
    logger.info("Reading title.principals...")
    principals = defaultdict(list)
    for row in read_tsv_gz(os.path.join(imdb_dir, 'title.principals.tsv.gz')):
        if row['tconst'] not in movies:
            continue
        principals[row['tconst']].append({
            'nconst': row['nconst'],
            'ordering': int(row['ordering']),
            'category': row['category'],
        })

    for tconst, entries in principals.items():
        entries.sort(key=lambda x: x['ordering'])
        cast = [
            e['nconst'] for e in entries
            if e['category'] in ('actor', 'actress', 'self')
        ]
        movies[tconst]['cast'] = cast[:10]
    logger.info(f"  principals loaded for {len(principals):,} titles")

    return movies


def load_people(imdb_dir):
    logger.info("Reading name.basics...")
    people = {}
    for row in read_tsv_gz(os.path.join(imdb_dir, 'name.basics.tsv.gz')):
        people[row['nconst']] = {
            'nconst': row['nconst'],
            'name': row['primaryName'],
            'birth_year': int(row['birthYear']) if row['birthYear'] else None,
            'death_year': int(row['deathYear']) if row['deathYear'] else None,
            'professions': row['primaryProfession'].split(',') if row['primaryProfession'] else [],
            'known_for': row['knownForTitles'].split(',') if row['knownForTitles'] else [],
        }
    logger.info(f"  {len(people):,} people loaded")
    return people
