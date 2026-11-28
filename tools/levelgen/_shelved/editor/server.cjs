/* Level Editor server: node editor/server.cjs [--port 8123] [--src <thư mục site>] [--workers 6]
 * Phục vụ CHÍNH trang game (tools/playtest/.cache/site) + tiêm panel editor (lg/*.js) ⇒ màn hình & luật giống 100% gameplay.
 *   GET  /                 index.html của game + <script> editor
 *   GET  /lg/lglib.js      gói module Node dùng chung (custom, swap, gen-core, …) cho trình duyệt
 *   GET  /lg/*             editor/lg/*
 *   POST /api/gen          {custom, opts, parallel}  → tự dò tới độ khó đích (worker pool) → {packed, report}
 *   POST /api/eval         {custom, kinds, swap}     → đo bot (có / không auto-swap)
 *   POST /api/save         {name, data}              → out/levels/<name>.json
 *   GET  /api/levels, GET /api/level?name=
 * Mọi yêu cầu nặng chạy tuần tự trong hàng đợi (pool dùng chung). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { resolveRoot } = require('../../playtest/lib/game-loader.cjs');
const { createPool } = require('../lib/pool.cjs');
const { build } = require('./bundle.cjs');

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const PORT = +opt('port', 8123);
const ROOT = resolveRoot({ src: opt('src', null) });
const LG = path.join(__dirname, 'lg');
const SAVE = path.join(__dirname, '..', 'out', 'levels');
fs.mkdirSync(SAVE, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };

const INJECT = '\n<link rel="stylesheet" href="/lg/lg-editor.css">\n<script src="/lg/lglib.js"></script>\n<script src="/lg/lg-image.js"></script>\n<script src="/lg/lg-editor.js"></script>\n';

let pool = null;
const getPool = () => pool || (pool = createPool({ root: ROOT, size: +opt('workers', 6) }));
let chain = Promise.resolve();
const enqueue = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > 64e6) { reject(new Error('body quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const send = (res, code, body, type) => { res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const safeName = (s) => String(s || 'level').replace(/[^\w\-.]+/g, '_').slice(0, 80) || 'level';

/* tự dò: chạy `parallel` biến thể (salt khác) trên worker pool, lấy phương án có loss nhỏ nhất */
async function apiGen(b) {
  const P = getPool();
  const par = Math.max(1, Math.min(b.parallel || P.size, P.size));
  const items = [];
  for (let i = 0; i < par; i++) items.push({ custom: b.custom, opts: Object.assign({}, b.opts || {}, { salt: i + (b.saltBase || 0) }) });
  const t0 = Date.now();
  const rs = await P.map('customGen', items);
  let best = rs[0];
  for (const r of rs) if (r.report.final && best.report.final && r.report.final.loss < best.report.final.loss) best = r;
  return { packed: best.packed, report: best.report, ms: Date.now() - t0, variants: rs.map((r) => ({ salt: r.report.salt, loss: r.report.final ? r.report.final.loss : null, ms: r.ms })) };
}
async function apiEval(b) {
  const P = getPool();
  // mỗi loại bot một việc → chạy song song trên các worker, rồi gộp kết quả
  const names = Object.keys(b.kinds || { casual: {} });
  const rs = await P.map('customEval', names.map((k) => ({ custom: b.custom, kinds: { [k]: b.kinds[k] }, swap: b.swap })));
  const ev = {};
  for (const r of rs) Object.assign(ev, r.ev);
  return { ev, ms: Math.max(...rs.map((r) => r.ms)), fromPack: rs[0].fromPack };
}

/* Bản tải về (.cache/site) chỉ có mã JS; CSS/ảnh/âm thanh lấy từ site gốc lần đầu rồi lưu ở out/assets (chỉ đọc, không đụng .cache) */
const REMOTE = opt('remote', 'https://crystal-fill.pages.dev/');
const ASSETS = path.join(__dirname, '..', 'out', 'assets');
async function remoteAsset(rel, res) {
  const clean = path.normalize(decodeURIComponent(rel)).replace(/^(\.\.[\/\\])+/, '');
  const file = path.join(ASSETS, clean);
  if (!file.startsWith(ASSETS + path.sep)) return send(res, 403, 'cấm', 'text/plain');
  try {
    if (!fs.existsSync(file)) {
      const r = await fetch(REMOTE + clean.split(path.sep).map(encodeURIComponent).join('/'));
      if (!r.ok) return send(res, 404, 'không thấy', 'text/plain');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { send(res, 502, 'không tải được: ' + e.message, 'text/plain'); }
}
function serveStatic(root, rel, res) {
  const file = path.normalize(path.join(root, decodeURIComponent(rel)));
  if (!file.startsWith(root)) return send(res, 403, 'cấm', 'text/plain');
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) return root === ROOT ? remoteAsset(rel, res) : send(res, 404, 'không thấy', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname;
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      html = html.includes('</body>') ? html.replace('</body>', INJECT + '</body>') : html + INJECT;
      return send(res, 200, html, MIME['.html']);
    }
    if (req.method === 'GET' && p === '/lg/lglib.js') return send(res, 200, build(), MIME['.js']);
    if (req.method === 'GET' && p.startsWith('/lg/')) return serveStatic(LG, p.slice(4), res);
    if (p === '/api/gen' && req.method === 'POST') { const b = await readBody(req); return send(res, 200, await enqueue(() => apiGen(b))); }
    if (p === '/api/eval' && req.method === 'POST') { const b = await readBody(req); return send(res, 200, await enqueue(() => apiEval(b))); }
    if (p === '/api/save' && req.method === 'POST') {
      const b = await readBody(req); const f = path.join(SAVE, safeName(b.name) + '.json');
      fs.writeFileSync(f, JSON.stringify(b.data)); return send(res, 200, { ok: true, file: f });
    }
    if (p === '/api/levels') return send(res, 200, fs.readdirSync(SAVE).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.slice(0, -5), mtime: fs.statSync(path.join(SAVE, f)).mtimeMs })));
    if (p === '/api/level') { const f = path.join(SAVE, safeName(u.searchParams.get('name')) + '.json'); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f)) : send(res, 404, { error: 'không có' }); }
    if (req.method === 'GET') return serveStatic(ROOT, p.slice(1), res);
    send(res, 404, { error: 'không rõ' });
  } catch (e) { send(res, 500, { error: String((e && e.message) || e) }); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`Level Editor: http://127.0.0.1:${PORT}/  (site ${ROOT})`));
process.on('SIGINT', () => { if (pool) pool.close(); process.exit(0); });
