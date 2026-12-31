#!/bin/sh
# Pictures of motion for review: sh tools/review.sh name fps1 fps2 [width]. Uses tools/film/test1.json and test2.json side by side.
W=${4:-560}; H=$((W * 9 / 16))
mergestorm run --wait 1800 --fetch "shots/$1/**" -- "export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw; [ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1; npx vite build 2>&1 | grep -iE 'error|built'; timeout 560 node tools/film/reel.mjs shots/$1 tools/film/test1.json $2 $W $H & sleep 5; timeout 560 node tools/film/reel.mjs shots/$1 tools/film/test2.json $3 $W $H; wait" 2>&1 | grep -E "ms$|rror|page:|did not run" | cut -c1-300
cd shots/$1 && for d in *; do /private/tmp/claude-501/s/998618023862/scratchpad/sticks/py/bin/python ../../tools/film/sheet.py ../$1-$d.jpg 4 560 $d/*.jpg; done; ls -d ../$1-*.jpg
