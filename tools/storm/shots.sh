#!/bin/sh
# Stills on a Mergestorm machine, back into shots/storm: sh tools/storm/shots.sh [names] [w=1280] [h=720] [q=1] [list=file]
exec mergestorm run --wait 1800 --fetch 'shots/storm/**' -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -5 /tmp/pw.log; node tools/storm/shots.mjs $*"
