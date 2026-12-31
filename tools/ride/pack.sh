#!/bin/sh
# Packs the crawler on a test machine, never on a laptop: sh tools/ride/pack.sh
# It takes the machine from our own MIT game caldera-run at the commit below.
exec mergestorm run --wait 1800 --fetch 'public/ride/**' -- "[ -d /tmp/caldera-run ] || git clone -q https://github.com/marginsystems/caldera-run /tmp/caldera-run; git -C /tmp/caldera-run checkout -q d6d161bdd21b40dd14eafbe836c37f1e58114244 && (cd tools/ride && npm install --no-audit --no-fund --no-package-lock 2>&1 | tail -3) && node tools/ride/pack.mjs /tmp/caldera-run public/ride"
