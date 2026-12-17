#!/usr/bin/env bash
# Tự kiểm bộ công cụ: chạy  bash tests/selftest.sh   (từ thư mục picture-brief). In PASS / FAIL từng mục; mã thoát 0 nếu đủ.
cd "$(dirname "$0")/.." || exit 1
fail=0
# các lưới mẫu / ví dụ cũ vẽ TRƯỚC khi có rule màu dễ nhầm: kiểm với rule tắt; các mục "rule màu" bên dưới bật lại bằng PICTURE_COLOR_RULE=on
export PICTURE_COLOR_RULE=off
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
assert c0['model'] == 'claude-opus-5-5' and c0['cached'] and 15000 < c0['sysLen'] < 40000 and 'build' in c0['tools'] and 'edit_file' in c0['tools'], c0   # lean: chỉ BRIEF.md trong system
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
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --seed none --ref examples/modeB-ref/umbrella/umbrella-smooth.png --tier hard --out "$ad/refonly" --rounds 1 >/dev/null 2>&1
python3 - "$ad" <<'PY' && ok "picture_gen api: chỉ có ảnh mẫu → gửi ảnh + nhiệm vụ SỬA tranh mẫu (chế độ B)" || bad "picture_gen api (chỉ ảnh mẫu)"
import json, sys
c0 = json.loads(open(sys.argv[1] + '/mock.log').readline())
assert c0['hasImage'] and 'chỉ có tranh mẫu' in c0['prompt'] and 'CHẾ ĐỘ B' in c0['prompt'], c0['prompt'][:400]
PY
: > "$ad/mock.log"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --seed none --ref examples/modeB-ref/umbrella/umbrella-smooth.png --prompt "đổi nền thành biển đêm" --tier super --out "$ad/both" --rounds 1 >/dev/null 2>&1
python3 - "$ad" <<'PY' && ok "picture_gen api: có cả prompt + ảnh mẫu → lời nhắc cho phép sửa / vẽ thêm / vẽ mới theo phong cách" || bad "picture_gen api (cả hai)"
import json, sys
c0 = json.loads(open(sys.argv[1] + '/mock.log').readline())
assert c0['hasImage'] and 'có cả tranh mẫu lẫn yêu cầu' in c0['prompt'] and 'đổi nền thành biển đêm' in c0['prompt']
PY
unset PICTURE_GEN_BASE_URL
kill $mpid 2>/dev/null; rm -rf "$ad"
# rule màu dễ nhầm: bản chép trùng khớp tool gốc của game; tranh vi phạm → KHÔNG ĐẠT; bản đã sửa màu → ĐẠT; plan / fix chạy được
node tests/color-rule-parity.mjs >/tmp/crp.txt 2>&1 && ok "rule màu: trùng khớp tools/color-confusion-core.mjs của game ($(tail -1 /tmp/crp.txt))" || bad "rule màu: lệch tool gốc ($(tail -2 /tmp/crp.txt | tr '\n' ' '))"
PICTURE_COLOR_RULE=on node picture_check.cjs --grid tests/fixtures/ca-koi-ho-sen.grid.json --tier hard --quiet; [ $? = 2 ] && ok "rule màu: tranh koi gốc có cặp màu dễ nhầm → KHÔNG ĐẠT" || bad "rule màu: koi gốc phải KHÔNG ĐẠT"
PICTURE_COLOR_RULE=on node picture_check.cjs --grid tests/fixtures/ca-koi-ho-sen.rule.grid.json --tier hard --quiet; [ $? = 0 ] && ok "rule màu: koi đã sửa màu (picture_color fix) → ĐẠT" || bad "rule màu: koi đã sửa màu phải ĐẠT"
node picture_check.cjs --grid tests/fixtures/ca-koi-ho-sen.grid.json --tier hard --color-rule off --quiet; [ $? = 0 ] && ok "rule màu: --color-rule off tắt được" || bad "rule màu: --color-rule off"
python3 - <<'PY' && ok "rule màu: plan 8 / 12 màu đạt rule; fix không đổi hình; palette_report liệt kê cặp vi phạm" || bad "rule màu: plan / fix / palette_report"
import json, subprocess, sys
sys.path.insert(0, '.')
from picture_kit import plan_palette, color_rule_report
for k in (8, 12):
    pal = plan_palette(k)
    assert len(pal) == k, (k, pal)
    assert subprocess.run(['node', 'picture_color.cjs', 'pairs', '--colors', ','.join(pal)], capture_output=True, text=True).returncode == 0, pal
