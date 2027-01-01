#!/bin/sh
# on the machine: many.sh <out> <w> <h> <query> <list>...: one browser for each list
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -5 /tmp/pw.log
npx vite build 2>&1 | grep -iE 'error|built|rror:'; nproc
out=$1; w=$2; h=$3; q=$4; shift 4
for l in "$@"; do timeout 800 node tools/opening/film.ts "shots/$out" "$l" "$w" "$h" "$q" & done; wait
