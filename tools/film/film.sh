#!/bin/sh
order=${5:-$(node -e "import('./src/film/shots.ts').then(m => console.log(m.order.join(' ')))")}
exec mergestorm run --size nvidia --wait 1800 --timeout 5400 --fetch "shots/$1/*.mp4" -- "npm i --no-save --no-audit --no-fund @ffmpeg-installer/ffmpeg 2>&1 | tail -1; npx vite build 2>&1 | grep -iE 'error|built'; export FFMPEG=module; node tools/film/reel.ts shots/$1 '$order' ${2:-30} ${3:-1280} ${4:-720} 0/2 & node tools/film/reel.ts shots/$1 '$order' ${2:-30} ${3:-1280} ${4:-720} 1/2; wait; node tools/film/cut.ts shots/$1 shots/$1/film.mp4 '$order' ${6:-20}"
