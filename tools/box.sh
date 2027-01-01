#!/bin/sh
exec mergestorm run --wait 1800 --fetch "$1/**" -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1; npx vite build 2>&1 | grep -iE 'error|built'; $2"
