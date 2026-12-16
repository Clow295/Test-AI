#!/usr/bin/env node
'use strict';
// Dựng BRIEF.md (lõi) và BRIEF-ref.md (bảng tra) từ hai template + picture-spec.json + examples/results.json.  node build-brief.cjs
const fs = require('fs');
const path = require('path');
const D = __dirname;
const SPEC = JSON.parse(fs.readFileSync(path.join(D, 'picture-spec.json'), 'utf8'));
let RES = [];
try { RES = JSON.parse(fs.readFileSync(path.join(D, 'examples/results.json'), 'utf8')); } catch (e) { /* chưa có */ }
const ORDER = ['easy', 'normal', 'hard', 'super'];

const evLabel = { A: 'A (đã kiểm đối chứng)', B: 'B', C: 'C', D: 'D (suy luận, chưa đo)' };
function overview() {
  const rows = ['| Bậc | Mức bằng chứng | Khung gợi ý | Số ô (bắt buộc) | Số màu K (bắt buộc) | R3 ≥ (bắt buộc) | Tiêu chí NÊN: ĐẠT khi ≥ … / CHẤP NHẬN khi ≥ … |', '|---|---|---|---|---|---|---|'];
  for (const k of ORDER) {
    const t = SPEC.tiers[k];
    const get = (id) => t.must.find((m) => m.id === id);
    const ar = get('area'), K = get('K'), R3 = get('R3');
    rows.push(`| **${t.label}** (\`${k}\`) | ${t.evidence} | ${t.size} | ${ar.min}–${ar.max} | ${K.min}–${K.max} | ${R3.min} | ${t.should.length ? `${t.need} / ${t.should.length} (chấp nhận ${t.accept})${t.aim ? `, mục tiêu ${t.aim}` : ''}` : 'không có'} |`);
  }
  return rows.join('\n');
}
function details() {
  const out = [];
  for (const k of ORDER) {
    const t = SPEC.tiers[k];
    out.push(`**${t.label} (\`${k}\`)** — ${t.summary}`);
    out.push('');
    out.push('BẮT BUỘC theo bậc: ' + t.must.map((m) => `${m.text}`).join(' · '));
    out.push('');
    if (t.should.length) {
      out.push(`NÊN (cần ≥ ${t.need}/${t.should.length} để ĐẠT):`);
      for (const s of t.should) out.push(`- \`${s.id}\` — ${s.text}`);
      const ex = (SPEC.extra_should && SPEC.extra_should[k]) || [];
      if (ex.length) out.push(`- (cảnh báo, không tính điểm) ${ex.map((s) => `\`${s.id}\` — ${s.text}`).join('; ')}`);
    }
    out.push('');
  }
  return out.join('\n');
}
function limits() {
  const L = SPEC.limits; const w = L.why;
  return [
    `- Mỗi cạnh ${L.sideMin}–${L.sideMax} ô — ${w.sideMax}.`,
    `- Bảng màu ≤ ${L.paletteMax} màu, không màu thừa — ${w.paletteMax}.`,
    `- Không dùng ${L.forbiddenHex.join(', ')} — ${w.forbiddenHex}.`,
    `- Mọi cặp màu: RGB L1 ≥ ${L.rgbL1Min} và OKLab ≥ ${String(L.oklabMin).replace('.', ',')} — ${w.rgbL1Min}; ${w.oklabMin}.`,
    `- Không mảng ≤ 2 ô; ô thuộc mảng ≤ 3 ô ≤ ${Math.round(L.frag3ShareMax * 100)} % — ${w.frag3ShareMax}.`,
    `- Mỗi màu có ≥ ${L.minColourCells} ô — ${w.minColourCells}.`,
    `- **Rule màu dễ nhầm (BẮT BUỘC, mức tạm ổn)**: hai màu KHÁC họ sắc (lệch sắc LCh ≥ ${SPEC.colorRule.must.hue.tolerance}°) luôn đạt. Hai màu CÙNG họ sắc phải cách xa đủ phân biệt: ΔE2000 ≥ ${SPEC.colorRule.must.thresholds[0].normal} VÀ chênh độ sáng L* ≥ ${SPEC.colorRule.must.deltaL.min} (xám / trắng / đen so với nhau ≥ ${SPEC.colorRule.must.neutral.minDeltaL}). Mù màu chỉ cảnh báo. Mức KHUYẾN NGHỊ (cảnh báo \`colorStrict\`, không bắt buộc) là config đã siết của game: họ sắc rộng ${SPEC.colorRule.strict.hue.tolerance}°, ΔE ${SPEC.colorRule.strict.thresholds[0].normal}→${SPEC.colorRule.strict.thresholds[1].normal} theo số màu, L* ≥ ${SPEC.colorRule.strict.deltaL.min}. Vì vậy ramp "tối / vừa / sáng" của một màu cần cách nhau rõ về độ sáng (≥ 10 L*, nên ≥ 15–25). Lập bảng màu mới bằng \`plan_palette(K, seeds)\` (đạt cả mức khuyến nghị) hoặc \`node $PACK/picture_color.cjs plan --k K\`; kiểm bằng \`palette_report(PAL)\`.`,
  ].join('\n');
}
function fixTable() {
  const rows = ['| Mã kiểm | Triệu chứng | Làm gì | Thao tác bằng kit |', '|---|---|---|---|'];
  const seen = new Set();
  const add = (id, text, fix) => { if (seen.has(id)) return; seen.add(id); rows.push(`| \`${id}\` | ${text} | ${fix} | ${(SPEC.kit_actions || {})[id] ? '`' + SPEC.kit_actions[id].replace(/\|/g, '/') + '`' : ''} |`); };
  const L = SPEC.limits;
  add('size', 'khung ngoài 8–48', 'đổi khung', '');
  add('palette', 'quá nhiều màu / màu thừa', 'xoá màu không dùng, ≤ 16 màu', '');
  add('forbiddenHex', 'dùng #1f1f1f', 'đổi màu', '');
  add('colorDistance', 'hai màu quá gần', 'tách hoặc gộp', '');
  add('colorRule', 'cặp màu cùng họ sắc dễ nhầm (ΔE / ΔL* thấp)', 'đổi bảng màu: màu cùng họ sắc cách ≥ 10 L* (nên 15–25) và ΔE ≥ 15,7, hoặc lập lại bảng bằng plan_palette', '');
  add('fragments', 'có mảnh vụn', 'gộp vào màu liền kề', '');
  add('minColourCells', 'một màu quá ít ô', 'tăng hoặc bỏ màu', '');
  for (const k of ['hard', 'super', 'normal', 'easy']) {
    for (const m of SPEC.tiers[k].must) add(m.id, `${m.text} (không đạt)`, m.fix);
    for (const s of SPEC.tiers[k].should) add(s.id, `${s.text} (không đạt)`, s.fix);
    for (const s of ((SPEC.extra_should || {})[k] || [])) add(s.id, `${s.text} (cảnh báo)`, s.fix);
  }
  return rows.join('\n');
}
function routeKits() {
  const K = SPEC.bigSubject.routeKits;
  return ['   | Chủ đề | ĐÁY | CAO (đi lên) | NGANG (sang bên kia) | XUỐNG (bên kia) |', '   |---|---|---|---|---|']
    .concat(K.kits.map((k) => `   | ${k.khi} | ${k.day} | ${k.cao} | ${k.ngang} | ${k.xuong} |`)).join('\n');
}
function examples() {
  if (!RES.length) return '| (chưa chạy) | | | | |';
  return RES.map((r) => `| \`${r.file}\` — ${r.theme} | ${r.tierLabel} | ${r.w}×${r.h} = ${r.w * r.h} ô · ${r.K} màu | ${r.verdict} (BẮT BUỘC ${r.mustPassed}/${r.mustTotal}, NÊN ${r.shouldPassed}/${r.shouldTotal}) | ${r.gen ? `ok · ${r.gen.carts} xe · ${r.gen.estTimeSec} s · D★ ${String(r.gen.dstar).replace('.', ',')} · f0 ${String(r.gen.f0).replace('.', ',')} · giải được ở 5 ô: ${r.gen.solved5 ? 'có' : (r.gen.solvable6 ? 'không (6 ô: có)' : 'không')} → ${r.gen.verdict}` : 'chưa gen'} |`).join('\n');
}

function build(tplName, outName, map) {
  let t = fs.readFileSync(path.join(D, tplName), 'utf8');
  for (const [k, v] of Object.entries(map)) t = t.split('{{' + k + '}}').join(v);
  const left = t.match(/\{\{[A-Z_0-9]+\}\}/g);
  if (left) { console.error(tplName + ': placeholder chưa thay:', left); process.exit(1); }
  fs.writeFileSync(path.join(D, outName), t);
  console.log('ghi', outName, t.split('\n').length, 'dòng,', Buffer.byteLength(t), 'byte');
}
build('BRIEF.template.md', 'BRIEF.md', { SPEC_VERSION: SPEC.version, TIERS_OVERVIEW: overview(), ROUTE_KITS: routeKits(), START_MAX: SPEC.limits.startMaxRegions, START_MIN: SPEC.limits.startMinRegion, START_SHARE: Math.round(SPEC.limits.startShareMin * 100), WAVE_SHARE: Math.round(SPEC.limits.waveShareMax * 100), WAVE_WIDTH: SPEC.limits.waveWidthMax, ROUTE_RULE: SPEC.bigSubject.routeKits.quyTac });
build('BRIEF-ref.template.md', 'BRIEF-ref.md', { SPEC_VERSION: SPEC.version, TIER_DETAILS: details(), LIMITS: limits() });
build('BRIEF-fix.template.md', 'BRIEF-fix.md', { SPEC_VERSION: SPEC.version, FIX_TABLE: fixTable(), EXAMPLES: examples() });
