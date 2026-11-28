#!/bin/bash
# A = như cũ (aim=0) | B = trọng số (decorate) | C = trọng số + chọn lại bằng bot (aimMystery). Màn 1–200 sinh lại (bỏ pack)
cd "$(dirname "$0")"; mkdir -p out; rm -f out/mys_*.txt
for cfg in A B C; do
  case $cfg in A) E="MYAIM=0 MYSIM=0";; B) E="MYAIM=1 MYSIM=0";; C) E="MYAIM=1 MYSIM=1";; esac
  for r in "1 25" "26 50" "51 75" "76 100" "101 125" "126 150" "151 175" "176 200"; do
    set -- $r
    env $E NOPACK=1 node mystery.cjs $1 $2 0.35 30 > out/mys_${cfg}_$1.txt 2>&1 &
  done
  wait
done
