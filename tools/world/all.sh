. tools/world/setup.sh
set -e
$PY tools/world/bake.py
mv public/world/cover.webp tools/world/first/cover.webp
cp public/world/top.bin public/world/top.json public/world/placed.bin public/world/day1_stones.bin public/world/day2_stones.bin tools/world/first/
$PY tools/world/far.py
node tools/world/starts.ts
