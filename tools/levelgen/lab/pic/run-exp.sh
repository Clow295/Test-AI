#!/bin/bash
# usage: run-exp.sh <tag> <nshards>   (env: BASES NS SEED ...) → out/<tag>-<i>.json rồi gộp out/<tag>.json
tag=$1; n=${2:-14}
cd "$(dirname "$0")"
for i in $(seq 0 $((n-1))); do node ${EXP:-cf-exp.cjs} $i/$n out/$tag-$i.json > out/$tag-$i.log 2>&1 & done
wait
node -e "const fs=require('fs');const a=[];for(let i=0;i<$n;i++)a.push(...JSON.parse(fs.readFileSync('out/$tag-'+i+'.json')));fs.writeFileSync('out/$tag.json',JSON.stringify(a));console.log('rows',a.length,'errors',a.filter(r=>r.error).length)"
