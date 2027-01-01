#!/bin/sh
set -e
from=$1; to=$(cd "$(dirname "$0")/../.." && pwd)/public/drone; F="ffmpeg -hide_banner -loglevel error -y"; out="-ac 1 -ar 44100 -c:a libmp3lame -map_metadata -1"
mkdir -p "$to"
$F -i "$from/hum-3.mp3" -i "$from/hum-1.mp3" -filter_complex "[0]aformat=channel_layouts=mono,highpass=f=45,volume=-5dB[a];[1]aformat=channel_layouts=mono,highpass=f=650,highpass=f=650,volume=5dB[b];[a][b]amix=inputs=2:normalize=0,dynaudnorm=f=400:g=9:m=4:p=.6,volume=-4dB,alimiter=limit=.8" $out -b:a 112k "$to/hum.mp3"
$F -i "$from/scan-2.mp3" -af "aformat=channel_layouts=mono,highpass=f=120,dynaudnorm=f=300:g=7:m=30:p=.5,volume=2dB,alimiter=limit=.8" $out -b:a 112k "$to/scan.mp3"
once() { $F -i "$from/$1-$2.mp3" -af "aformat=channel_layouts=mono,highpass=f=50,loudnorm=I=$3:TP=-1.5:LRA=11,afade=t=in:d=0.004,areverse,afade=t=in:d=$4,areverse" $out -b:a 112k "$to/$1.mp3"; }
once alert 1 -14 0.3; once notice 3 -17 0.12; once lost 3 -17 0.3; once seize 2 -16 0.12; once cloakOn 2 -18 0.25; once cloakOff 1 -19 0.3
ls -l "$to"
