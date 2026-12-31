#!/bin/sh
# All kinds side by side: sh tools/measure.sh [first seed] [how many]
for f in strider runner grazer crawler hexer skink strand crab giant; do node tools/measure.mjs ${1:-1} ${2:-2} $f > /tmp/measure-$f.txt 2>&1 & done; wait
cat /tmp/measure-strider.txt /tmp/measure-runner.txt /tmp/measure-grazer.txt /tmp/measure-crawler.txt /tmp/measure-hexer.txt /tmp/measure-skink.txt /tmp/measure-strand.txt /tmp/measure-crab.txt /tmp/measure-giant.txt | grep -v "in range"
