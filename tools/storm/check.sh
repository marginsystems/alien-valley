#!/bin/sh
# Tests, the build and a few stills on a Mergestorm machine: sh tools/storm/check.sh [what shots.mjs takes]
exec mergestorm run --wait 1800 --fetch 'shots/storm/**' -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -5 /tmp/pw.log; npm test 2>&1 | grep -vE '^# (Subtest|cancelled|skipped|todo)|duration_ms|^ *(---|\.\.\.)|type:' | tail -60; npx vite build 2>&1 | tail -4; node tools/storm/shots.mjs $*"
