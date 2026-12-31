#!/bin/sh
# On a test machine, before a browser run: Chromium into /tmp/pw. Source it.
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw
[ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1