a = json.load(open('tests/fixtures/ca-koi-ho-sen.grid.json')); b = json.load(open('tests/fixtures/ca-koi-ho-sen.rule.grid.json'))
assert a['rows'] == b['rows'] and a['palette'] != b['palette'], 'fix phải giữ nguyên hình, chỉ đổi màu'
assert color_rule_report({'a': '#34b454', 'b': '#3fbf5f'}, quiet=True) == 1   # cùng hue, gần nhau → vi phạm
assert color_rule_report({'a': '#34b454', 'b': '#fae42f'}, quiet=True) == 0   # khác hue (≥ 25°) → đạt
PY
# giữ chủ thể mẫu + tự sửa màu (máy chủ Anthropic giả; rule màu bật)
fd=$(mktemp -d)
MOCK_LOG="$fd/mock.log" node tests/mock-anthropic.cjs > "$fd/port.txt" 2>&1 &
fpid=$!
for i in 1 2 3 4 5 6 7 8 9 10; do grep -q PORT "$fd/port.txt" 2>/dev/null && break; sleep 0.3; done
export PICTURE_GEN_BASE_URL="http://127.0.0.1:$(sed -n 's/^PORT //p' "$fd/port.txt")"
PICTURE_COLOR_RULE=on PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --prompt "x MOCKGOOD" --tier hard --out "$fd/cf" --rounds 1 >/dev/null 2>&1; rc=$?
python3 - "$fd" "$rc" <<'PY' && ok "picture_gen: chỉ trượt rule màu → tự đổi màu (giữ nguyên hình) → ĐẠT, ghi vết trước khi đổi" || bad "picture_gen: tự sửa màu"
import json, sys, os
fd, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(fd + '/cf/result.json'))
assert rc == 0 and r['status'] == 'ĐẠT', (rc, r['status'], r['rounds'])
assert r['colorFix']['changes'] > 0 and r['colorFix']['art'] >= 60, r.get('colorFix')
a = json.load(open(fd + '/cf/rounds/r1.before-colorfix.grid.json')); b = json.load(open(fd + '/cf/final.grid.json'))
assert a['rows'] == b['rows'] and a['palette'] != b['palette']
PY
: > "$fd/mock.log"
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --seed none --ref examples/modeB-ref/deer/ref.png --tier hard --out "$fd/fid" --rounds 1 >/dev/null 2>&1; rc=$?
python3 - "$fd" "$rc" <<'PY' && ok "picture_gen: ảnh mẫu pixel-art → prepare sẵn, lời nhắc BẢO TOÀN CHỦ THỂ, bản cuối phá chủ thể → KHÔNG ĐẠT (giữ chủ thể)" || bad "picture_gen: giữ chủ thể"
import json, sys
fd, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(fd + '/fid/result.json'))
assert rc == 1 and r['status'] == 'KHÔNG ĐẠT', (rc, r['status'])
assert r['keepMode'] == 'strict' and any('GIỮ CHỦ THỂ MẪU' in x for x in r['final']['consFail']), r['final']
c0 = json.loads(open(fd + '/mock.log').readline())
assert 'BẢO TOÀN CHỦ THỂ' in c0['prompt'] and 'NGUỒN LƯỚI' not in c0['prompt']
PY
python3 - <<'PY' && ok "fidelity: mẫu so với chính nó = 100 %, sửa 1 vùng thì tụt, đổi màu không tính là sửa, dời chỗ vẫn nhận ra" || bad "fidelity"
import json, subprocess
ref = json.load(open('examples/modeB-ref/deer/ref.grid.json'))
def run(code):
    return subprocess.run(['node', '-e', "const F=require('./lib/fidelity.cjs');const ref=JSON.parse(require('fs').readFileSync('examples/modeB-ref/deer/ref.grid.json','utf8'));" + code], capture_output=True, text=True).stdout.strip()
assert float(run("console.log(F.subjectFidelity(ref,ref).fid)")) == 1
# đổi màu: hoán đổi hex trong bảng màu, hình giữ nguyên
assert float(run("const f=JSON.parse(JSON.stringify(ref));f.palette=f.palette.map((h,i)=>'#'+((parseInt(h.slice(1),16)^0x0f0f0f)>>>0).toString(16).padStart(6,'0'));console.log(F.subjectFidelity(ref,f).fid)")) == 1
# dời chỗ: bản cuối cao hơn 8 hàng, chủ thể ở dưới
assert float(run("const f=JSON.parse(JSON.stringify(ref));f.h+=8;f.rows=[...Array(8).fill(f.rows[0]),...f.rows];console.log(F.subjectFidelity(ref,f).fid)")) >= 0.99
# sửa: tô đè 12 hàng giữa bằng một màu
assert float(run("const f=JSON.parse(JSON.stringify(ref));for(let y=14;y<26;y++)f.rows[y]=f.rows[y][0].repeat(f.w);console.log(F.subjectFidelity(ref,f).fid)")) < 0.85
PY
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --prompt "x MOCKGOOD MOCKCUT" --tier hard --out "$fd/cut" --rounds 1 >/dev/null 2>&1; rc=$?
python3 - "$fd" "$rc" <<'PY' && ok "picture_gen api: bị cắt max_tokens giữa lệnh → trả tool_result lỗi (không bị API từ chối 400) rồi làm tiếp" || bad "picture_gen api: max_tokens"
import json, sys
r = json.load(open(sys.argv[1] + '/cut/result.json'))
assert int(sys.argv[2]) == 0 and r['status'] == 'ĐẠT', (sys.argv[2], r['status'], r.get('error'), r['rounds'])
PY
# trần token mỗi tranh (--budget-eq): chạm trần thì dừng agent ngay sau lượt đó, không chạy vòng tiếp, chẩn đoán "budget" (không thử lại mù)
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --prompt "x MOCKGOOD" --tier hard --out "$fd/cap" --rounds 3 --budget-eq 9000 >/dev/null 2>&1
python3 - "$fd" <<'PY' && ok "picture_gen: --budget-eq dừng agent khi chạm trần token, không chạy thêm vòng, chẩn đoán budget (retry none)" || bad "picture_gen: --budget-eq"
import json, sys
r = json.load(open(sys.argv[1] + '/cap/result.json')); t = r['tokens']
eq = t['input'] + t['cacheRead'] * 0.1 + t['cacheWrite'] * 1.25 + t['output'] * 5
assert r.get('budgetHit') and len(r['rounds']) == 1 and eq < 13000, (r.get('budgetHit'), len(r['rounds']), eq)
assert r['diagnosis']['code'] == 'budget' and r['diagnosis']['retry'] == 'none', r['diagnosis']
PY
# sửa theo feedback từ bản trước (revise) + chẩn đoán lỗi
: > "$fd/mock.log"
printf 'Nền nhạt quá, thêm một bông sen hồng ở góc phải' > "$fd/fb.txt"
PICTURE_GEN_API_KEY=test-key PICTURE_COLOR_RULE=off node picture_gen.cjs --backend api --prompt "x MOCKGOOD" --tier hard --out "$fd/rv1" --rounds 1 >/dev/null 2>&1
PICTURE_GEN_API_KEY=test-key PICTURE_COLOR_RULE=off node picture_gen.cjs --backend api --prompt "x MOCKGOOD" --tier hard --out "$fd/rv2" --rounds 1 --revise-dir "$fd/rv1" --feedback-file "$fd/fb.txt" --attempt 2 >/dev/null 2>&1; rc=$?
python3 - "$fd" "$rc" <<'PY' && ok "picture_gen: --revise-dir sửa từ bản trước (draw.py + ảnh + feedback vào lời nhắc, đường dẫn đổi sang thư mục mới, bản cũ không bị đụng, đo % không đổi)" || bad "picture_gen: revise"
import json, sys, os
fd, rc = sys.argv[1], int(sys.argv[2])
r = json.load(open(fd + '/rv2/result.json'))
assert rc == 0 and r['status'] == 'ĐẠT' and r['reviseMode'] == 'edit' and r['attempt'] == 2, (rc, r['status'], r.get('reviseMode'))
assert r['final']['unchangedPct'] == 100, r['final']
dp = open(fd + '/rv2/draw.py', encoding='utf8').read()
assert fd + '/rv1' not in dp and fd + '/rv2' in dp, 'draw.py chưa đổi đường dẫn sang thư mục mới'
calls = [json.loads(l) for l in open(fd + '/mock.log')]
first = [c for c in calls if c['turn'] == 1 and 'ĐÂY LÀ LẦN SỬA' in (c.get('prompt') or '')]
assert first and 'bông sen hồng' in first[0]['prompt'] and first[0]['hasImage'], 'lời nhắc sửa thiếu feedback / ảnh bản hiện tại'
PY
PICTURE_GEN_API_KEY=sai-key node picture_gen.cjs --backend api --prompt "x" --tier hard --out "$fd/dg1" --rounds 1 >/dev/null 2>&1
PICTURE_COLOR_RULE=off PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --prompt "x" --tier normal --out "$fd/dg2" --rounds 1 --max-side 20 >/dev/null 2>&1
python3 - "$fd" <<'PY' && ok "chẩn đoán: khoá sai → auth (không thử lại); trượt ràng buộc / bắt buộc → revise có feedback cụ thể" || bad "chẩn đoán lỗi"
import json, sys
fd = sys.argv[1]
a = json.load(open(fd + '/dg1/result.json'))['diagnosis']; b = json.load(open(fd + '/dg2/result.json'))['diagnosis']
assert a['code'] == 'auth' and a['retry'] == 'none', a
assert b['retry'] == 'revise' and b['code'] in ('constraint', 'must') and len(b['feedback']) > 20, b
PY
unset PICTURE_GEN_BASE_URL
kill $fpid 2>/dev/null; rm -rf "$fd"
python3 - <<'PY' && ok "phong cách: styleBalance báo nền nghèo chi tiết / thiếu viền; detailEvenness bắt vùng trống" || bad "phong cách"
import json, subprocess
code = """const F=require('./lib/fidelity.cjs');const fs=require('fs');const L=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const ref=L('examples/modeB-ref/deer/ref.grid.json');
// bản cuối = mẫu đặt ở đáy khung cao hơn 20 hàng, nền mới là MỘT màu phẳng
const fin=JSON.parse(JSON.stringify(ref));const pad='a'.repeat(ref.w);fin.h+=20;fin.rows=[...Array(20).fill(pad),...ref.rows];
const sb=F.styleBalance(ref,fin);const ev=F.detailEvenness(fin);
console.log(JSON.stringify({ratio:sb.ratio,adv:sb.advice.length,even:ev.evenness,worst:ev.worstBlock}));"""
o = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True).stdout)
assert o['ratio'] < 0.75 and o['adv'] >= 1, o
assert o['even'] < 0.35 and o['worst'] in (0, 1, 2), o
PY
python3 - <<'PY' && ok "mảng vụn: Khó / Siêu khó BẮT BUỘC fragSmall ≤ 8 % (rắc mảng 6 ô → KHÔNG ĐẠT; Thường chỉ cảnh báo; tranh sạch không bị phạt)" || bad "mảng vụn fragSmall"
import json, subprocess, os, tempfile
g = json.load(open('tests/fixtures/ca-koi-ho-sen.grid.json'))
rows = [list(r) for r in g['rows']]
# rắc các cụm 2×3 (6 ô) màu của hàng trên cùng lên nền, cách xa nhau → nhiều mảng ≤ 6 ô nhưng không phải mảng ≤ 3 ô
pal = g['palette']; base = rows[0][0]; alt = 'a' if base != 'a' else 'b'
n = 0
for y in range(1, g['h'] - 3, 4):
    for x in range(1, g['w'] - 4, 4):
        for j in range(3):
            for i in range(2): rows[y + j][x + i] = alt
        n += 1
