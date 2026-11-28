#!/bin/bash
# Dựng snapshot luật hiện tại trong /tmp (repo game chỉ ĐỌC).
#  /tmp/cf-now-rules          = site verify60b + rules.js + config.js của game hiện tại (đúng yêu cầu)
#  /tmp/cf-now-rules-packcfg  = site verify60b + CHỈ rules.js hiện tại (config.js cũ) -> layout bake giống 100% gói dự án (config.js mới đổi L1-4, 9)
#  /tmp/cf-game-real          = chép nguyên js/ của repo game (layout bake thật L1-100)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
SITE="$HERE/../../out/verify60b/site"
G=/home/longvv/Project/crystal-fill-sort-puzzle
rm -rf /tmp/cf-now-rules /tmp/cf-now-rules-packcfg /tmp/cf-game-real
mkdir -p /tmp/cf-now-rules /tmp/cf-now-rules-packcfg /tmp/cf-game-real
cp -r "$SITE/js" /tmp/cf-now-rules/js
cp "$G/js/rules.js" "$G/js/config.js" /tmp/cf-now-rules/js/
cp -r "$SITE/js" /tmp/cf-now-rules-packcfg/js
cp "$G/js/rules.js" /tmp/cf-now-rules-packcfg/js/
cp -r "$G/js" /tmp/cf-game-real/js
echo done
