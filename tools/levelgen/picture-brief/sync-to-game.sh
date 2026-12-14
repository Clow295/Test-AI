#!/usr/bin/env bash
# Chép bộ picture-brief sang repo game (nơi tab 🎨 Gen tranh của Level Studio tìm nó: <repo>/tools/picture-brief).
#   bash sync-to-game.sh [/đường/dẫn/repo-game]      (mặc định ~/Project/crystal-fill-sort-puzzle)
# Không chép __pycache__, ra/, file tạm; không xoá file thừa ở đích (thêm --delete tay nếu muốn).
set -e
SRC="$(cd "$(dirname "$0")" && pwd)"
DST="${1:-$HOME/Project/crystal-fill-sort-puzzle}/tools/picture-brief"
[ -d "$(dirname "$DST")" ] || { echo "không thấy $(dirname "$DST")"; exit 1; }
mkdir -p "$DST"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --exclude '__pycache__' --exclude '*.pyc' --exclude 'picture_gen_out' --exclude 'sync-to-game.sh' "$SRC"/ "$DST"/
else
  (cd "$SRC" && tar --exclude='__pycache__' --exclude='*.pyc' --exclude='picture_gen_out' --exclude='sync-to-game.sh' -cf - .) | (cd "$DST" && tar -xf -)
fi
echo "đã chép $SRC → $DST"