g2 = dict(g); g2['rows'] = [''.join(r) for r in rows]
d = tempfile.mkdtemp(); f = os.path.join(d, 'vun.grid.json'); json.dump(g2, open(f, 'w'))
def run(grid, tier):
    out = os.path.join(d, 'o.json')
    rc = subprocess.run(['node', 'picture_check.cjs', '--grid', grid, '--tier', tier, '--quiet', '--json', out], capture_output=True).returncode
    return rc, {c['id']: c for c in json.load(open(out))['checks']}
rc0, c0 = run('tests/fixtures/ca-koi-ho-sen.grid.json', 'hard')
assert c0['fragSmall']['ok'] and rc0 == 0, c0['fragSmall']
rc1, c1 = run(f, 'hard')
assert n >= 6, n
assert c1['fragSmall']['grp'] == 'must' and not c1['fragSmall']['ok'] and rc1 == 2, (n, c1['fragSmall'])
rc2, c2 = run(f, 'normal')
assert 'fragSmall' not in c2 or c2['fragSmall']['grp'] != 'must'
assert c2['fragSmallClean']['grp'] == 'warn' and not c2['fragSmallClean']['ok']
PY
ok_sz=1; sd=$(mktemp -d)
python3 -I -c "import sys; sys.path.insert(0,'.'); from picture_kit import Canvas; Canvas.load('tests/fixtures/extend-eye/subject-ref.grid.json').save('ref', '$sd')"
for mode in "--keep-size" "--size 40x44" ""; do
  rm -rf "$sd/o"; PICTURE_GEN_API_KEY=x PICTURE_GEN_BASE_URL=http://127.0.0.1:9 node picture_gen.cjs --backend api --seed none --ref "$sd/ref.png" --tier hard $mode --rounds 1 --out "$sd/o" >/dev/null 2>&1
  t="$sd/o/rounds/r1.task.md"; [ -f "$t" ] || { ok_sz=0; continue; }
  case "$mode" in
    "--keep-size") grep -q "GIỮ NGUYÊN KÍCH THƯỚC MẪU 32×32" "$t" && ! grep -q "outpaint_auto(TIER" "$t" || ok_sz=0;;
    "--size 40x44") grep -q "outpaint_auto(TIER, size=(40, 44))" "$t" && grep -q "ĐÚNG cỡ 40×44" "$t" || ok_sz=0;;
    *) grep -q "outpaint_auto(TIER" "$t" && ! grep -q "GIỮ NGUYÊN KÍCH THƯỚC" "$t" || ok_sz=0;;   # chủ thể to (≥ 50 % khung) → tự chọn khung lớn ~1.764 ô: có thể kèm size=(W, H)
  esac
