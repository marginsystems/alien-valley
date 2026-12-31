#!/bin/sh
# Motion strips on a test machine: sh tools/strips.sh name "seed:form:pace ..." mode frames
# The list is split in two halves that run side by side.
name=$1; mode=${3:-plain}; views=${4:-8}
set -- $2; a=""; b=""; i=0; for s in "$@"; do if [ $((i % 2)) = 0 ]; then a="$a $s"; else b="$b $s"; fi; i=$((i + 1)); done
exec mergestorm run --wait 1800 --fetch "shots/$name/**" -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -5 /tmp/pw.log; npx vite build 2>&1 | grep -iE 'error|built' ; (timeout 500 node tools/film/strip.mjs shots/$name '$(echo $a)' $mode $views & [ -n '$(echo $b)' ] && timeout 500 node tools/film/strip.mjs shots/$name '$(echo $b)' $mode $views & wait)"
