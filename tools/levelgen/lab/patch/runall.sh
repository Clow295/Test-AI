#!/bin/bash
# chạy so sánh smooth on/off theo đoạn song song → out/{off,on}_<từ>.txt
cd "$(dirname "$0")"
for r in "10 30" "31 50" "51 70" "71 85" "86 100"; do
  a=${r% *}; b=${r#* }
  NOPACK=1 SMOOTH=0 timeout 550 node patchstats.cjs $a $b > out/off_$a.txt 2>&1 &
  NOPACK=1 SMOOTH=1 timeout 550 node patchstats.cjs $a $b > out/on_$a.txt 2>&1 &
done
wait