done
[ "$ok_sz" = 1 ] && ok "cỡ khung: --keep-size (giữ cỡ mẫu, không outpaint) / --size WxH (outpaint tới đúng cỡ) / mặc định (theo bậc) vào đúng lời nhắc" || bad "cỡ khung (--keep-size / --size)"
python3 - <<'PY' && ok "outpaint: mở rộng liền mạch (mẫu giữ nguyên từng ô, đường nối liền màu ≥ 80 %, không viền mỏng sát mép); phía bị chủ thể kín mép không mở rộng; plan theo bậc" || bad "outpaint"
import json, os, re, subprocess, sys, tempfile
sys.path.insert(0, '.')
from picture_layers import Layered, load_grid, segment
g = load_grid('tests/fixtures/extend-eye/subject-ref.grid.json')
L = Layered(g, segment(g), 'op')
plan = L.outpaint_auto('hard')
assert any(plan.values()) and L.w <= 48 and L.h <= 48 and L.w * L.h >= 1300, (plan, L.w, L.h)
c = L.compose(); d = tempfile.mkdtemp(); c.save('final', d)
shutil = __import__('shutil'); shutil.copy('tests/fixtures/extend-eye/subject-ref.grid.json', os.path.join(d, 'subject-ref.grid.json'))
out = os.path.join(d, 'o.json')
subprocess.run(['node', 'picture_check.cjs', '--grid', os.path.join(d, 'final.grid.json'), '--tier', 'hard', '--quiet', '--json', out], capture_output=True)
ck = {k['id']: k for k in json.load(open(out))['checks']}
assert ck['seamJoin']['ok'] and float(ck['seamJoin']['value'].split(' %')[0].replace(',', '.')) >= 80, ck['seamJoin']   # nét mảnh sát mép nhường mảng dài hơn → < 100 %
assert ck['edgeStrip']['ok'], ck['edgeStrip']
# mẫu giữ nguyên từng ô (so theo hex) tại vị trí cũ
fin = json.load(open(os.path.join(d, 'final.grid.json'))); A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
hx = lambda G, x, y: G['palette'][A.index(G['rows'][y][x])].lower()
ox, oy = plan['left'], plan['top']
assert all(hx(fin, ox + x, oy + y) == hx(g, x, y) for y in range(g['h']) for x in range(g['w']))
# giữ nguyên cỡ mẫu / cỡ do người dùng nhập
Lk = Layered(g, segment(g), 'k'); assert not any(Lk.outpaint_auto('hard', keep=True).values()) and (Lk.w, Lk.h) == (g['w'], g['h'])
Ls = Layered(g, segment(g), 's'); Ls.outpaint_auto('hard', size=(40, 36)); assert (Ls.w, Ls.h) == (40, 36), (Ls.w, Ls.h)
pl = Layered(g, segment(g), 'p').outpaint_plan('hard', size=(40, 36)); assert sum(1 for v in pl.values() if v) == 2, pl   # mỗi chiều một phía, không bao bốn phía
Lt = Layered(g, segment(g), 't'); Lt.outpaint_auto('hard', size=(20, 20)); assert (Lt.w, Lt.h) == (g['w'], g['h'])   # nhỏ hơn mẫu: không cắt chủ thể
# chủ thể kín mép mọi phía → không mở rộng
g2 = json.loads(json.dumps(g)); g2['rows'] = ['a' * g['w']] * g['h']; g2['palette'] = [g['palette'][0]]; g2['colorNames'] = [g['colorNames'][0]]
mask = [[True] * g['w'] for _ in range(g['h'])]
L2 = Layered(g2, mask, 'blocked'); assert not any(L2.outpaint_auto('hard').values())
PY
python3 - <<'PY' && ok "mở rộng cảnh, không dựng khung: khung ảnh (hoàng hôn: viền mỏng 33 %, đường nối 0 %) → edgeStrip + seamJoin BẮT BUỘC rớt ở Khó; cảnh kéo dài (mắt tam giác: 11 % / 54 %) đạt; Dễ / Thường không bắt buộc" || bad "mở rộng cảnh / khung"
import json, subprocess, os, tempfile
d = tempfile.mkdtemp()
def run(grid, tier):
    out = os.path.join(d, 'o.json')
    subprocess.run(['node', 'picture_check.cjs', '--grid', grid, '--tier', tier, '--quiet', '--json', out], capture_output=True)
    return {c['id']: c for c in json.load(open(out))['checks']}
fr = run('tests/fixtures/frame-sunset/final.grid.json', 'hard')
for k in ('edgeStrip', 'seamJoin'): assert fr[k]['grp'] == 'must' and not fr[k]['ok'], (k, fr[k])
ex = run('tests/fixtures/extend-eye/final.grid.json', 'hard')
for k in ('edgeStrip', 'seamJoin'): assert ex[k]['grp'] == 'must' and ex[k]['ok'], (k, ex[k])
assert fr['fragMid']['grp'] == 'warn' and not fr['fragMid']['ok'], fr['fragMid']   # 15,9 % ô nền trong mảng ≤ 12 ô > 10 %
nm = run('tests/fixtures/frame-sunset/final.grid.json', 'normal')
for k in ('edgeStrip', 'seamJoin'): assert nm[k]['grp'] == 'warn' and not nm[k]['ok'], (k, nm[k])
PY
python3 - <<'PY' && ok "khối hộp trong phần mở rộng: bản agent vẽ rect() (3 hộp, 10,9 % ô thêm) → boxy BẮT BUỘC rớt ở Khó (warn ở Thường); outpaint thô 0 %; L.stamp chỉ ghi phần mở rộng; L.tone trả màu hợp luật; rect() trong phần mở rộng có cảnh báo" || bad "boxy / stamp / tone"
import json, subprocess, os, tempfile, shutil, sys, io, contextlib
sys.path.insert(0, '.')
d = tempfile.mkdtemp()
shutil.copy('tests/fixtures/boxy-cats/subject-ref.grid.json', os.path.join(d, 'subject-ref.grid.json'))
def run(grid, tier):
    out = os.path.join(d, 'o.json')
    shutil.copy('tests/fixtures/boxy-cats/subject-ref.grid.json', os.path.join(os.path.dirname(grid), 'subject-ref.grid.json')) if os.path.dirname(grid) != d else None
    subprocess.run(['node', 'picture_check.cjs', '--grid', grid, '--tier', tier, '--quiet', '--json', out], capture_output=True)
    return {c['id']: c for c in json.load(open(out))['checks']}
