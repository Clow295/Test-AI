#!/usr/bin/env python3
"""Biểu đồ đường: D★ theo dải 25 màn, Block Reveal! (Holder 5/4/3) vs Crystal Fill (3 ô thiết kế / 4 ô game thật).

Số liệu lấy từ cùng hàm build() của compare_tables.py (không nhập tay). Ghi 1 file HTML tự đủ (không phụ thuộc mạng).
  python3 -I tools/levelgen/lab/cmp/make_chart.py [--out private/compare/br_vs_cf_difficulty_chart.html]
"""
import argparse, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compare_tables as C  # noqa: E402

ROOT = C.ROOT
ORDER = [
    ('BR (Holder 5)', 'BR · 5 ô chờ (luật gốc)', 'BR'),
    ('BR (Holder 4)', 'BR · 4 ô chờ', 'BR'),
    ('BR (Holder 3)', 'BR · 3 ô chờ', 'BR'),
    ('CF thiết kế (3 ô dùng được)', 'CF · thiết kế (3 ô dùng được)', 'CF'),
    ('CF game thật (4 ô dùng được)', 'CF · game thật (4 ô dùng được)', 'CF'),
]
W = 25


def binned(rows, key):
    out = []
    for b in range(0, 350, W):
        rs = [r for r in rows if b < r['level'] <= b + W]
        vals = [r[key] if r[key] is not None else r['D'] for r in rs]
        out.append(round(sum(vals) / len(vals), 4))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=ROOT + '/private/compare/br_vs_cf_difficulty_chart.html')
    ap.add_argument('--render-out', default='/tmp/rea_check/br_vs_cf_chart_render.html')
    a = ap.parse_args()
    S = C.build()
    series = []
    for i, (key, name, game) in enumerate(ORDER):
        if key not in S: continue
        rows = S[key]['rows']
        series.append(dict(slot=i + 1, name=name, game=game, usable=S[key]['usable'], total=binned(rows, 'D'), ovf=binned(rows, 'ovfD')))
    bins = [dict(lab=f'L{b + 1}–{b + W}', mid=b + (W + 1) / 2) for b in range(0, 350, W)]
    data = dict(bins=bins, series=series)
    payload = json.dumps(data, ensure_ascii=False)

    def render(tokens, h1, theme_js):
        return TEMPLATE.replace('__TOKENS__', tokens).replace('__H1__', h1).replace('__THEME_JS__', theme_js).replace('__DATA__', payload)

    html = render(TOKENS_STANDALONE, H1, '')
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    open(a.out, 'w', encoding='utf-8').write(html)
    open(a.render_out, 'w', encoding='utf-8').write(render(TOKENS_RENDER, '', THEME_JS))
    print('ghi', a.out, len(html), 'bytes;', len(series), 'series;', len(bins), 'bins;', 'render:', a.render_out)

H1 = "  <h1>Cùng ngân sách ô chờ, level Block Reveal! vẫn khó hơn Crystal Fill nhiều trên thang bot</h1>"

TOKENS_STANDALONE = r"""  :root { color-scheme: light; --page:#f9f9f7; }
  body { margin:0; background:var(--page); font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  .viz-root {
    color-scheme: light;
    --surface-1:#fcfcfb; --text-primary:#0b0b0b; --text-secondary:#52514e; --text-muted:#898781;
    --grid:#e1e0d9; --axis:#c3c2b7; --border:rgba(11,11,11,0.10);
    --s1:#2a78d6; --s2:#eb6834; --s3:#1baf7a; --s4:#eda100; --s5:#e87ba4;
  }
  @media (prefers-color-scheme: dark) {
    :root:where(:not([data-theme="light"])) { color-scheme: dark; --page:#0d0d0d; }
    :root:where(:not([data-theme="light"])) .viz-root {
      color-scheme: dark;
      --surface-1:#1a1a19; --text-primary:#f0efec; --text-secondary:#c3c2b7; --text-muted:#898781;
      --grid:#2c2c2a; --axis:#383835; --border:rgba(255,255,255,0.10);
      --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500; --s5:#d55181;
    }
  }
  :root[data-theme="dark"] { color-scheme: dark; --page:#0d0d0d; }
  :root[data-theme="dark"] .viz-root {
    color-scheme: dark;
    --surface-1:#1a1a19; --text-primary:#f0efec; --text-secondary:#c3c2b7; --text-muted:#898781;
    --grid:#2c2c2a; --axis:#383835; --border:rgba(255,255,255,0.10);
    --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500; --s5:#d55181;
  }
  .viz-root { max-width: 920px; margin: 0 auto; padding: 20px 16px 28px; background: var(--surface-1); color: var(--text-primary); border-radius: 12px; border: 1px solid var(--border); box-sizing: border-box; }
"""

