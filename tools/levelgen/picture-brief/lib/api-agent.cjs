'use strict';
/* Agent vẽ tranh chạy thẳng qua Anthropic Messages API (không cần CLI `claude` / `codex`).
 * Vòng lặp tool-use: mô hình gọi write_file / read_file / list_dir / run / view_image → ta thực thi trong thư mục làm việc → trả kết quả,
 * tới khi mô hình trả lời bằng chữ (xong). Chỉ phụ thuộc Node ≥ 18 (fetch).
 *
 * An toàn (mức máy dev): ghi file chỉ trong WORK; đọc trong WORK + PACK; `run` chỉ chạy python / node với MỘT file script nằm trong WORK hoặc PACK
 * (không shell, không -c, không đường ống). Script do mô hình viết vẫn chạy được mọi thứ python làm được → chạy trên máy dev, không phải máy chứa bí mật. */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const MAX_OUT = 12000;
const clip = (s) => (s.length <= MAX_OUT ? s : s.slice(0, MAX_OUT / 2) + `\n…[cắt ${s.length - MAX_OUT} ký tự]…\n` + s.slice(-MAX_OUT / 2));

const TOOLS = [
  { name: 'write_file', description: 'Ghi (ghi đè) một file văn bản trong thư mục làm việc. path tương đối so với thư mục làm việc.', input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
  { name: 'read_file', description: 'Đọc file văn bản trong thư mục làm việc hoặc thư mục bộ công cụ (PACK). Trả tối đa ~200 dòng mỗi lần; dùng offset/limit (dòng, tính từ 1) để đọc tiếp.', input_schema: { type: 'object', properties: { path: { type: 'string' }, offset: { type: 'integer' }, limit: { type: 'integer' } }, required: ['path'] } },
  { name: 'list_dir', description: 'Liệt kê thư mục (trong WORK hoặc PACK).', input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'run', description: 'Chạy MỘT script: argv = ["python3", "-I", "đường/dẫn/script.py", ...tham số] hoặc ["node", "đường/dẫn/script.cjs", ...tham số]. Script phải nằm trong WORK hoặc PACK. Không shell / đường ống / chuyển hướng. Thư mục chạy = WORK. Hết giờ sau 180 s.', input_schema: { type: 'object', properties: { argv: { type: 'array', items: { type: 'string' } } }, required: ['argv'] } },
  { name: 'edit_file', description: 'Sửa file trong WORK bằng thay thế: mỗi mục old phải xuất hiện ĐÚNG MỘT lần. Gom NHIỀU chỉnh sửa vào một lần gọi (edits[]), hoặc dùng path/old/new cho một chỗ. Tất cả hoặc không gì cả.', input_schema: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' }, edits: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' } }, required: ['old', 'new'] } } } } },
  { name: 'view_image', description: 'Xem một ảnh PNG/JPG trong thư mục làm việc (ví dụ final.png) để nhìn lại tranh bằng mắt.', input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
];

