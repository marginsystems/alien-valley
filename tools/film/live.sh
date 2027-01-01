#!/bin/sh
exec mergestorm run --size nvidia --wait 1800 --fetch "shots/$1/**" -- "npx vite build 2>&1 | grep -iE 'error|built'; node tools/film/live.ts shots/$1/wide 1720 968; node tools/film/live.ts shots/$1/phone 390 844"
