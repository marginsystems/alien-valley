#!/bin/sh
exec mergestorm run --size nvidia --wait 1800 --fetch "$1/**" -- "npx vite build 2>&1 | grep -iE 'error|built'; $2"