const BUILD_TOOL = { name: 'build', description: 'MỘT lượt làm cả chu trình: chạy script vẽ (mặc định draw.py), kiểm bằng picture_check theo bậc + ràng buộc cứng của người dùng, dựng final.png và trả về: kết luận gọn, các mục ✘ kèm cách sửa, và ảnh. Dùng sau MỖI lần sửa mã vẽ thay cho run + check + view_image.', input_schema: { type: 'object', properties: { script: { type: 'string' }, edits: { type: 'array', description: 'Chỉnh sửa áp dụng TRƯỚC khi chạy (cùng dạng edit_file.edits): sửa + chạy + kiểm + xem ảnh trong MỘT lượt.', items: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' } }, required: ['old', 'new'] } } } } };

function pythonExe() {
  for (const c of ['python3', 'python', 'py']) { try { if (cp.spawnSync(c, ['--version'], { encoding: 'utf8' }).status === 0) return c; } catch (e) { /* thử tiếp */ } }
  return 'python3';
}

function makeExec(WORK, PACK, log, hooks) {
  const py = pythonExe();
  const within = (root, p) => { const r = path.relative(root, p); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
  const resolveIn = (p, roots) => {
    const abs = path.resolve(WORK, String(p || ''));
    if (!roots.some((r) => within(r, abs))) throw new Error(`đường dẫn nằm ngoài vùng cho phép: ${p}`);
    return abs;
  };
  return async function exec(name, input) {
    if (name === 'write_file') {
      const f = resolveIn(input.path, [WORK]);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, String(input.content));
      log(`✎ ghi ${path.relative(WORK, f)} (${String(input.content).length} ký tự)`);
      return `đã ghi ${path.relative(WORK, f)}`;
    }
    if (name === 'read_file') {
      const f = resolveIn(input.path, [WORK, PACK]);
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      const off = Math.max(1, input.offset || 1); const lim = Math.min(400, input.limit || 200);
      const out = lines.slice(off - 1, off - 1 + lim).map((l, i) => `${off + i}\t${l}`).join('\n');
      return clip(out + (off - 1 + lim < lines.length ? `\n…[còn ${lines.length - (off - 1 + lim)} dòng, dùng offset=${off + lim}]` : ''));
    }
    if (name === 'list_dir') {
      const d = resolveIn(input.path || '.', [WORK, PACK]);
      return fs.readdirSync(d, { withFileTypes: true }).map((e) => e.name + (e.isDirectory() ? '/' : '')).join('\n') || '(trống)';
    }
    if (name === 'run') {
      const argv = Array.isArray(input.argv) ? input.argv.map(String) : [];
      const exe = argv[0];
      if (!['python3', 'python', 'node'].includes(exe)) throw new Error('argv[0] chỉ được là python3 | python | node');
      let i = 1; const flags = [];
      if (exe !== 'node') { while (argv[i] && argv[i].startsWith('-')) { if (!['-I', '-B', '-u', '-E', '-s', '-S'].includes(argv[i])) throw new Error('cờ python cho phép: -I -B -u -E -s -S (không -c / -m)'); if (!flags.includes(argv[i])) flags.push(argv[i]); i++; } if (!flags.includes('-I')) flags.push('-I'); }
      const script = resolveIn(argv[i], [WORK, PACK]);
      if (!/\.(py|cjs|mjs|js)$/.test(script)) throw new Error('chỉ chạy file .py/.cjs/.mjs/.js');
      if (!fs.existsSync(script)) throw new Error('không có script ' + argv[i]);
      const args = (exe === 'node' ? [script] : [...flags, script]).concat(argv.slice(i + 1));
      log(`▶ ${exe} ${path.relative(WORK, script).startsWith('..') ? path.basename(script) : path.relative(WORK, script)} ${argv.slice(i + 1).join(' ').slice(0, 120)}`);
      const r = cp.spawnSync(exe === 'node' ? process.execPath : py, args, { cwd: WORK, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
      const body = clip((r.stdout || '') + (r.stderr ? '\n[stderr]\n' + r.stderr : ''));
      return `mã thoát ${r.status === null ? 'hết giờ/bị ngắt' : r.status}\n${body}`;
    }
    const applyEdits = (list, defPath) => {
      const plan = new Map();
      for (const e of list) {
        const f = resolveIn(e.path || defPath || 'draw.py', [WORK]);
        const cur = plan.has(f) ? plan.get(f) : fs.readFileSync(f, 'utf8');
        const n = cur.split(String(e.old)).length - 1;
        if (n !== 1) throw new Error(`"old" xuất hiện ${n} lần trong ${path.relative(WORK, f)} (cần đúng 1; chưa sửa gì) — thêm ngữ cảnh quanh đoạn: ${String(e.old).slice(0, 60).replace(/\n/g, '⏎')}…`);
        plan.set(f, cur.replace(String(e.old), () => String(e.new)));
      }
      for (const [f, text] of plan) fs.writeFileSync(f, text);
      log(`✎ sửa ${[...plan.keys()].map((f) => path.relative(WORK, f)).join(', ')} (${list.length} chỗ)`);
      return [...plan.keys()].map((f) => path.relative(WORK, f)).join(', ');
    };
    if (name === 'edit_file') {
      const list = Array.isArray(input.edits) && input.edits.length ? input.edits : [{ path: input.path, old: input.old, new: input.new }];
      return 'đã sửa ' + applyEdits(list, input.path);
    }
    if (name === 'build') {
      if (!hooks || !hooks.build) throw new Error('công cụ build không có');
      if (Array.isArray(input.edits) && input.edits.length) applyEdits(input.edits, input.script);
      const script = resolveIn(input.script || 'draw.py', [WORK]);
      if (!fs.existsSync(script)) throw new Error('chưa có ' + path.relative(WORK, script) + ' — write_file trước');
      log(`▶ build ${path.relative(WORK, script)}`);
      const r = cp.spawnSync(py, ['-I', script], { cwd: WORK, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
      let head = '';
      if (r.status !== 0) head = `SCRIPT LỖI (mã ${r.status === null ? 'hết giờ' : r.status}):\n` + clip(((r.stderr || '') + (r.stdout || '')).slice(-2500)) + '\n';
      else if ((r.stdout || '').trim()) head = 'in ra: ' + (r.stdout || '').trim().slice(-600) + '\n';
      if (r.status !== 0) return head;
      const rep = hooks.build();
      const out = [{ type: 'text', text: head + rep.text }];
      if (rep.imagePath && fs.existsSync(rep.imagePath)) out.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(rep.imagePath).toString('base64') } });
      return out;
    }
    if (name === 'view_image') {
      const f = resolveIn(input.path, [WORK]);
      const ext = path.extname(f).toLowerCase();
      const mt = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : null;
      if (!mt) throw new Error('chỉ xem được PNG/JPG');
      const b = fs.readFileSync(f);
      if (b.length > 3.5 * 1024 * 1024) throw new Error('ảnh > 3,5 MB');
      log(`👁 xem ${path.relative(WORK, f)}`);
      return [{ type: 'image', source: { type: 'base64', media_type: mt, data: b.toString('base64') } }];
    }
    throw new Error('công cụ không có: ' + name);
  };
}

async function callApi({ baseUrl, apiKey, body, signal }) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(baseUrl.replace(/\/+$/, '') + '/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body) });
    } catch (e) {
      if (signal && signal.aborted) throw new Error('đã huỷ');
      last = new Error('không kết nối được API: ' + e.message);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    const text = await res.text();
    if (res.ok) { try { return JSON.parse(text); } catch (e) { throw new Error('API trả về không phải JSON'); } }
    let msg = text.slice(0, 300); try { const j = JSON.parse(text); msg = (j.error && (j.error.message || j.error)) || msg; } catch (e) { /* thô */ }
    last = new Error(`API ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
    if (res.status === 401 || res.status === 403) { last.fatal = true; throw last; }
    if (![408, 409, 429, 500, 502, 503, 504, 529].includes(res.status)) { last.fatal = true; throw last; }
    const ra = +res.headers.get('retry-after');
    await new Promise((r) => setTimeout(r, (ra > 0 && ra < 60 ? ra : 2 + attempt * 4) * 1000));
  }
  throw last || new Error('API lỗi');
}

/* opts: { apiKey, baseUrl, model, system, userContent[], work, pack, log(msg), signal, maxTurns, maxTokens } */
async function runApiAgent(opts) {
  const { apiKey, baseUrl, model, system, userContent, work, pack, log, signal } = opts;
  const exec = makeExec(work, pack, log, opts.hooks);
  const tools = opts.hooks && opts.hooks.build ? [...TOOLS, BUILD_TOOL] : TOOLS;
  // tiếp hội thoại của vòng trước (giữ cache + ngữ cảnh) nếu có: opts.messages = mảng cũ, userContent = tin nhắn mới
  const messages = opts.messages ? [...opts.messages, { role: 'user', content: userContent }] : [{ role: 'user', content: userContent }];
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const maxTurns = opts.maxTurns || 28;
  let text = '';
  for (let turn = 1; turn <= maxTurns; turn++) {
    const data = await callApi({ baseUrl, apiKey, signal, body: Object.assign({ model, max_tokens: opts.maxTokens || 16000, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools, messages }, opts.thinkingBudget > 0 ? { thinking: { type: 'enabled', budget_tokens: opts.thinkingBudget } } : { thinking: { type: 'disabled' } }) });
    const u = data.usage || {};
    usage.input += u.input_tokens || 0; usage.output += u.output_tokens || 0; usage.cacheRead += u.cache_read_input_tokens || 0; usage.cacheWrite += u.cache_creation_input_tokens || 0;
    const content = Array.isArray(data.content) ? data.content : [];
    // trần token (quy đổi: vào + cache đọc × 0,1 + cache ghi × 1,25 + ra × 5): chạm thì dừng ngay sau lượt này, giữ bản đang có
    if (opts.maxEq > 0 && usage.input + usage.cacheRead * 0.1 + usage.cacheWrite * 1.25 + usage.output * 5 >= opts.maxEq) {
      log(`■ chạm trần token của tranh (~${Math.round(opts.maxEq / 1000)}k quy đổi): dừng agent, giữ bản hiện có`);
      messages.push({ role: 'assistant', content });
      return { text, usage, turns: turn, ok: false, budget: true, error: 'BUDGET: chạm trần token của tranh', messages };
    }
    messages.push({ role: 'assistant', content });
    const said = content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (said.length > 1500 && data.stop_reason === 'tool_use') log(`⚠ lượt ${turn}: viết ${said.length} ký tự giải thích giữa các lượt (tốn output)`);
    if (opts.transcript) opts.transcript.push({ turn, said: said.slice(0, 4000), tools: content.filter((b) => b.type === 'tool_use').map((b) => ({ name: b.name, bytes: JSON.stringify(b.input).length })), out: (data.usage || {}).output_tokens });
    if (said) text = said;
    const uses = content.filter((b) => b.type === 'tool_use');
    if (data.stop_reason === 'max_tokens') {
      // bị cắt giữa chừng: mọi tool_use (nếu có) đều hỏng / thiếu → phải trả tool_result lỗi cho từng cái, nếu không API từ chối tin nhắn kế
      const msg = 'Bị cắt giữa chừng (max_tokens): lệnh KHÔNG được thực hiện. Chia nhỏ: ghi draw.py thành hàm / phần ngắn hơn (vd write_file phần 1, rồi edit_file thêm phần sau) hoặc rút gọn.';
      messages.push({ role: 'user', content: uses.length ? [...uses.map((b) => ({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: msg })), { type: 'text', text: msg }] : msg });
      log('… bị cắt (max_tokens), yêu cầu chia nhỏ');
      continue;
    }
    if (data.stop_reason !== 'tool_use' || !uses.length) return { text, usage, turns: turn, ok: true, messages };
    const results = [];
    for (const b of uses) {
      let out; let isErr = false;
      try { out = await exec(b.name, b.input || {}); } catch (e) { out = 'LỖI: ' + e.message; isErr = true; log(`✘ ${b.name}: ${e.message}`); }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: out, ...(isErr ? { is_error: true } : {}) });
    }
    messages.push({ role: 'user', content: results });
    log(`… lượt ${turn}: ${usage.input + usage.cacheRead + usage.cacheWrite} token vào / ${usage.output} ra`);
    if (turn === maxTurns - 4) messages[messages.length - 1].content.push({ type: 'text', text: `Còn 4 lượt. Chốt bản tốt nhất hiện có (final.grid.json + final.png) và trả lời báo cáo cuối.` });
  }
  return { text, usage, turns: maxTurns, ok: false, error: `quá ${maxTurns} lượt gọi công cụ`, messages };
}

/* Liệt kê model (GET /v1/models) → { models:[id…], error } */
async function listModels({ apiKey, baseUrl }) {
  try {
    const res = await fetch(baseUrl.replace(/\/+$/, '') + '/v1/models?limit=100', { headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' } });
    const t = await res.text();
    if (!res.ok) { let m = t.slice(0, 200); try { const j = JSON.parse(t); m = (j.error && (j.error.message || j.error)) || m; } catch (e) { /* thô */ } return { models: [], status: res.status, error: `${res.status}: ${typeof m === 'string' ? m : JSON.stringify(m)}` }; }
    const j = JSON.parse(t);
    return { models: (j.data || []).map((m) => m.id).filter(Boolean), status: 200 };
  } catch (e) { return { models: [], status: 0, error: 'không kết nối được ' + baseUrl + ': ' + e.message }; }
}

// Mặc định = model "opus" mới nhất trong danh sách (id chứa "opus"; ưu tiên id dài / số phiên bản lớn hơn), không có thì phần tử đầu
function pickDefaultModel(models) {
  const opus = models.filter((m) => /opus/i.test(m));
  if (!opus.length) return models[0] || null;
  const ver = (m) => (m.match(/\d+/g) || []).map(Number).reduce((a, n, i) => a + n / 10 ** (i * 2), 0);
  return opus.slice().sort((a, b) => ver(b) - ver(a) || b.length - a.length)[0];
}

module.exports = { runApiAgent, listModels, pickDefaultModel, TOOLS };
