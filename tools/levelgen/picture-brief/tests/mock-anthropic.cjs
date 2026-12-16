#!/usr/bin/env node
'use strict';
/* Máy chủ giả Anthropic API (chỉ để tự kiểm picture_gen --backend api và tab Level Studio): in ra "PORT <n>" rồi phục vụ
 *   GET  /v1/models    → 3 model (haiku, sonnet, opus-5-5 …)
 *   POST /v1/messages  → kịch bản cố định: write_file draw.py → edit_file draw.py → build → trả lời chữ (mỗi vòng; lượt đếm lại sau mỗi tin nhắn của người dùng).
 * Khoá hợp lệ: "test-key" (khác → 401). Vòng 1 (lời nhắc không có "VÒNG 2") copy tranh hỏng, vòng 2 copy tranh đạt (tests/fixtures/ca-koi-ho-sen);
 * lời nhắc có chữ MOCKGOOD → luôn tranh đạt; MOCK_DELAY_MS = trễ mỗi phản hồi (thử Huỷ). Ghi nhận lời gọi vào file MOCK_LOG nếu đặt. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const FIX = path.join(__dirname, 'fixtures');
const PACK = path.join(__dirname, '..');
const log = (o) => { if (process.env.MOCK_LOG) fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify(o) + '\n'); };
const srv = http.createServer((req, res0) => {
  const res = { writeHead: (...a) => res0.writeHead(...a), end: (x) => setTimeout(() => res0.end(x), +(process.env.MOCK_DELAY_MS || 0)) };
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers['x-api-key'] !== 'test-key') return send(401, { type: 'error', error: { type: 'authentication_error', message: 'Invalid API key' } });
    if (req.method === 'GET' && req.url.startsWith('/v1/models')) return send(200, { data: [{ id: 'claude-haiku-5-5' }, { id: 'claude-sonnet-5-5' }, { id: 'claude-opus-4-1' }, { id: 'claude-opus-5-5' }] });
    if (req.method === 'POST' && req.url === '/v1/messages') {
      const j = JSON.parse(body);
      // như API thật: mỗi tool_use phải có tool_result ở tin nhắn kế
      for (let i = 0; i < j.messages.length; i++) {
        const m = j.messages[i]; if (m.role !== 'assistant' || !Array.isArray(m.content)) continue;
        const ids = m.content.filter((x) => x.type === 'tool_use').map((x) => x.id); if (!ids.length) continue;
        const nx = j.messages[i + 1]; const got = new Set(((nx && Array.isArray(nx.content)) ? nx.content : []).filter((x) => x.type === 'tool_result').map((x) => x.tool_use_id));
        if (!ids.every((id) => got.has(id))) return send(400, { type: 'error', error: { type: 'invalid_request_error', message: `messages.${i}: tool_use ids were found without tool_result blocks` } });
      }
      const cutOnce = /MOCKCUT/.test(JSON.stringify(j.messages[0].content)) && !JSON.stringify(j.messages).includes('Bị cắt giữa chừng');
      if (cutOnce) return send(200, { id: 'm', type: 'message', role: 'assistant', model: j.model, stop_reason: 'max_tokens', content: [{ type: 'tool_use', id: 'tu_cut', name: 'write_file', input: { path: 'draw.py', content: 'x' } }], usage: { input_tokens: 10, output_tokens: 10 } });
      const isHuman = (msg) => msg.role === 'user' && (typeof msg.content === 'string' || (Array.isArray(msg.content) && msg.content.some((x) => x.type === 'text')));
      const humans = j.messages.map((msg, i) => (isHuman(msg) ? i : -1)).filter((i) => i >= 0);
      const lastHuman = humans[humans.length - 1];
      const textOf = (msg) => (Array.isArray(msg.content) ? msg.content.filter((x) => x.type === 'text').map((x) => x.text).join('\n') : String(msg.content));
      const firstText = textOf(j.messages[0]);
      const first = j.messages[0].content;
      const hasImage = Array.isArray(first) && first.some((x) => x.type === 'image');
      const allHuman = humans.map((i) => textOf(j.messages[i])).join('\n');
      const nAssist = j.messages.slice(lastHuman + 1).filter((msg) => msg.role === 'assistant').length;   // lượt trong vòng hiện tại
      const work = (firstText.match(/Thư mục làm việc \(WORK\) của bạn: (\S+)/) || [])[1];
      const good = /VÒNG 2|MOCKGOOD/.test(allHuman);
      const tier = (firstText.match(/--tier (\w+)/) || [])[1] || 'hard';
      const tn = (j.tools || []).map((t) => t.name);
      log({ model: j.model, turn: nAssist + 1, nMsgs: j.messages.length, hasImage, cached: !!(j.system && j.system[0] && j.system[0].cache_control), sysLen: j.system && j.system[0] && j.system[0].text.length, tools: tn, prompt: j.messages.length === 1 ? firstText.slice(0, 4000) : textOf(j.messages[lastHuman]).slice(0, 600) });
      const tu = (name, input) => ({ type: 'tool_use', id: 'tu_' + j.messages.length, name, input });
      const usage = { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: j.messages.length > 1 ? 5000 : 0, cache_creation_input_tokens: j.messages.length > 1 ? 0 : 5000 };
      const fix = good ? 'ca-koi-ho-sen.grid.json' : 'bad-flat.grid.json';
      const steps = [
        () => tu('write_file', { path: 'draw.py', content: `import shutil\nshutil.copy(${JSON.stringify(path.join(FIX, fix))}, ${JSON.stringify(path.join(work, 'final.grid.json'))})\nprint('ok')\n` }),
        () => tu('edit_file', { path: 'draw.py', old: "print('ok')", new: "print('ok2')" }),
        () => tu('build', {}),
      ];
      if (nAssist < steps.length) return send(200, { id: 'm', type: 'message', role: 'assistant', model: j.model, stop_reason: 'tool_use', content: [steps[nAssist]()], usage });
      return send(200, { id: 'm', type: 'message', role: 'assistant', model: j.model, stop_reason: 'end_turn', content: [{ type: 'text', text: 'Xong (mock).' }], usage });
    }
    send(404, { error: 'not found' });
  });
});
srv.listen(+(process.env.MOCK_PORT || 0), '127.0.0.1', () => console.log('PORT ' + srv.address().port));
