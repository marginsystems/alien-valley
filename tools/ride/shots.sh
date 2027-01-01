#!/bin/sh
exec mergestorm run --wait 1800 --fetch 'shots/ride/**' -- "rm -rf shots/ride; export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1; node tools/ride/shots.ts $*"
