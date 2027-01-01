#!/bin/sh
[ -d /tmp/sharp/node_modules/sharp ] || { mkdir -p /tmp/sharp && (cd /tmp/sharp && npm init -y > /dev/null && npm install --no-audit --no-fund sharp > /tmp/sharp.log 2>&1); }
node --max-old-space-size=5000 tools/pod/bake.ts ${1:-24} ${2:-pod} $3
