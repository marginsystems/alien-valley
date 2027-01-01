#!/bin/sh
exec mergestorm run --wait 1800 --fetch 'shots/heat/**' -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -5 /tmp/pw.log; node tools/heat/shots.ts $*"
