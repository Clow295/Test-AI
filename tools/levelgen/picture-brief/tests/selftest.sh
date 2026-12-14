#!/usr/bin/env bash
# Tự kiểm bộ công cụ: chạy  bash tests/selftest.sh   (từ thư mục picture-brief). In PASS / FAIL từng mục; mã thoát 0 nếu đủ.
cd "$(dirname "$0")/.." || exit 1
fail=0
ok()  { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fail=1; }
chk() { # chk <grid> <tier> <mã thoát mong đợi> <nhãn>
  node picture_check.cjs --grid "$1" --tier "$2" --quiet; rc=$?
  [ "$rc" = "$3" ] && ok "$4 (mã thoát $rc)" || bad "$4: mã thoát $rc, mong $3"
}
chk tests/fixtures/ca-koi-ho-sen.grid.json hard 0 "koi · Khó"
chk tests/fixtures/cu-meo-dem.grid.json hard 0 "cú mèo · Khó"
chk tests/fixtures/thuyen-buom-hoang-hon.grid.json super 0 "thuyền buồm · Siêu khó"
chk tests/fixtures/dau-tay.grid.json normal 0 "dâu tây · Thường"
chk tests/fixtures/meo-cua-so.grid.json normal 0 "mèo cửa sổ · Thường"
chk tests/fixtures/bad-flat.grid.json hard 2 "tranh phẳng nhỏ + #1f1f1f · Khó phải KHÔNG ĐẠT"
chk tests/fixtures/cu-meo-dem.grid.json normal 2 "tranh Khó quá lớn cho bậc Thường phải KHÔNG ĐẠT"
chk tests/fixtures/nonexistent.grid.json hard 3 "file không có → lỗi đầu vào"
python3 - <<'PY' && ok "kit + layers + png2grid (vòng tròn thông tin)" || bad "kit + layers + png2grid"
import json, os, subprocess, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas, ramp, palette_report
from picture_layers import load_grid, segment, Layered
r = ramp('#2e8b57', 1, 1); assert len(set(r)) == 3
pal = {'a': '#112244', 'b': '#88aa55', 'c': '#ffffff'}
bad, forb = palette_report(pal, verbose=False); assert not bad and not forb
try:
    Canvas(4, 4, {'x': '#1f1f1f'}); raise SystemExit('phải từ chối #1f1f1f')
except ValueError:
    pass
