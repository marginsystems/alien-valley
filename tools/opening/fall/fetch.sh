#!/bin/zsh
# Fetches the NASA pictures that planet.py works from (public domain, NASA EOSDIS GIBS): fetch.sh <folder>
set -e; mkdir -p "$1"/{s,i,c1,c2,w}; cd "$1"
get() { u="https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=$2&SRS=EPSG:4326&BBOX=$3&WIDTH=2000&HEIGHT=2000&FORMAT=image/jpeg&TIME=$4"; for k in 1 2 3 4 5; do curl -s -m 120 -o "$1" "$u"; file "$1" | grep -q JPEG && return; sleep $k; done; echo "failed $1"; }
day=VIIRS_NOAA20_CorrectedReflectance_TrueColor; year=Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual
for x in -3 2 7 12 17; do for y in 14 19 24 29; do get s/${x}_$y.jpg $day $x,$y,$((x+5)),$((y+5)) 2021-01-09; done; done
for x in 52 57; do for y in 27 32; do get i/2021-12-28_${x}_$y.jpg $day $x,$y,$((x+5)),$((y+5)) 2021-12-28; done; done
for x in -76 -71 -66 -61 -56; do for y in 27 32 37; do get c1/${x}_$y.jpg VIIRS_SNPP_CorrectedReflectance_TrueColor $x,$y,$((x+5)),$((y+5)) 2021-01-30; get c2/${x}_$y.jpg $day $x,$y,$((x+5)),$((y+5)) 2022-01-08; done; done
for x in 52 54.5 57 59.5; do for y in 27 29.5 32 34.5; do get w/i_${x}_$y.jpg $year $x,$y,$((x+2.5)),$((y+2.5)) 2000-12-01; done; done