TOKENS_RENDER = r"""  body { margin:0; background:transparent; font-family: var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif); }
  :root { --s1:#2a78d6; --s2:#eb6834; --s3:#1baf7a; --s4:#eda100; --s5:#e87ba4; }
  :root[data-chart-dark] { --s1:#3987e5; --s2:#d95926; --s3:#199e70; --s4:#c98500; --s5:#d55181; }
  .viz-root { max-width: none; padding: 0 0 4px; box-sizing: border-box; color: var(--foreground);
    --surface-1: var(--background); --text-primary: var(--foreground);
    --text-secondary: color-mix(in srgb, var(--foreground) 72%, transparent);
    --text-muted: color-mix(in srgb, var(--foreground) 55%, transparent);
    --grid: color-mix(in srgb, var(--foreground) 12%, transparent);
    --axis: color-mix(in srgb, var(--foreground) 30%, transparent);
    --border: color-mix(in srgb, var(--foreground) 16%, transparent); }
"""

THEME_JS = """(function(){const m=getComputedStyle(document.body).color.match(/[\\d.]+/g)||[0,0,0];
  const L=(0.2126*+m[0]+0.7152*+m[1]+0.0722*+m[2])/255; if(L>0.5) document.documentElement.setAttribute('data-chart-dark','');})();"""

