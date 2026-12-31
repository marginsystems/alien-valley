#!/bin/sh
# Bakes the suit on a test machine. meshoptimizer (MIT) makes the lighter versions, only here, never in the game.
set -e
mkdir -p /tmp/meshopt && (cd /tmp/meshopt && [ -d node_modules/meshoptimizer ] || (cd /tmp/meshopt && npm init -y >/dev/null && npm i --no-audit --no-fund meshoptimizer@1.0.1 >/dev/null 2>&1 || npm i --no-audit --no-fund meshoptimizer@1 >/dev/null))
MESHOPT=$(ls /tmp/meshopt/node_modules/meshoptimizer/meshopt_simplifier*.js | head -1) node tools/people/bake.mjs "$@"
