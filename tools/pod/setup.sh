#!/bin/sh
# Once per machine: the browser that draws the pictures.
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw
[ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -20 /tmp/pw.log