shutil.copy('tests/fixtures/boxy-cats/final.grid.json', os.path.join(d, 'final.grid.json'))
shutil.copy('tests/fixtures/boxy-cats/raw.grid.json', os.path.join(d, 'raw.grid.json'))
fin = run(os.path.join(d, 'final.grid.json'), 'hard')
assert fin['boxy']['grp'] == 'must' and not fin['boxy']['ok'], fin['boxy']
assert 'vị trí khối hộp' in fin['boxy']['detail'], fin['boxy']
raw = run(os.path.join(d, 'raw.grid.json'), 'hard')
assert raw['boxy']['ok'] and raw['edgeStrip']['ok'], (raw['boxy'], raw['edgeStrip'])
nm = run(os.path.join(d, 'final.grid.json'), 'normal')
assert nm['boxy']['grp'] == 'warn', nm['boxy']
from picture_layers import Layered, load_grid, segment
g = load_grid('tests/fixtures/extend-eye/subject-ref.grid.json')
L = Layered(g, segment(g), 'st')
L.outpaint_auto('hard')
x0, y0, x1, y1 = L.sample_box()
assert (x1 - x0 + 1, y1 - y0 + 1) == (g['w'], g['h']), (x0, y0, x1, y1)
before = [[L.bg.get(x, y) for x in range(L.w)] for y in range(L.h)]
ext = set(L.ext_cells)
n = L.stamp(x0, y0, x0 + 5, y0 + 5, 0, 0, flip=True)
assert n >= 0
changed = [(x, y) for y in range(L.h) for x in range(L.w) if L.bg.get(x, y) != before[y][x]]
assert all(p in ext for p in changed), 'stamp ghi ngoài phần mở rộng'
t = L.tone(L.name(g['palette'][0]))
assert t is None or t in L.pal
buf = io.StringIO()
ex = sorted(ext)
with contextlib.redirect_stdout(buf):
    xs = [p[0] for p in ex]; ys = [p[1] for p in ex]
    L.bg.rect(min(xs), min(ys), min(xs) + 3, min(ys) + 3, next(iter(L.pal)))
assert 'khối hộp' in buf.getvalue().lower() or 'KHỐI HỘP' in buf.getvalue(), buf.getvalue()
PY
python3 - <<'PY' && ok "chuỗi mở khoá: nền 'mở một lượt' (tầng 63 % số ô, 29 mảng, đáy 6,6 %) bị cảnh báo startBlock / waveSpread / waveWidth; tranh chuỗi tầng (ca-koi) đạt cả ba; Dễ không bị đo" || bad "chuỗi mở khoá"
import json, subprocess, os, tempfile
d = tempfile.mkdtemp()
def run(grid, tier):
    out = os.path.join(d, 'o.json')
    subprocess.run(['node', 'picture_check.cjs', '--grid', grid, '--tier', tier, '--quiet', '--json', out], capture_output=True)
    return {c['id']: c for c in json.load(open(out))['checks']}
ok_ = run('tests/fixtures/ca-koi-ho-sen.grid.json', 'hard')
for k in ('startBlock', 'waveSpread', 'waveWidth'): assert ok_[k]['grp'] == 'warn' and ok_[k]['ok'], (k, ok_[k])
bad_ = run('tests/fixtures/flat-bg-sunset.grid.json', 'hard')
for k in ('startBlock', 'waveSpread', 'waveWidth'): assert bad_[k]['grp'] == 'warn' and not bad_[k]['ok'], (k, bad_[k])
assert 'tầng' in bad_['waveSpread']['detail'], bad_['waveSpread']
easy = run('tests/fixtures/flat-bg-sunset.grid.json', 'easy')
assert 'waveSpread' not in easy
PY
python3 - <<'PY' && ok "chủ thể to: mặt nạ trong khung bản cuối; bối cảnh dẫn đường làm chủ thể mở muộn (subjL0, subjMean); mảng chủ thể không bị tính vụn; check nhận subject-ref" || bad "chủ thể to / đường mở khoá"
import json, subprocess, os, tempfile
code = r"""
const F=require('./lib/fidelity.cjs'), R=require('./lib/route.cjs'); const fs=require('fs'), path=require('path'), cp=require('child_process');
const tile=['aaaaaaaaaa','abbbbbbbba','abccbbccba','abccbbccba','abbbbbbbba','abbddddbba','abbddddbba','abbbbbbbba','abccbbccba','aaaaaaaaaa'];
const ref={name:'ref',w:10,h:10,palette:['#cfd8dc','#2c5aa0','#e0a030','#a03030'],rows:tile};
const PAL=['#cfd8dc','#2c5aa0','#e0a030','#a03030','#87ceeb','#6b4f2a','#8fbf5a','#3d7a3a','#b8a07a','#5a3e1b','#2f6f5f','#c9d6a0'];
const A='abcdefghijkl';
function blank(w,h,c){return Array.from({length:h},()=>Array(w).fill(c));}
function rect(g,x0,y0,x1,y1,c){for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)g[y][x]=c;}
function put(g,ox,oy){for(let y=0;y<10;y++)for(let x=0;x<10;x++)g[oy+y][ox+x]=tile[y][x];}
const W=24,H=32;
// phẳng: chủ thể đứng sát đáy, nền một màu
const flat=blank(W,H,'e'); put(flat,7,H-10);
// dẫn đường: đất 2 dải ở đáy, cột trái, cột phải, tán trên đỉnh; chủ thể ở giữa cao
const dsg=blank(W,H,'e'); rect(dsg,0,H-3,W-1,H-1,'f'); rect(dsg,0,H-5,W-1,H-4,'i'); rect(dsg,0,4,4,H-6,'g'); rect(dsg,2,6,3,H-8,'h'); rect(dsg,W-5,4,W-1,H-6,'j'); rect(dsg,W-4,7,W-3,H-9,'k'); rect(dsg,0,0,W-1,3,'l'); rect(dsg,6,1,16,2,'k'); put(dsg,7,12);
const mk=(g)=>({name:'t',w:W,h:H,palette:PAL,rows:g.map(r=>r.join(''))});
const out={};
for(const [k,g] of [['flat',flat],['dsg',dsg]]){
  const fin=mk(g); const a=F.subjectFidelity(ref,fin); const m=F.subjectMaskInFinal(ref,fin,a);
  out[k]={fid:a.fid,route:R.route(fin,m.mask)};
  // mảng chủ thể không bị tính vụn: 'dd' của chủ thể (2×2=4 ô, tổng 8 ô) và các đốm 'cc' 4 ô là mảng nhỏ của chủ thể
  const fr1=R.fragSmall(fin,null,6), fr2=R.fragSmall(fin,m.mask,6); out[k].frag=[fr1.cells,fr2.cells];
  fs.mkdirSync('/tmp/rt-selftest-'+k,{recursive:true}); fs.writeFileSync('/tmp/rt-selftest-'+k+'/final.grid.json',JSON.stringify(fin)); fs.writeFileSync('/tmp/rt-selftest-'+k+'/subject-ref.grid.json',JSON.stringify(ref));
  const r=cp.spawnSync('node',['picture_check.cjs','--grid','/tmp/rt-selftest-'+k+'/final.grid.json','--tier','hard','--quiet','--json','/tmp/rt-selftest-'+k+'/c.json'],{encoding:'utf8'});
  out[k].ids=JSON.parse(fs.readFileSync('/tmp/rt-selftest-'+k+'/c.json','utf8')).checks.map(c=>c.id);
}
console.log(JSON.stringify(out));"""
r = subprocess.run(['node', '-e', code], capture_output=True, text=True); assert r.returncode == 0, r.stderr
o = json.loads(r.stdout)
for k in ('flat', 'dsg'): assert o[k]['fid'] >= 0.99, o[k]
assert o['flat']['route']['subjL0'] > 0.5 and o['dsg']['route']['subjL0'] <= 0.02, (o['flat']['route'], o['dsg']['route'])
assert o['dsg']['route']['subjMean'] > o['flat']['route']['subjMean'], o
assert o['dsg']['frag'][1] < o['dsg']['frag'][0], o['dsg']['frag']     # bỏ qua mảng chủ thể → số ô vụn giảm
assert 'fragSmall' in o['dsg']['ids'], o['dsg']['ids']
PY
python3 - <<'PY' && ok "hoạ tiết nền (L.pattern / L.sparkles / L.enrich_bg): nền phẳng → tông + lấp lánh, không đụng chủ thể; cảnh nhiều lớp → gradient; không đủ nền → bỏ qua" || bad "hoạ tiết nền"
import io, contextlib, json, os, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas
from picture_layers import Layered, EMPTY
W = H = 32
def flat_pic():
    c = Canvas(W, H, {'bg': '#b8f06a', 'box': '#f6a043', 'box2': '#c4622d', 'ink': '#2f2a3a', 'pink': '#f48fb1', 'white': '#ffffff'}, fill='bg')
    c.rect(6, 16, 25, 29, 'box'); c.rect(18, 16, 25, 29, 'box2'); c.rect(11, 8, 20, 15, 'ink'); c.rect(12, 11, 13, 12, 'white'); c.rect(18, 11, 19, 12, 'pink')
    d = tempfile.mkdtemp(); c.save('f', d)
    g = json.load(open(os.path.join(d, 'f.grid.json')))
    names = g.get('colorNames')
    if not names:
        names = ['c%d' % i for i in range(len(g['palette']))]; g['colorNames'] = names
    inv = {ch: n for ch, n in zip('abcdefghijklmnopqrstuvwxyz', names)}
    bgn = max(set(''.join(g['rows'])), key=''.join(g['rows']).count)
    mask = [[ch != bgn for ch in row] for row in g['rows']]
    return g, mask
