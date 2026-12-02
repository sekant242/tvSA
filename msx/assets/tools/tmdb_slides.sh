#!/bin/sh
# Picks the 12 TMDB backdrops used by slides.json (from three public lists).
set -e
cd "$(dirname "$0")/.."
KEY=${TMDB_KEY:-4ef0d7355d9ffb5151e987764708ce96}
curl -fsS "https://api.themoviedb.org/3/movie/top_rated?api_key=$KEY&language=ru-RU&page=1" -o /tmp/tr.json
curl -fsS "https://api.themoviedb.org/3/movie/popular?api_key=$KEY&language=ru-RU&page=7"  -o /tmp/po.json
curl -fsS "https://api.themoviedb.org/3/tv/top_rated?api_key=$KEY&language=ru-RU&page=1"   -o /tmp/tv.json
python3 - <<'PY'
import json
out = []
for f, fields in (('/tmp/tr.json', ('title', 'release_date')), ('/tmp/po.json', ('title', 'release_date')), ('/tmp/tv.json', ('name', 'first_air_date'))):
    d = json.load(open(f, encoding='utf-8'))
    for r in d['results']:
        if not r.get('backdrop_path') or not r.get('vote_average'):
            continue
        out.append({
            'image': 'https://image.tmdb.org/t/p/w1280' + r['backdrop_path'],
            'headline': r[fields[0]],
            'year': (r.get(fields[1]) or '')[:4],
            'totalStars': 'none', 'card': r.get('overview') or '',
        })
seen, slides = set(), []
for s in out:
    if s['image'] in seen:
        continue
    seen.add(s['image'])
    slides.append(s)
    if len(slides) == 12:
        break
json.dump({'type': 'slideshow', 'slides': slides}, open('slides.json', 'w'), ensure_ascii=False, indent=1)
print(len(slides), 'slides')
PY
