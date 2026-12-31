#!/bin/sh
# Films takes at Full HD on an 8 processor machine, two at a time, and brings back one film per take:
# sh tools/game/film.sh shots/name "take:from-to take" [fps]
exec mergestorm run --size full --wait 1800 --timeout 7200 --fetch "$1/*.mp4" -- "npx playwright install chromium-headless-shell >/dev/null 2>&1; npm i --no-save @ffmpeg-installer/ffmpeg >/dev/null 2>&1; npx vite build > /tmp/vite-build.log 2>&1 || { cat /tmp/vite-build.log; exit 1; }; grep -iE 'error|built' /tmp/vite-build.log; mkdir -p $1; (pids=; for p in 0 1; do FFMPEG=module node tools/game/film.mjs $1 '$2' ${3:-60} 1920 1080 \$p/2 & pids=\"\$pids \$!\"; done; s=0; for q in \$pids; do wait \$q || s=1; done; exit \$s)"