TEMPLATE = r'''<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Độ khó BR và CF</title>
<style>
__TOKENS__
  h1 { font-size: 18px; line-height: 1.3; margin: 0 0 4px; font-weight: 600; }
  .sub { margin: 0 0 14px; font-size: 13px; line-height: 1.45; color: var(--text-secondary); }
  .filters { display:flex; flex-wrap:wrap; gap:8px; margin: 0 0 12px; }
  .filters label { font-size: 13px; color: var(--text-secondary); padding: 6px 12px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
  .filters input { position:absolute; opacity:0; pointer-events:none; }
  .filters input:checked + span { color: var(--text-primary); font-weight: 600; }
  .filters label:has(input:checked) { border-color: var(--text-muted); background: color-mix(in srgb, var(--text-muted) 10%, transparent); }
  .filters label:has(input:focus-visible) { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .legend { display:flex; flex-wrap:wrap; gap:6px 16px; margin: 0 0 10px; font-size: 12.5px; color: var(--text-secondary); }
  .legend span.item { display:inline-flex; align-items:center; gap:6px; }
  figure { position: relative; margin: 0; }
  #plot svg { display:block; width:100%; touch-action: pan-y; outline: none; }
  #plot svg:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; border-radius: 4px; }
  .tip { position:absolute; pointer-events:none; min-width: 190px; padding: 8px 10px; background: var(--surface-1); border: 1px solid var(--border); border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.12); font-size: 12px; line-height: 1.5; opacity: 0; transition: opacity .08s; z-index: 2; }
  .tip.on { opacity: 1; }
  .tip .hd { color: var(--text-muted); margin-bottom: 4px; }
  .tip .row { display:flex; align-items:center; gap:8px; }
  .tip .row b { font-weight: 600; color: var(--text-primary); min-width: 38px; text-align:right; font-variant-numeric: tabular-nums; }
  .tip .row .nm { color: var(--text-secondary); }
  .tip .key { width: 14px; height: 3px; border-radius: 2px; flex: none; }
  details { margin-top: 12px; font-size: 12.5px; color: var(--text-secondary); }
  summary { cursor:pointer; padding: 4px 0; }
  table { border-collapse: collapse; width: 100%; margin-top: 6px; font-size: 12px; }
  th, td { text-align: right; padding: 4px 8px; border-bottom: 1px solid var(--grid); font-variant-numeric: tabular-nums; }
  th:first-child, td:first-child { text-align: left; }
  th { color: var(--text-muted); font-weight: 500; }
  .note { margin: 12px 0 0; font-size: 12px; line-height: 1.5; color: var(--text-muted); }
  @media (max-width: 520px) { .viz-root { border-radius: 0; border-left: 0; border-right: 0; } }
</style>
</head>
<body>
<main class="viz-root">
__H1__
  <p class="sub">D★ là diện tích dưới đường &ldquo;tỉ lệ thua theo mức ẩu&rdquo; của bot (0 = không thể thua, 1 = luôn thua), trung bình mỗi dải 25 màn, L1–350. Đây là thang bot, không phải tỉ lệ thua của người chơi.</p>
  <div class="filters" role="radiogroup" aria-label="Thước đo">
    <label><input type="radio" name="view" value="total" checked><span>D★ tổng</span></label>
    <label><input type="radio" name="view" value="ovf"><span>D★ chỉ thua do hết ô chờ</span></label>
  </div>
  <div class="legend" id="legend"></div>
  <figure>
    <div id="plot"></div>
    <div class="tip" id="tip" role="status" aria-live="polite"></div>
  </figure>
  <details>
    <summary>Xem dạng bảng</summary>
    <div id="tbl"></div>
  </details>
  <p class="note">BR: luật mô phỏng suy ngược từ IPA, 321/350 màn dính cơ chế còn giả định; &ldquo;chỉ thua do hết ô chờ&rdquo; bỏ kiểu thua kẹt (stuck) vì nó phụ thuộc các luật đó. CF: gói bake 1.000 màn của dự án, độ khó được nắn theo chính các bot này lúc bake; &ldquo;thiết kế&rdquo; = màn đo với 4 ô (3 ô dùng được), &ldquo;game thật&rdquo; = chơi với 5 ô mở (4 ô dùng được). Tròn = BR, vuông = CF.</p>
</main>
<script>
__THEME_JS__
const DATA = __DATA__;
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in (a || {})) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const plot = document.getElementById('plot'), tip = document.getElementById('tip');
let view = 'total', cur = -1, geo = null;
const fmt = (v) => v.toFixed(2);
const vals = (s) => (view === 'total' ? s.total : s.ovf);
const color = (s) => `var(--s${s.slot})`;

function marker(parent, s, cx, cy, r, extra) {
  // vòng 2px màu bề mặt quanh điểm (surface ring); BR tròn, CF vuông (kênh phụ ngoài màu)
  const a = Object.assign({ fill: color(s), stroke: 'var(--surface-1)', 'stroke-width': 2 }, extra || {});
  if (s.game === 'BR') return el('circle', Object.assign({ cx, cy, r }, a), parent);
  return el('rect', Object.assign({ x: cx - r, y: cy - r, width: 2 * r, height: 2 * r, rx: 1.5 }, a), parent);
}

function buildLegend() {
  const lg = document.getElementById('legend'); lg.textContent = '';
  for (const s of DATA.series) {
    const it = document.createElement('span'); it.className = 'item';
    const sv = el('svg', { width: 26, height: 12, viewBox: '0 0 26 12', 'aria-hidden': 'true' });
    el('line', { x1: 0, y1: 6, x2: 26, y2: 6, stroke: color(s), 'stroke-width': 2, 'stroke-linecap': 'round' }, sv);
    marker(sv, s, 13, 6, 4, { 'stroke-width': 0 });
    it.appendChild(sv);
    const t = document.createElement('span'); t.textContent = s.name; it.appendChild(t);
    lg.appendChild(it);
  }
}

function buildTable() {
  const box = document.getElementById('tbl'); box.textContent = '';
  const t = document.createElement('table');
  const h = t.createTHead().insertRow(); const c0 = document.createElement('th'); c0.textContent = 'Dải'; h.appendChild(c0);
  for (const s of DATA.series) { const th = document.createElement('th'); th.textContent = s.name; h.appendChild(th); }
  const tb = t.createTBody();
  DATA.bins.forEach((b, i) => {
    const r = tb.insertRow(); r.insertCell().textContent = b.lab;
    for (const s of DATA.series) r.insertCell().textContent = fmt(vals(s)[i]);
  });
  box.appendChild(t);
}

function draw() {
  const W = Math.max(300, plot.clientWidth), H = Math.round(Math.min(380, Math.max(250, W * 0.5)));
  const m = { l: 36, r: 12, t: 10, b: 28 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const X = (lvl) => m.l + (lvl / 350) * iw, Y = (v) => m.t + (1 - v) * ih;
  geo = { W, H, m, iw, ih, X, Y };
  plot.textContent = '';
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', tabindex: 0,
    'aria-label': 'Biểu đồ đường D★ theo dải 25 màn cho BR (Holder 5, 4, 3) và CF (3 ô thiết kế, 4 ô game thật). Dùng phím mũi tên để đọc từng dải; bảng số liệu nằm bên dưới.' });
  plot.appendChild(svg);
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1 }, svg);
    const t = el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', fill: 'var(--text-muted)', 'font-size': 11 }, svg); t.textContent = v === 0 ? '0' : (v === 1 ? '1' : v.toFixed(2).replace(/0$/, ''));
  }
  for (let L = 50; L <= 350; L += 50) {
    const t = el('text', { x: X(L), y: H - 8, 'text-anchor': 'middle', fill: 'var(--text-muted)', 'font-size': 11 }, svg); t.textContent = 'L' + L;
  }
  const cross = el('line', { x1: 0, x2: 0, y1: m.t, y2: m.t + ih, stroke: 'var(--text-muted)', 'stroke-width': 1, opacity: 0 }, svg);
  geo.cross = cross; geo.marks = [];
  for (const s of DATA.series) {
    const v = vals(s);
    const d = DATA.bins.map((b, i) => `${i ? 'L' : 'M'}${X(b.mid).toFixed(1)},${Y(v[i]).toFixed(1)}`).join('');
    el('path', { d, fill: 'none', stroke: color(s), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
  }
  for (const s of DATA.series) {
    const v = vals(s); const g = el('g', {}, svg); const row = [];
    DATA.bins.forEach((b, i) => row.push(marker(g, s, X(b.mid), Y(v[i]), 4)));
    geo.marks.push(row);
  }
  svg.addEventListener('pointermove', (e) => {
    const rect = svg.getBoundingClientRect(); const px = (e.clientX - rect.left) * (W / rect.width);
    const lvl = ((px - m.l) / iw) * 350; setCur(Math.max(0, Math.min(DATA.bins.length - 1, Math.round((lvl - 13) / 25))));
  });
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== svg) setCur(-1); });
  svg.addEventListener('focus', () => { if (cur < 0) setCur(0); });
  svg.addEventListener('blur', () => setCur(-1));
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { setCur(Math.min(DATA.bins.length - 1, cur + 1)); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { setCur(Math.max(0, cur - 1)); e.preventDefault(); }
  });
  setCur(cur, true);
}

function setCur(i, keep) {
  if (!geo) return;
  if (i === cur && !keep) return;
  cur = i;
  geo.marks.forEach((row) => row.forEach((mk, j) => { const hot = j === cur; if (mk.tagName === 'circle') mk.setAttribute('r', hot ? 5.5 : 4); else { const cx = +mk.getAttribute('x') + +mk.getAttribute('width') / 2, cy = +mk.getAttribute('y') + +mk.getAttribute('height') / 2, r = hot ? 5.5 : 4; mk.setAttribute('x', cx - r); mk.setAttribute('y', cy - r); mk.setAttribute('width', 2 * r); mk.setAttribute('height', 2 * r); } }));
  if (cur < 0) { geo.cross.setAttribute('opacity', 0); tip.classList.remove('on'); return; }
  const b = DATA.bins[cur], x = geo.X(b.mid);
  geo.cross.setAttribute('x1', x); geo.cross.setAttribute('x2', x); geo.cross.setAttribute('opacity', 1);
  tip.textContent = '';
  const hd = document.createElement('div'); hd.className = 'hd'; hd.textContent = b.lab; tip.appendChild(hd);
  for (const s of DATA.series) {
    const r = document.createElement('div'); r.className = 'row';
    const k = document.createElement('span'); k.className = 'key'; k.style.background = color(s); r.appendChild(k);
    const v = document.createElement('b'); v.textContent = fmt(vals(s)[cur]); r.appendChild(v);
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = s.name; r.appendChild(n);
    tip.appendChild(r);
  }
  const fig = plot.parentElement.getBoundingClientRect(), tw = tip.offsetWidth || 220;
  const left = x + 14 + tw > geo.W ? x - 14 - tw : x + 14;
  tip.style.left = Math.max(0, left) + 'px'; tip.style.top = (geo.m.t + 6) + 'px';
  tip.classList.add('on');
}

document.querySelectorAll('input[name=view]').forEach((r) => r.addEventListener('change', () => { view = r.value; buildTable(); draw(); }));
let rz; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(draw, 60); }).observe(plot);
buildLegend(); buildTable(); draw();
</script>
</body>
</html>
'''

if __name__ == '__main__':
    main()
