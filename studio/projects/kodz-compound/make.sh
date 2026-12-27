#!/bin/bash
# Draws every frame, builds the sound and joins them: bash make.sh  (about 30 minutes). Needs footage/vo.mp3 and footage/name.mp3
set -e; cd "$(dirname "$0")"; export NODE_PATH=$(npm root -g); mkdir -p renders
../../.venv/bin/python 3d/glyphs.py # needs: .venv/bin/pip install uharfbuzz fonttools
for i in 0 1 2; do node 3d/render.mjs renders/frames --from $i --step 3 & done; wait
../../.venv/bin/python sound.py
ffmpeg -v error -y -framerate 30 -i renders/frames/%04d.jpg -i assets/mix.wav -vf "scale=1080:1920:flags=lanczos:out_color_matrix=bt709:out_range=tv,unsharp=5:5:.5,format=yuv420p" -c:v libx264 -preset slow -crf 16 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 256k -movflags +faststart renders/kodz-compound.mp4
