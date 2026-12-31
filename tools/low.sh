#!/bin/sh
# The low animals over the valley's ridges, the hardest ground: sh tools/low.sh
for f in crawler skink crab hexer; do GROUND=valley node tools/measure.mjs 1 4 $f > /tmp/low-$f.txt 2>&1 & done; wait; cat /tmp/low-crawler.txt /tmp/low-skink.txt /tmp/low-crab.txt /tmp/low-hexer.txt | grep " H "