c = Canvas(20, 20, pal, fill='a'); c.ellipse(10, 10, 5, 5, 'b'); c.set(2, 2, 'c'); c.cleanup(4)
assert c.get(2, 2) == 'a', 'cleanup phải xoá ô lẻ'
d = tempfile.mkdtemp()
gp, pp = c.save('t', d)
# png → grid khớp lưới gốc
out = os.path.join(d, 'rt.grid.json')
subprocess.run([sys.executable, 'png2grid.py', pp, '--cell', 'auto', '--out', out], check=True, capture_output=True)
g0, g1 = load_grid(gp), load_grid(out)
cells = lambda g: [[g['palette'][ord(ch) - 97] for ch in r] for r in g['rows']]
assert cells(g0) == cells(g1), 'png2grid không khớp'
# Layered: ghép chưa sửa = mẫu
L = Layered(g0, segment(g0, bg_colors=['#112244']), 't')
cc = L.compose()
assert [[cc.hex[cc.ix[cc.get(x, y)]] for x in range(20)] for y in range(20)] == cells(g0), 'compose chưa sửa phải bằng mẫu'
L.reframe(24, 26, scale=1, bg='flat', bg_fill=[n for n in L.pal if L.pal[n] == '#112244'][0]); L.compose()
PY
# hồi quy các lỗi / thiếu sót agent gặp ở đợt thử trên bộ Paint + ảnh độ phân giải cao
python3 - <<'PY' && ok "hồi quy: L.name(hex), segment(bg_through / fg_* / hộp tràn mép), cleanup(keep), outline(diag), check(extra)" || bad "hồi quy công cụ"
import contextlib, io, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas
from picture_layers import Layered, load_grid, segment
pal = {'sky': '#59a4ff', 'ink': '#353535', 'leaf': '#1daa45', 'wh': '#f2f2f2', 'dot': '#e4303a'}
c = Canvas(12, 12, pal, fill='sky')
c.rect(0, 0, 11, 1, 'wh'); c.rect(3, 3, 8, 8, 'ink'); c.rect(4, 4, 7, 7, 'leaf'); c.set(5, 5, 'sky'); c.set(6, 6, 'dot')
gp, _ = c.save('r', tempfile.mkdtemp())
g = load_grid(gp)
m = segment(g, bg_through=['#59a4ff', '#f2f2f2'])
assert sum(v for r in m for v in r) == 36 and m[5][5] and not m[0][0] and not m[11][11], 'bg_through: nền lan từ biên, ô trời kín trong chủ thể được giữ'
m = segment(g, bg_through=['#59a4ff', '#f2f2f2'], exclude_boxes=[(7, 7, 99, 99)], exclude=[(50, 50)])
assert not m[8][8] and m[3][3], 'exclude_boxes tràn mép không được lỗi và vẫn loại đúng ô'
m = segment(g, bg_through=['#59a4ff', '#f2f2f2'], fg_colors=['#f2f2f2'])
assert m[0][0] and m[1][11], 'fg_colors ép màu vào chủ thể'
m = segment(g, bg_colors=['#59a4ff'], fg_boxes=[(0, 0, 1, 1, '#f2f2f2')])
assert m[0][0] and m[1][1], 'fg_boxes ép ô trong hộp'
L = Layered(g, segment(g, bg_through=['#59a4ff', '#f2f2f2']), 'r')
assert L.title == 'r' and L.name('#1daa45') in L.pal, 'L.name(hex) phải dùng được (không bị thuộc tính che)'
cc = L.compose()
assert cc.name == 'r'
L.fg.outline([L.name('#1daa45')], L.name('#353535'), diag=True)
d = Canvas(10, 10, pal, fill='sky'); d.set(4, 4, 'dot'); d.cleanup(4)
assert d.get(4, 4) == 'sky', 'cleanup xoá ô lẻ'
d = Canvas(10, 10, pal, fill='sky'); d.set(4, 4, 'dot'); d.cleanup(4, keep=[(4, 4)])
assert d.get(4, 4) == 'dot', 'cleanup(keep=ô) phải giữ'
d = Canvas(10, 10, pal, fill='sky'); d.set(4, 4, 'dot'); d.cleanup(4, keep=[(3, 3, 5, 5)])
assert d.get(4, 4) == 'dot', 'cleanup(keep=hộp) phải giữ'
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    rc = cc.check('hard', extra=['--nb3'])
assert rc in (0, 1, 2) and 'sameNb3CellShare' in buf.getvalue(), 'check(extra=…) phải in bảng chẩn đoán'
PY
# hồi quy lỗi nặng nhất của đợt thử cuối: bg_colors / bg_through đứng một mình KHÔNG được bật luật nền tự động (chủ thể chạm mép khung bị coi là nền)
python3 - <<'PY' && ok "hồi quy: segment(bg_colors) / segment(bg_through) không bật luật nền tự động; prepare nhận .grid.json" || bad "hồi quy segment / prepare"
import os, subprocess, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas
from picture_layers import load_grid, segment
pal = {'sky': '#59a4ff', 'leaf': '#1daa45', 'ink': '#353535', 'dot': '#e4303a'}
c = Canvas(12, 12, pal, fill='sky'); c.rect(0, 3, 5, 8, 'leaf'); c.rect(8, 8, 10, 10, 'ink')
d = tempfile.mkdtemp(); gp, _ = c.save('t', d); g = load_grid(gp)
n = lambda m: sum(v for r in m for v in r)
assert n(segment(g, bg_colors=['#59a4ff'])) == 36 + 9, 'bg_colors một mình: mảng leaf chạm mép phải vẫn là chủ thể'
assert n(segment(g, bg_through=['#59a4ff'])) == 36 + 9, 'bg_through một mình'
assert n(segment(g)) < 36 + 9, 'tách tự động vẫn coi mảng không tối chạm mép là nền'
out = os.path.join(d, 'prep')
r = subprocess.run([sys.executable, 'picture_layers.py', 'prepare', gp, '--tier', 'normal', '--out', out], capture_output=True, text=True)
assert r.returncode == 0 and os.path.exists(os.path.join(out, 'prepare.txt')) and os.path.exists(os.path.join(out, 'ref.png')), r.stderr
PY
# pixel-art bị PHÓNG TO + làm mềm + nén JPEG phải dò lại đúng lưới; ảnh mịn (không phải pixel-art) phải bị từ chối
python3 - <<'PY' && ok "png2grid: dò lưới từ pixel-art phóng to + làm mềm + JPEG; từ chối ảnh mịn" || bad "png2grid soft"
import json, os, random, subprocess, sys, tempfile
sys.path.insert(0, '.')
from PIL import Image, ImageFilter
from picture_layers import load_grid
g = load_grid('tests/fixtures/dau-tay.grid.json')
W, H, C = g['w'], g['h'], 24
rgb = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in g['palette']]
im = Image.new('RGB', (W * C, H * C))
px = im.load()
for y, row in enumerate(g['rows']):
    for x, ch in enumerate(row):
        col = rgb[ord(ch) - 97]
        for yy in range(C):
            for xx in range(C):
                px[x * C + xx, y * C + yy] = col
