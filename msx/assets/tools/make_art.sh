#!/bin/sh
# tmdb / favicon artwork generator for the tvSA MSX start page.
#   ./make_art.sh tmdb <tmdb_id> <name> <out.jpg>
#   ./make_art.sh icon <favicon>  <name> <out.jpg>
# Needs ImageMagick (convert); the output is 2:1 so it fits both the
# 2x2 tiles (area 16x4 = 4:1, cropped) and the 16:9 hero (cropped).
set -e
mode=${1:-}
out=${4:-}
case "$mode" in
  tmdb)
    id=$2
    convert "$(_tmp=$(mktemp); curl -fsS -m 20 "https://image.tmdb.org/t/p/w1280/${id}.jpg" -o "$_tmp" && echo "$_tmp")" \
      -resize '400x225^' -gravity center -extent 400x225 -quality 82 "$out" ;;
  icon)
    # favicon: flatten onto a dark background, then pad to 2:1
    convert "$2" -background '#101418' -flatten -resize '300x300>' \
      -gravity center -background '#101418' -extent 400x225 -quality 85 "$out" ;;
  *)
    echo "usage: $0 tmdb <id> <name> <out.jpg> | icon <favicon> <name> <out.jpg>" >&2; exit 2 ;;
esac
