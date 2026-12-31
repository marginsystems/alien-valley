#!/bin/sh
# The whole film on a machine with a graphics card: sh tools/film/film.sh name fps width height ["shots"] [crf]
order=${5:-$(node -e "import('./src/film/shots.js').then(m => console.log(m.order.join(' ')))")}
exec mergestorm run --size nvidia --wait 1800 --fetch "shots/$1/*.mp4" -- "npm i --no-save --no-audit --no-fund @ffmpeg-installer/ffmpeg 2>&1 | tail -1; npx vite build 2>&1 | grep -iE 'error|built'; FFMPEG=module node tools/film/reel.mjs shots/$1 '$order' ${2:-30} ${3:-1280} ${4:-720} && node tools/film/cut.mjs shots/$1 shots/$1/film.mp4 '$order' ${6:-20}"