d = tempfile.mkdtemp()
src = os.path.join(d, 'soft.jpg')
im.filter(ImageFilter.GaussianBlur(2.5)).save(src, quality=70)
out = os.path.join(d, 'soft.grid.json')
r = subprocess.run([sys.executable, 'png2grid.py', src, '--cell', 'auto', '--max-colors', '52', '--out', out], capture_output=True, text=True)
assert r.returncode == 0, r.stderr + r.stdout
g1 = json.load(open(out))
assert (g1['w'], g1['h']) == (W, H), 'sai kích thước lưới: %dx%d' % (g1['w'], g1['h'])
bad = 0
for y in range(H):
    for x in range(W):
        a = rgb[ord(g['rows'][y][x]) - 97]
        hx = g1['palette'][ord(g1['rows'][y][x]) - 97]
        b = tuple(int(hx[i:i + 2], 16) for i in (1, 3, 5))
        bad += sum(abs(p - q) for p, q in zip(a, b)) > 60
assert bad <= W * H * 0.01, 'quá nhiều ô lệch màu: %d' % bad
rnd = random.Random(3)
sm = Image.new('RGB', (480, 480))
sp = sm.load()
for y in range(480):
    for x in range(480):
        sp[x, y] = (int(255 * x / 480) ^ rnd.randrange(24), int(255 * y / 480), int(128 + 100 * ((x * y) % 97) / 97))
