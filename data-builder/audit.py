import json

with open('output/movies/00.json', 'r', encoding='utf-8') as f:
    movies = json.load(f)

total = len(movies)
has_tmdb      = sum(1 for m in movies if m.get('external_ids', {}).get('tmdb'))
has_countries = sum(1 for m in movies if m.get('countries'))
has_languages = sum(1 for m in movies if m.get('languages'))
has_aliases   = sum(1 for m in movies if m['title'].get('aliases'))
has_rating    = sum(1 for m in movies if m.get('rating'))
has_franchise = sum(1 for m in movies if m.get('franchise'))

print(f"Total movies    : {total:,}")
print(f"Has TMDB ID     : {has_tmdb:,} ({has_tmdb/total*100:.1f}%)")
print(f"Has countries   : {has_countries:,} ({has_countries/total*100:.1f}%)")
print(f"Has languages   : {has_languages:,} ({has_languages/total*100:.1f}%)")
print(f"Has aliases     : {has_aliases:,} ({has_aliases/total*100:.1f}%)")
print(f"Has IMDb rating : {has_rating:,} ({has_rating/total*100:.1f}%)")
print(f"Has franchise   : {has_franchise:,} ({has_franchise/total*100:.1f}%)")

for m in movies:
    if m.get('external_ids', {}).get('tmdb'):
        print(f"\nSample: {m['title']['primary']} ({m['release']['year']}) -> TMDB: {m['external_ids']['tmdb']}")
        break
