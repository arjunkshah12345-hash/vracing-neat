#!/usr/bin/env bash
# Vertical 1080x1920 cut of media/race-and-network.mp4 with captions.
# Usage: launch/vertical_cut.sh media/race-and-network.mp4 out.mp4
set -euo pipefail
IN=$1; OUT=$2; FB=/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf; FR=/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf
T=$(mktemp -d)
cap() { printf '%s' "$2" > $T/$1.txt; }
cap a1 "I bred an AI";        cap a2 "to beat this game's AI."
cap b1 "Zero lines of";       cap b2 "driving code."
cap c1 "Below: its brain,";   cap c2 "firing live."
cap d1 "4 laps vs";           cap d2 "Kimi K3.1 Pro  >> 6x"
cap e1 "Final lap.";          cap e2 "Still leading."
cap f1 "1st place.";          cap f2 "4.23 s ahead."
cap k  "NEAT · 65 neurons · 420 generations"
cap g  "github.com/arjunkshah12345-hash/vracing-neat"
line() { # id1 id2 start end color2
  echo "drawtext=fontfile=$FB:textfile=$T/$1.txt:fontsize=70:fontcolor=0xf4fff7:x=60:y=110:enable='between(t,$3,$4)',drawtext=fontfile=$FB:textfile=$T/$2.txt:fontsize=70:fontcolor=$5:x=60:y=196:enable='between(t,$3,$4)'"
}
CAPS="$(line a1 a2 0 3.5 0x39ff6a),$(line b1 b2 3.5 9 0x39ff6a),$(line c1 c2 9 16 0x39ff6a),$(line d1 d2 16 31 0xffb000),$(line e1 e2 31 44.1 0x39ff6a),$(line f1 f2 44.1 99 0x39ff6a)"
ffmpeg -v error -y -i "$IN" -filter_complex "
[0:v]split=3[s1][s2][s3];
[s1]trim=0:16,setpts=PTS-STARTPTS[a];
[s2]trim=16:106,setpts=(PTS-STARTPTS)/6,fps=30[b];
[s3]trim=106:125.1,setpts=PTS-STARTPTS[c];
[a][b][c]concat=n=3:v=1:a=0,split=2[v1][v2];
[v1]crop=960:540:0:0,scale=1080:608:flags=lanczos[game];
[v2]crop=520:540:960:0,scale=900:935:flags=lanczos[net];
color=c=0x0b0f0c:s=1080x1920:r=30[bg];
[bg][game]overlay=0:330:shortest=1[t1];
[t1][net]overlay=90:950,
drawbox=x=0:y=328:w=1080:h=2:color=0x39ff6a@0.8:t=fill,
drawbox=x=0:y=938:w=1080:h=2:color=0x39ff6a@0.8:t=fill,
drawtext=fontfile=$FR:textfile=$T/k.txt:fontsize=28:fontcolor=0x39ff6a:x=62:y=56,
$CAPS,
drawtext=fontfile=$FR:textfile=$T/g.txt:fontsize=24:fontcolor=0x6b8577:x=(w-tw)/2:y=1888[out]" \
 -map "[out]" -r 30 -c:v libx264 -pix_fmt yuv420p -crf 19 -preset slow -movflags +faststart "$OUT"
echo done "$OUT"
