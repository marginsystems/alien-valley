#!/bin/bash
# On a Mergestorm machine: tests, timings and stills in one go. The stills to take are the arguments.
export PLAYWRIGHT_BROWSERS_PATH=/tmp/pw
[ -d /tmp/pw ] || npx playwright install --with-deps chromium-headless-shell > /tmp/pw.log 2>&1 || tail -20 /tmp/pw.log
(timeout 200 node --test 'test/skin/*.test.js' > /tmp/t.log 2>&1; grep -E '^ *not ok|note|^# (pass|fail)|Error|bare|misses|scales were' /tmp/t.log | head -30) &
if [ -n "$TIMES" ]; then timeout 200 node --cpu-prof --cpu-prof-dir=/tmp/prof tools/skin/time.mjs; node -e "const f=require('fs'),p=JSON.parse(f.readFileSync('/tmp/prof/'+f.readdirSync('/tmp/prof').pop())),n=new Map(p.nodes.map(x=>[x.id,x])),s={};p.samples.forEach((id,i)=>{const c=n.get(id).callFrame,k=c.functionName+':'+c.lineNumber+' '+c.url.split('/').pop();s[k]=(s[k]||0)+p.timeDeltas[i]/1000});console.log(Object.entries(s).sort((a,b)=>b[1]-a[1]).slice(0,12).map(e=>Math.round(e[1])+' '+e[0]).join('\n'))"; fi
rm -rf shots
[ $# -gt 0 ] && timeout 400 node tools/skin/shoot.mjs --size "${SIZE:-960x540}" "$@" 2>&1 | cut -c1-1500
wait
