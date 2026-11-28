/* Pool worker_threads dùng chung. Mỗi worker nạp game 1 lần (createGame) rồi nhận việc {op, ...} → trả kết quả.
 * Kết quả trả về theo THỨ TỰ đầu vào → tất định bất kể worker nào làm xong trước.
 *   const pool = createPool({ root, size });
 *   const results = await pool.map('evalLevel', [{n:1,...}, ...]);
 *   pool.close();
 * Các op nằm trong lib/ops.cjs. */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const path = require('path');

function createPool({ root, size, data }) {
  const n = Math.max(1, size || Math.min(os.cpus().length, 12));
  const workers = [];
  for (let i = 0; i < n; i++) {
    const w = new Worker(__filename, { workerData: { root, data: data || {} } });
    w.busy = false;
    workers.push(w);
  }
  function map(op, items, onProgress) {
    return new Promise((resolve, reject) => {
      const results = new Array(items.length);
      let next = 0, done = 0, failed = false;
      if (!items.length) return resolve(results);
      const feed = (w) => {
        if (failed) return;
        if (next >= items.length) return;
        const i = next++;
        w.once('message', function onMsg(m) {
          if (m.error) { failed = true; return reject(new Error(`op ${op} #${i}: ${m.error}`)); }
          results[i] = m.result;
          done++;
          if (onProgress) onProgress(done, items.length, m.result);
          if (done === items.length) return resolve(results);
          feed(w);
        });
        w.postMessage({ op, item: items[i] });
      };
      for (const w of workers) feed(w);
    });
  }
  const close = () => Promise.all(workers.map((w) => w.terminate()));
  return { map, close, size: n };
}

if (!isMainThread) {
  const { createGame } = require('../../playtest/lib/game-loader.cjs');
  const ops = require('./ops.cjs');
  const BR = createGame(workerData.root);
  const ctx = { BR, data: workerData.data, cache: new Map() };
  parentPort.on('message', (m) => {
    try {
      const fn = ops[m.op];
      if (!fn) throw new Error('op lạ: ' + m.op);
      parentPort.postMessage({ result: fn(ctx, m.item) });
    } catch (e) {
      parentPort.postMessage({ error: (e && e.stack) || String(e) });
    }
  });
}

module.exports = { createPool };
