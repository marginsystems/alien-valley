#!/bin/sh
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw
[ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1
