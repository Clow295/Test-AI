#!/usr/bin/env bash
# "Lưu tiến trình" cho dự án Crystal Fill. Chạy: bash tools/save-progress.sh
# Bước 1–2 (viết nhật ký, bàn giao) làm tay / nhờ Claude; script này làm bước 3 và kiểm tra.
set -u
PROJ="$(cd "$(dirname "$0")/.." && pwd)"
SSOT="$HOME/Project/game-design-ssot"

echo "== 1. Folder dự án: $PROJ"
for f in docs/WORKLOG.md docs/HANDOFF.md tools/levelgen/PROGRESS.md tools/levelgen/ERRORS.md; do
  printf '   %-32s sửa lần cuối %s\n' "$f" "$(date -r "$PROJ/$f" +%F 2>/dev/null || echo THIẾU)"
done
echo "   → mở 4 file trên, thêm mục mới vào WORKLOG, cập nhật HANDOFF (việc còn lại), PROGRESS (bước), ERRORS (lỗi mới)."

echo "== 2. SSOT: $SSOT/crystal-fill/00-overview.md (tiến độ, con trỏ) — sửa tay nếu trạng thái đổi"

echo "== 3. Làm mới chỉ mục SSOT"
cd "$SSOT" || { echo "Không thấy SSOT"; exit 1; }
python3 -I scripts/build_registry.py | grep -E "entries|crystal-fill|unclassified|missing"
python3 -I scripts/check_links.py --strict
rc=$?
[ $rc -eq 0 ] && echo "OK: chỉ mục khớp." || echo "LỖI: phân loại mục 'unclassified' trong registry.json (topic/status) rồi chạy lại."
echo "(Không commit/push: chỉ làm khi người dùng yêu cầu.)"
exit $rc
