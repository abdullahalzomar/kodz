#!/usr/bin/env bash
# bash render.sh <film> test 0,1.5,3   -> sheet_<film>.jpg
# bash render.sh <film> full [fps]     -> <film>.mp4 (يضيف mix_<film>.wav إن وجد)
set -euo pipefail
cd "$(dirname "$0")"; export G=$(npm root -g); n=$1; mode=$2
if [ -f "$n.js" ]; then
  rm -f "b_$n.js"   # حتى لا يُرندر بناء قديم إذا فشل البناء
  NODE_PATH=../node_modules ../node_modules/.bin/esbuild "$n.js" --bundle --format=iife --loader:.json=json --outfile="b_$n.js" --log-level=warning
fi
if [ "$mode" = test ]; then
  rm -rf "st_$n"; node render.mjs "$n" t "$3"
  ffmpeg -v error -y -pattern_type glob -i "st_$n/*.jpg" -vf scale=270:-1,tile=8x3 -frames:v 1 "sheet_$n.jpg"; exit
fi
rm -rf "o_$n"; P=()
for k in 0 1 2 3; do node render.mjs "$n" v 0 $k 4 & P+=($!); done
for p in "${P[@]}"; do wait "$p"; done
A=(); [ -f "mix_$n.wav" ] && A=(-i "mix_$n.wav" -c:a aac -b:a 256k -shortest)
ffmpeg -v error -y -framerate "${3:-30}" -i "o_$n/%04d.jpg" "${A[@]}" -c:v libx264 -preset fast -crf 17 -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p -r "$([ "${3:-30}" = 12 ] && echo 24 || echo 30)" -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart "$n.mp4"
