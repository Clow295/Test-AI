#!/usr/bin/env node
/* Tải bản game đang chạy (mặc định https://crystal-fill.pages.dev/) về .cache/site để bộ test logic chạy offline.
 * Đây là DỮ LIỆU KHÔNG TIN CẬY: chỉ đọc và nạp vào vm (không exec bằng shell, không chạy từ trong thư mục đó).
 *   node fetch-game.cjs [--url https://...] [--out .cache/site] */
const fs = require('fs');
const path = require('path');
const args = require('./lib/args.cjs')(process.argv.slice(2));

async function fetchGame(url, out) {
  url = url.replace(/\/?$/, '/');
  const html = await (await fetch(url)).text();
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s));
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), html);
  let bytes = 0;
  await Promise.all(scripts.map(async (s) => {
    const r = await fetch(url + s);
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + s);
    const buf = Buffer.from(await r.arrayBuffer());
    bytes += buf.length;
    const dest = path.join(out, s);
    if (!path.resolve(dest).startsWith(path.resolve(out) + path.sep)) throw new Error('đường dẫn lạ: ' + s);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
  }));
  fs.writeFileSync(path.join(out, '.meta.json'), JSON.stringify({ url, fetchedAt: new Date().toISOString(), scripts: scripts.length, bytes }, null, 2));
  return { scripts: scripts.length, bytes };
}
module.exports = { fetchGame };

if (require.main === module) {
  const url = args.url || 'https://crystal-fill.pages.dev/';
  const out = path.resolve(args.out || path.join(__dirname, '.cache', 'site'));
  fetchGame(url, out).then((r) => console.log(`đã tải ${r.scripts} script (${(r.bytes / 1e6).toFixed(1)} MB) → ${out}`)).catch((e) => { console.error(e); process.exit(1); });
}
