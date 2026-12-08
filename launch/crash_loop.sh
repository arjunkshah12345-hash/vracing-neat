#!/usr/bin/env bash
# 7 s vertical loop: generation 70 crashes at a corner, generation 420 takes the same corner flat out.
set -euo pipefail
G=${1:-/tmp/ghosts.json}; OUT=${2:-/tmp/crash-loop.mp4}; FB=/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf
python3 launch/topdown.py $G /tmp/cl_a.mp4 --cars 70:p1,70:p2 --ticks 150:426 --speed 1 --size 1080x1920 --follow 0 --zoom 2.4 --tags
python3 launch/topdown.py $G /tmp/cl_b.mp4 --cars 420:p1,420:p2 --ticks 190:334 --speed 1 --size 1080x1920 --follow 0 --zoom 2.4 --tags
T=$(mktemp -d); printf 'Generation 70' > $T/a; printf 'CRASHED.' > $T/b; printf 'Generation 420' > $T/c; printf 'same corner, flat out.' > $T/d; printf 'NEAT · 420 generations · vracing.vercel.app' > $T/k
ffmpeg -v error -y -i /tmp/cl_a.mp4 -i /tmp/cl_b.mp4 -filter_complex "
[0:v]drawtext=fontfile=$FB:textfile=$T/a:fontsize=96:fontcolor=0xf4fff7:x=70:y=230,
drawtext=fontfile=$FB:textfile=$T/b:fontsize=170:fontcolor=0xff5050:x=(w-tw)/2:y=1000:enable='gte(t,3.3)'[a];
[1:v]drawtext=fontfile=$FB:textfile=$T/c:fontsize=96:fontcolor=0x39ff6a:x=70:y=230,
drawtext=fontfile=$FB:textfile=$T/d:fontsize=56:fontcolor=0x8fe6aa:x=70:y=350[b];
[a][b]concat=n=2:v=1:a=0,drawtext=fontfile=$FB:textfile=$T/k:fontsize=26:fontcolor=0x6b8577:x=70:y=190[o]" \
  -map "[o]" -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart $OUT
echo done $OUT