g, mask = flat_pic()
K0 = len(set(''.join(g['rows'])))
sub0 = {(x, y): g['rows'][y][x] for y in range(H) for x in range(W) if mask[y][x]}
for style in ('rays', 'stripes', 'dots'):
    L = Layered(g, mask, 'p')
    with contextlib.redirect_stdout(io.StringIO()):
        r = L.enrich_bg('hard', style=style, seed=1)
    assert r and r['flat'] and r['style'] == style and len(r['tones']) >= 2, (style, r)
    cp = L.compose(); G2 = json.load(open(cp.save('o', tempfile.mkdtemp()) or '/dev/null')) if False else None
    d2 = tempfile.mkdtemp(); cp.save('o', d2); G2 = json.load(open(os.path.join(d2, 'o.grid.json')))
    K1 = len(set(''.join(G2['rows'])))
    assert K1 >= K0 + 2 and K1 >= 8, (style, K0, K1)
    # chủ thể giữ nguyên TỪNG Ô (so theo hex)
    hx0 = {k: g['palette'][__import__('picture_kit').ALPHA.index(v)] for k, v in sub0.items()}
    for (x, y), hx in hx0.items():
        ch = G2['rows'][y][x]
        assert G2['palette'][__import__('picture_kit').ALPHA.index(ch)] == hx, (style, x, y)
# nền phẳng nhưng tranh đã đủ màu → bỏ qua
L = Layered(g, mask, 'p')
with contextlib.redirect_stdout(io.StringIO()):
    assert L.enrich_bg('hard', k_target=K0) is None
# CẢNH nhiều lớp: gradient, không hoạ tiết rải
cs = Canvas(W, H, {'sky': '#4aa3e8', 'cloud': '#f4f8ff', 'sea': '#1d5fa8', 'sand': '#f0d48a', 'rock': '#6a4a3a'}, fill='sky')
cs.rect(0, 10, W - 1, 17, 'cloud'); cs.rect(0, 18, W - 1, 24, 'sea'); cs.rect(0, 25, W - 1, H - 1, 'sand'); cs.rect(12, 21, 20, 26, 'rock')
d = tempfile.mkdtemp(); cs.save('s', d); gs = json.load(open(os.path.join(d, 's.grid.json')))
if not gs.get('colorNames'): gs['colorNames'] = ['c%d' % i for i in range(len(gs['palette']))]
ms = [[False] * W for _ in range(H)]
for y in range(21, 27):
    for x in range(12, 21): ms[y][x] = True
L = Layered(gs, ms, 's')
with contextlib.redirect_stdout(io.StringIO()):
    r = L.enrich_bg('hard', seed=0)
assert r is None or (r['style'] == 'gradient' and not r['flat']), r
# sao lấp lánh chỉ trên nền phẳng, cách chủ thể ≥ avoid
L = Layered(g, mask, 'p')
with contextlib.redirect_stdout(io.StringIO()):
    n = L.sparkles('white', n=4, seed=2, avoid=2, gap=8)
