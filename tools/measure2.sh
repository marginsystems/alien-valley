#!/bin/sh
# Made ground and the real valley side by side on one machine: sh tools/measure2.sh [first seed] [how many] name
mergestorm run --wait 1800 -- "(sh tools/measure.sh ${1:-1} ${2:-3} > /tmp/a.txt) ; (GROUND=valley sh tools/measure.sh ${1:-1} ${2:-3} > /tmp/b.txt); echo MADE; cat /tmp/a.txt; echo VALLEY; cat /tmp/b.txt" > $3 2>&1
grep " H " $3 | cut -c1-230
