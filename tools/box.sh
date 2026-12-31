#!/bin/sh
# Builds the page on a test machine and runs a script against it: sh tools/box.sh shots/name "node tools/game/around.mjs shots/name 0 0"
exec mergestorm run --wait 1800 --fetch "$1/**" -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1; npx vite build 2>&1 | grep -iE 'error|built'; $2"