assert 1 <= n <= 4
PY
python3 - <<'PY' && ok "picture_simplify: gộp ô vụn nhiễu, GIỮ cặp mắt (song sinh đối xứng, được bao kín) và tương phản cao; trần ô đổi; không làm mất màu dưới sàn" || bad "picture_simplify"
import json, os, sys, tempfile
sys.path.insert(0, '.')
import picture_simplify as S
W = H = 24
pal = ['#f2c35b', '#8a5a2b', '#2a2233', '#ffffff', '#d96a6a']   # nền vàng, thân nâu, mắt tối, trắng, hồng
g = [[0] * W for _ in range(H)]
for y in range(6, 20):
    for x in range(5, 19): g[y][x] = 1
g[10][8] = 2; g[10][15] = 2                     # cặp mắt 1 ô, đối xứng qua trục dọc (x ↔ 23 − x)
for (x, y) in ((3, 2), (20, 5), (2, 21), (21, 18), (12, 23), (6, 8), (12, 15)):
    g[y][x] = 4                                  # nhiễu 1 ô
gg = [r[:] for r in g]
st = S.simplify(gg, pal, small=3, small_share=0.0, mid=6, mid_share=1.0, max_change=0.06)   # mọi điểm lẻ KHÔNG phải mắt / mũi / miệng đều bị gộp
assert gg[10][8] == 2 and gg[10][15] == 2, 'phải giữ cặp mắt (tương phản cao + song sinh đối xứng)'
assert sum(1 for r in gg for v in r if v == 4) <= 1, 'nhiễu 1 ô phải được gộp (chỉ còn điểm lẻ trên trục giữa mắt = miệng / mũi)'
assert st['merged'] >= 5 and st['cells'] / float(W * H) <= 0.06 and st['features'] >= 2, st
# --no-features: cũng gộp được mắt
gq = [r[:] for r in g]
S.simplify(gq, pal, small=3, small_share=0.0, mid=6, mid_share=1.0, max_change=0.06, keep_features=False)
assert gq[10][8] != 2, 'keep_features=False phải gộp được điểm lẻ mắt'
# sàn số màu: không để một màu duy nhất biến mất khi đã chạm sàn
gg2 = [r[:] for r in g]
S.simplify(gg2, pal, small=3, small_share=0.0, mid=6, mid_share=0.0, max_change=0.06, min_colours=4)
assert len({v for r in gg2 for v in r}) >= 4, 'sàn số màu bị phá'
PY
python3 - <<'PY' && ok "L.balance_bg: nền nhiều màu hơn / ít trùng màu cùng tầng, KHÔNG đổi cấu trúc mảng, không đụng chủ thể, không thêm màu" || bad "balance_bg"
import io, contextlib, json, os, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas
from picture_layers import Layered, EMPTY, load_grid, segment, regions
W = H = 32
c = Canvas(W, H, {'bg': '#b8f06a', 'box': '#f6a043', 'box2': '#c4622d', 'ink': '#2f2a3a', 'pink': '#f48fb1', 'white': '#ffffff'}, fill='bg')
c.rect(6, 16, 25, 29, 'box'); c.rect(18, 16, 25, 29, 'box2'); c.rect(11, 8, 20, 15, 'ink'); c.rect(12, 11, 13, 12, 'white'); c.rect(18, 11, 19, 12, 'pink')
d = tempfile.mkdtemp(); c.save('f', d)
g = load_grid(os.path.join(d, 'f.grid.json'))
L = Layered(g, segment(g), 'f')
with contextlib.redirect_stdout(io.StringIO()):
    L.enrich_bg('hard', style='stripes', seed=1)
def snap():
    return [[(L.fg.get(x, y) if L.fg.get(x, y) != EMPTY else L.bg.get(x, y)) for x in range(W)] for y in range(H)]
def struct(s):
    # cấu trúc mảng: tập các ô của từng mảng (không phụ thuộc màu)
    seen, out = {}, []
    for y in range(H):
        for x in range(W):
            if (x, y) in seen: continue
            col, st, comp = s[y][x], [(x, y)], []
            seen[(x, y)] = 1
            while st:
                a, b = st.pop(); comp.append((a, b))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        p, q = a + dx, b + dy
                        if 0 <= p < W and 0 <= q < H and (p, q) not in seen and s[q][p] == col:
                            seen[(p, q)] = 1; st.append((p, q))
            out.append(frozenset(comp))
    return set(out)
before = snap(); fg_before = {(x, y): L.fg.get(x, y) for y in range(H) for x in range(W) if L.fg.get(x, y) != EMPTY}
cols_before = {v for r in before for v in r}
with contextlib.redirect_stdout(io.StringIO()):
    res = L.balance_bg('hard', seed=1)
after = snap()
assert struct(before) == struct(after), 'cấu trúc mảng (hình / tầng mở khoá) bị đổi: có mảng bị dính vào mảng kề cùng màu'
assert {(x, y): L.fg.get(x, y) for y in range(H) for x in range(W) if L.fg.get(x, y) != EMPTY} == fg_before, 'chủ thể bị đụng'
assert {v for r in after for v in r} <= cols_before, 'balance_bg không được thêm màu mới'
assert res['after']['dup'] <= res['before']['dup'] and res['after']['top'] <= 0.30, res   # chỉ dùng màu đã có ở nền + không chìm vào mảng kề: có thể ít màu hơn nhưng phải bớt trùng cùng tầng, không spam một màu
PY
python3 - <<'PY' && ok "L.deepen_bg: chèn dải ngăn cách vào mảng nền to → mảng to mở SAU hơn, không đụng chủ thể, màu mới chỉ từ palette game, không mảng vụn mới" || bad "deepen_bg"
import io, contextlib, json, os, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas
from picture_layers import Layered, EMPTY, load_grid, segment
W = H = 36
c = Canvas(W, H, {'sky': '#7fd3f5', 'sea': '#3b82c4', 'sand': '#f2d58a', 'ink': '#2f2a3a', 'red': '#d9534f', 'white': '#ffffff', 'leaf': '#4caf50'}, fill='sky')
c.rect(0, 22, 35, 35, 'sea'); c.rect(0, 30, 35, 35, 'sand'); c.rect(12, 8, 23, 20, 'ink'); c.rect(14, 10, 21, 18, 'red'); c.rect(16, 12, 17, 13, 'white'); c.rect(3, 3, 8, 6, 'leaf')
d = tempfile.mkdtemp(); c.save('f', d)
g = load_grid(os.path.join(d, 'f.grid.json'))
L = Layered(g, segment(g), 'f')
fg0 = {(x, y): L.fg.get(x, y) for y in range(H) for x in range(W) if L.fg.get(x, y) != EMPTY}
cols0 = {L.bg.get(x, y) for y in range(H) for x in range(W)} | set(fg0.values())
G0 = L._rgraph(); o0 = L._outline_cols(G0); s0 = L._deep_score(G0, o0)[0]
with contextlib.redirect_stdout(io.StringIO()):
    done = L.deepen_bg('hard', seed=1)