sm_path = os.path.join(d, 'smooth.png')
sm.save(sm_path)
r = subprocess.run([sys.executable, 'png2grid.py', sm_path, '--cell', 'auto', '--max-colors', '52', '--out', os.path.join(d, 'x.grid.json')], capture_output=True, text=True)
assert r.returncode != 0, 'ảnh mịn không được nhận là pixel-art'
PY
# picture_gen.cjs: đầu vào sai → mã 3; mode prompt / check; vòng lặp agent bằng "claude" GIẢ (vòng 1 ghi tranh hỏng, vòng 2 ghi tranh đạt)
gd=$(mktemp -d)
node picture_gen.cjs --theme x --tier dở --out "$gd/a" >/dev/null 2>&1; [ $? = 3 ] && ok "picture_gen: bậc sai → mã 3" || bad "picture_gen: bậc sai"
node picture_gen.cjs --tier hard --out "$gd/a" >/dev/null 2>&1; [ $? = 3 ] && ok "picture_gen: thiếu chủ đề → mã 3" || bad "picture_gen: thiếu chủ đề"
node picture_gen.cjs --mode prompt --theme "cá koi" --details "2 con" --tier "siêu khó" --out "$gd/p" >/dev/null 2>&1
grep -q "CHỦ ĐỀ: cá koi" "$gd/p/task.md" && grep -q -- "--tier super" "$gd/p/task.md" && ok "picture_gen: mode prompt ghi task.md" || bad "picture_gen: mode prompt"
node picture_gen.cjs --mode check --grid tests/fixtures/ca-koi-ho-sen.grid.json --tier hard --out "$gd/c1" >/dev/null 2>&1; [ $? = 0 ] && ok "picture_gen: mode check tranh đạt → mã 0" || bad "picture_gen: mode check đạt"
node picture_gen.cjs --mode check --grid tests/fixtures/bad-flat.grid.json --tier hard --out "$gd/c2" >/dev/null 2>&1; [ $? = 1 ] && ok "picture_gen: mode check tranh hỏng → mã 1" || bad "picture_gen: mode check hỏng"
mkdir -p "$gd/bin"
cat > "$gd/bin/claude" <<FAKE
#!/bin/sh
[ "\$1" = "--version" ] && { echo fake; exit 0; }
n=\$(cat "$gd/n" 2>/dev/null || echo 0); n=\$((n+1)); echo \$n > "$gd/n"
cat > "$gd/prompt\$n.txt"
if [ \$n = 1 ]; then cp "$PWD/tests/fixtures/bad-flat.grid.json" final.grid.json; else cp "$PWD/tests/fixtures/ca-koi-ho-sen.grid.json" final.grid.json; fi
echo '{"result":"xong","total_cost_usd":0.01,"is_error":false,"num_turns":1}'
FAKE
chmod +x "$gd/bin/claude"
PATH="$gd/bin:$PATH" node picture_gen.cjs --theme "thử vòng lặp" --tier hard --out "$gd/loop" --rounds 3 >/dev/null 2>&1; rc=$?
python3 - "$gd" "$rc" <<'PY' && ok "picture_gen: vòng lặp agent (vòng 1 hỏng → vòng 2 sửa theo báo cáo → ĐẠT, mã 0)" || bad "picture_gen: vòng lặp agent"
import json, sys
gd, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(gd + '/loop/result.json'))
assert rc == 0 and r['status'] == 'ĐẠT', (rc, r['status'])
assert len(r['rounds']) == 2 and r['rounds'][0]['code'] == 2 and r['rounds'][1]['code'] == 0, r['rounds']
p2 = open(gd + '/prompt2.txt', encoding='utf8').read()
assert 'ĐÂY LÀ VÒNG 2' in p2 and '✘' in p2, 'prompt vòng 2 thiếu báo cáo kiểm'
import os
assert os.path.exists(gd + '/loop/final.png') and os.path.exists(gd + '/loop/report.md')
PY
rm -rf "$gd"
# picture_gen --backend api bằng máy chủ Anthropic GIẢ: vòng 1 tranh hỏng → vòng 2 sửa; ràng buộc cứng; khoá sai; nhận prompt + ảnh mẫu
ad=$(mktemp -d)
MOCK_LOG="$ad/mock.log" node tests/mock-anthropic.cjs > "$ad/port.txt" 2>&1 &
mpid=$!
for i in 1 2 3 4 5 6 7 8 9 10; do grep -q PORT "$ad/port.txt" 2>/dev/null && break; sleep 0.3; done
mport=$(sed -n 's/^PORT //p' "$ad/port.txt")
export PICTURE_GEN_BASE_URL="http://127.0.0.1:$mport"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --model claude-opus-5-5 --prompt "một bông hoa thử nghiệm" --tier hard --out "$ad/ok" --rounds 3 >/dev/null 2>&1; rc=$?
python3 - "$ad" "$rc" <<'PY' && ok "picture_gen api: prompt → vòng 1 hỏng → vòng 2 ĐẠT; token + status.json + system có BRIEF/cache" || bad "picture_gen api (prompt)"
import json, sys
ad, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(ad + '/ok/result.json'))
assert rc == 0 and r['status'] == 'ĐẠT', (rc, r['status'], r.get('error'))
assert [x['code'] for x in r['rounds']] == [2, 0], r['rounds']
assert r['tokens']['output'] > 0 and r['tokens']['cacheRead'] > 0, r['tokens']
st = json.load(open(ad + '/ok/status.json'))
assert st['state'] == 'done' and st['result']['status'] == 'ĐẠT' and len(st['lines']) > 3, st['state']
calls = [json.loads(l) for l in open(ad + '/mock.log')]
c0 = calls[0]
assert c0['model'] == 'claude-opus-5-5' and c0['cached'] and 15000 < c0['sysLen'] < 30000 and 'build' in c0['tools'] and 'edit_file' in c0['tools'], c0   # lean: chỉ BRIEF.md trong system
assert 'YÊU CẦU CỦA NGƯỜI DÙNG' in c0['prompt'] and 'một bông hoa thử nghiệm' in c0['prompt'] and 'CHẾ ĐỘ A' in c0['prompt'] and 'TIẾT KIỆM' in c0['prompt']
# vòng 2 phải TIẾP hội thoại vòng 1 (nhiều tin nhắn, lời nhắc bắt đầu bằng VÒNG 2), không mở phiên mới
r2 = [c for c in calls if c['turn'] == 1][1]
assert r2['nMsgs'] > 1 and r2['prompt'].startswith('VÒNG 2'), r2
PY
: > "$ad/mock.log"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --prompt "x MOCKGOOD" --tier hard --max-colors 5 --min-side 30 --rounds 2 --out "$ad/cons" >/dev/null 2>&1; rc=$?
python3 - "$ad" "$rc" <<'PY' && ok "picture_gen api: ràng buộc cứng (tối đa 5 màu) → KHÔNG ĐẠT dù bộ kiểm ĐẠT, lời nhắc vòng 2 nêu vi phạm" || bad "picture_gen api (ràng buộc)"
import json, sys
ad, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(ad + '/cons/result.json'))
assert rc == 1 and r['status'] == 'KHÔNG ĐẠT', (rc, r['status'])
assert r['rounds'][0]['code'] == 0 and any('số màu' in x for x in r['rounds'][0]['consFail']), r['rounds'][0]
assert 'VI PHẠM RÀNG BUỘC CỨNG' in open(ad + '/cons/rounds/r2.task.md', encoding='utf8').read()
assert r['rounds'][0]['consFail'], r['rounds'][0]
PY
PICTURE_GEN_API_KEY=sai-key node picture_gen.cjs --backend api --prompt "x" --tier hard --rounds 3 --out "$ad/badkey" >/dev/null 2>&1; rc=$?
python3 - "$ad" "$rc" <<'PY' && ok "picture_gen api: khoá sai → dừng ngay (không lặp 3 vòng)" || bad "picture_gen api (khoá sai)"
import json, sys
r = json.load(open(sys.argv[1] + '/badkey/result.json'))
assert int(sys.argv[2]) == 1 and len(r['rounds']) == 1 and '401' in (r.get('error') or ''), (r['rounds'], r.get('error'))
PY
: > "$ad/mock.log"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --ref examples/modeB-ref/umbrella/umbrella-smooth.png --tier hard --out "$ad/refonly" --rounds 1 >/dev/null 2>&1
python3 - "$ad" <<'PY' && ok "picture_gen api: chỉ có ảnh mẫu → gửi ảnh + nhiệm vụ SỬA tranh mẫu (chế độ B)" || bad "picture_gen api (chỉ ảnh mẫu)"
import json, sys
c0 = json.loads(open(sys.argv[1] + '/mock.log').readline())
assert c0['hasImage'] and 'chỉ có tranh mẫu' in c0['prompt'] and 'CHẾ ĐỘ B' in c0['prompt'], c0['prompt'][:400]
PY
: > "$ad/mock.log"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --ref examples/modeB-ref/umbrella/umbrella-smooth.png --prompt "đổi nền thành biển đêm" --tier super --out "$ad/both" --rounds 1 >/dev/null 2>&1
python3 - "$ad" <<'PY' && ok "picture_gen api: có cả prompt + ảnh mẫu → lời nhắc cho phép sửa / vẽ thêm / vẽ mới theo phong cách" || bad "picture_gen api (cả hai)"
import json, sys
c0 = json.loads(open(sys.argv[1] + '/mock.log').readline())
assert c0['hasImage'] and 'có cả tranh mẫu lẫn yêu cầu' in c0['prompt'] and 'đổi nền thành biển đêm' in c0['prompt']
PY
unset PICTURE_GEN_BASE_URL
kill $mpid 2>/dev/null; rm -rf "$ad"
# mọi ví dụ chế độ B (trừ khung trống) chạy từ bộ công cụ và phải ĐẠT; thêm các ví dụ nội bộ (private/) nếu thư mục đó có mặt
for f in examples/modeB-*.py ../../../private/picture-brief-paint-examples/modeB-*.py; do
  [ -f "$f" ] || continue
  case "$f" in *modeB-template.py) continue;; esac
  t=$(mktemp -d); python3 -I "$f" "$t" >"$t/log.txt" 2>&1; rc=$?
  [ "$rc" = 0 ] && ok "ví dụ chế độ B $(basename "$f") · ĐẠT" || bad "ví dụ chế độ B $(basename "$f"): mã thoát $rc (xem $t/log.txt)"
  [ "$rc" = 0 ] && rm -rf "$t"
done
exit $fail
