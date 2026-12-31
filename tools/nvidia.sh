#!/bin/sh
# Builds and runs a script on a machine with a graphics card: sh tools/nvidia.sh shots/name "node tools/game/speed.mjs shots/name"
exec mergestorm run --size nvidia --wait 1800 --fetch "$1/**" -- "npx vite build 2>&1 | grep -iE 'error|built'; $2"