G1 = L._rgraph(); s1 = L._deep_score(G1, L._outline_cols(G1))[0]
assert {(x, y): L.fg.get(x, y) for y in range(H) for x in range(W) if L.fg.get(x, y) != EMPTY} == fg0, 'chủ thể bị đụng'
newc = ({L.bg.get(x, y) for y in range(H) for x in range(W)} | set(fg0.values())) - cols0
assert all(L.pal[n] in L.game_palette() for n in newc), 'màu mới chỉ được lấy từ palette game'
assert s1 >= s0 - 1e-9, (s0, s1)
if done:
    assert s1 > s0, (s0, s1)
    small0 = sum(len(r['cells']) for r in G0['regs'] if len(r['cells']) <= 6)
    small1 = sum(len(r['cells']) for r in G1['regs'] if len(r['cells']) <= 6)
    assert small1 <= small0 + 0.004 * W * H + 1, (small0, small1)
PY
python3 - <<'PY' && ok "palette game (L.game_colours) + picture_compare: màu thêm qua luật màu, không chìm vào màu kề; so sánh trước / sau bắt đổi cấu trúc" || bad "game_colours / picture_compare"
import io, contextlib, json, os, subprocess, sys, tempfile
sys.path.insert(0, '.')
from picture_kit import Canvas, _dok, _l1
from picture_layers import Layered, load_grid, segment
c = Canvas(24, 24, {'bg': '#2c83f1', 'ink': '#2f2a3a', 'box': '#f6a043'}, fill='bg')
c.rect(6, 8, 17, 20, 'box'); c.rect(6, 8, 17, 8, 'ink')
d = tempfile.mkdtemp(); c.save('f', d)
g = load_grid(os.path.join(d, 'f.grid.json'))
L = Layered(g, segment(g), 'f')
with contextlib.redirect_stdout(io.StringIO()):
    got = L.game_colours('bg', avoid=['bg'], n=2)
assert got, 'phải chọn được màu từ palette game'
for n in got:
    assert L.pal[n] in L.game_palette() or L.pal[n] in [v for k, v in L.pal.items()], n
    assert L._cdist(n, 'bg') >= 0.09, 'màu thêm chìm vào màu kề'
    assert all(_l1(L.pal[n], v) >= 60 for k, v in L.pal.items() if k not in (n, '_empty')), 'vi phạm khoảng cách màu'
assert '#1a1a1a' not in L.game_palette(), 'màu gần đen (tường) phải bị loại'
# so sánh: đổi màu thuần → cùng phân hoạch; vẽ thêm mảng → khác
a = os.path.join(d, 'f.grid.json'); g2 = json.load(open(a)); pal = g2['palette']; g2['palette'] = [('#ff00aa' if p == '#f6a043' else p) for p in pal]
b = os.path.join(d, 'g.grid.json'); json.dump(g2, open(b, 'w'))
r = json.loads(subprocess.run([sys.executable, '-I', 'picture_compare.py', a, b, os.path.join(d, 'c.png')], capture_output=True, text=True).stdout)
assert r['same_partition'] and r['changed_cells'] > 0 and r['changes'][0]['to'] == '#ff00aa', r
g3 = json.load(open(a)); rows = [list(x) for x in g3['rows']]; rows[0][0] = rows[10][10]; g3['rows'] = [''.join(x) for x in rows]
e = os.path.join(d, 'h.grid.json'); json.dump(g3, open(e, 'w'))
r2 = json.loads(subprocess.run([sys.executable, '-I', 'picture_compare.py', a, e, os.path.join(d, 'c2.png')], capture_output=True, text=True).stdout)
assert not r2['same_partition'], r2
PY
# bản khởi tạo tất định (picture_gen --seed-dry): dựng draw.py + final.grid.json từ tranh mẫu pixel-art mà không gọi agent
sd=$(mktemp -d)
PICTURE_GEN_API_KEY=test-key node picture_gen.cjs --backend api --ref examples/modeB-ref/deer/ref.png --tier hard --out "$sd/s" --seed-dry >/dev/null 2>&1
python3 - "$sd" <<'PY' && ok "picture_gen --seed-dry: dựng bản khởi tạo tất định (draw.py + final.grid.json + kiểm), không gọi agent" || bad "picture_gen --seed-dry"
import json, os, sys
d = os.path.join(sys.argv[1], 's')
r = json.load(open(os.path.join(d, 'result.json')))
assert r.get('seed') and not r['seed'].get('failed'), r.get('seed')
assert r['seed']['tries'] and r['seed']['sec'] < 120, r['seed']
assert os.path.exists(os.path.join(d, 'draw.py')) and 'outpaint_auto' in open(os.path.join(d, 'draw.py')).read()
assert os.path.exists(os.path.join(d, 'final.grid.json')) and os.path.exists(os.path.join(d, 'final.png'))
assert r['rounds'] == [] and r['tokens']['output'] == 0, 'seed-dry không được gọi agent'
PY
rm -rf "$sd"
# mọi ví dụ chế độ B (trừ khung trống) chạy từ bộ công cụ và phải ĐẠT; thêm các ví dụ nội bộ (private/) nếu thư mục đó có mặt
for f in examples/modeB-*.py ../../../private/picture-brief-paint-examples/modeB-*.py; do
  [ -f "$f" ] || continue
  case "$f" in *modeB-template.py) continue;; esac
  t=$(mktemp -d); python3 -I "$f" "$t" >"$t/log.txt" 2>&1; rc=$?
  [ "$rc" = 0 ] && ok "ví dụ chế độ B $(basename "$f") · ĐẠT" || bad "ví dụ chế độ B $(basename "$f"): mã thoát $rc (xem $t/log.txt)"
  [ "$rc" = 0 ] && rm -rf "$t"
done
exit $fail
