#!/bin/sh
# sh tools/sheets.sh name "views" per: contact sheets shots/name-1.jpg ... with one row per animal
cd "$(dirname "$0")/../shots" || exit 1
PY=/private/tmp/claude-501/s/998618023862/scratchpad/sticks/py/bin/python
$PY - "$1" "$2" "${3:-4}" <<'PY'
import sys, glob, os, subprocess
name, views, per = sys.argv[1], sys.argv[2].split(), int(sys.argv[3])
ids = sorted({os.path.basename(f).rsplit('-', 1)[0] for f in glob.glob(f'{name}/*.jpg')}, key=lambda s: (int(s.split('-')[0]), s))
for k in range(0, len(ids), per):
    files = [f'{name}/{i}-{v}.jpg' for i in ids[k:k + per] for v in views]
    subprocess.run([sys.executable, '../tools/film/sheet.py', f'{name}-{k // per + 1}.jpg', str(len(views)), '640', *files], check=True); print(f'{name}-{k // per + 1}.jpg', ids[k:k + per])
PY
