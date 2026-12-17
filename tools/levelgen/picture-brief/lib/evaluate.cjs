'use strict';
// Lõi kiểm tranh dùng chung cho CLI (picture_check.cjs) và các script hàng loạt:  evaluate(G, tierKey) → { result, P }
//   G = { name, w, h, palette, rows };  tierKey = easy | normal | hard | super.  Ném Error('LỖI ĐẦU VÀO: …') nếu lưới sai định dạng.
const fs = require('fs');
const path = require('path');
const { profilePicture, hexToOklab } = require('./profile.cjs');
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'picture-spec.json'), 'utf8'));
function fail(msg) { throw new Error('LỖI ĐẦU VÀO: ' + msg); }
function evaluate(G, tierKey, opts) {
  const T = SPEC.tiers[tierKey];
  if (!T) fail('tier phải là một trong: ' + Object.keys(SPEC.tiers).join(', '));
  const gridFile = G.name || 'tranh';
const palette = (G.palette || G.colors || []).map((c) => String(c).toLowerCase());
const w = G.w, h = G.h, rows = G.rows;
if (!Number.isInteger(w) || !Number.isInteger(h)) fail('w, h phải là số nguyên');
if (!Array.isArray(rows) || rows.length !== h) fail(`rows phải có đúng h = ${h} chuỗi (có ${Array.isArray(rows) ? rows.length : 'không'})`);
for (let y = 0; y < h; y++) if (typeof rows[y] !== 'string' || rows[y].length !== w) fail(`rows[${y}] phải dài đúng w = ${w} ký tự (dài ${rows[y] && rows[y].length})`);
if (!palette.length || palette.length > ALPHA.length) fail('palette phải có 1–' + ALPHA.length + ' màu');
for (const c of palette) if (!/^#[0-9a-f]{6}$/.test(c)) fail('màu không hợp lệ (cần #rrggbb): ' + c);
const grid = rows.map((r, y) => Array.from(r).map((ch, x) => { const k = ALPHA.indexOf(ch); if (k < 0 || k >= palette.length) fail(`ô (${x},${y}) có ký tự "${ch}" không thuộc bảng màu`); return k; }));

// bỏ màu không dùng khỏi bảng (K đếm màu CÓ MẶT), nhưng ghi nhận để báo
const usedIdx = new Set(); grid.forEach((r) => r.forEach((k) => usedIdx.add(k)));
const unused = palette.filter((_, i) => !usedIdx.has(i));
const P = profilePicture(w, h, grid, palette);

const L = SPEC.limits;
const checks = []; // { grp: 'must'|'should'|'warn', id, ok, text, value, fix, detail }
const add = (grp, id, ok, text, value, fix, detail) => checks.push({ grp, id, ok: !!ok, text, value, fix, detail });
const f = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')) : String(v)).replace('.', ',');

// ---- BẮT BUỘC chung
add('must', 'size', w >= L.sideMin && h >= L.sideMin && w <= L.sideMax && h <= L.sideMax, `mỗi cạnh ${L.sideMin}–${L.sideMax} ô`, `${w}×${h}`, `đổi khung về ${L.sideMin}–${L.sideMax} ô mỗi cạnh`);
add('must', 'palette', palette.length <= L.paletteMax && unused.length === 0, `bảng màu ≤ ${L.paletteMax} màu và không có màu thừa`, `${palette.length} màu khai báo, ${unused.length} không dùng`, unused.length ? 'xoá khỏi bảng màu: ' + unused.join(' ') : `giảm xuống ≤ ${L.paletteMax} màu`);
const forb = palette.filter((c) => L.forbiddenHex.includes(c));
add('must', 'forbiddenHex', forb.length === 0, 'không dùng #1f1f1f (màu tường của bộ sinh)', forb.length ? forb.join(' ') : 'không có', 'đổi màu #1f1f1f sang màu khác (vd #23262e) — mã đúng #1f1f1f bị coi là tường');
// khoảng cách màu giữa các màu CÓ MẶT
const present = palette.map((c, i) => ({ c, i })).filter((x) => usedIdx.has(x.i));
const rgb = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const badL1 = [], badOK = [];
for (let a = 0; a < present.length; a++) for (let b = a + 1; b < present.length; b++) {
  const A = rgb(present[a].c), B = rgb(present[b].c);
  const l1 = Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]);
  const la = hexToOklab(present[a].c), lb = hexToOklab(present[b].c);
  const ok = Math.hypot(la.L - lb.L, la.a - lb.a, la.b - lb.b);
  if (l1 < L.rgbL1Min) badL1.push(`${present[a].c}~${present[b].c} (L1 ${l1})`);
  if (ok < L.oklabMin) badOK.push(`${present[a].c}~${present[b].c} (OKLab ${ok.toFixed(3)})`);
}
add('must', 'colorDistance', badL1.length === 0 && badOK.length === 0, `mọi cặp màu cách nhau RGB L1 ≥ ${L.rgbL1Min} và OKLab ≥ ${f(L.oklabMin)}`, badL1.length + badOK.length === 0 ? 'đạt' : 'gần nhau: ' + badL1.concat(badOK).slice(0, 6).join('; '), 'tách các cặp màu gần nhau (đổi độ sáng ≥ 10 %) hoặc gộp chúng thành một màu — Level Studio / game sẽ gộp màu quá gần');
// rule màu "dễ nhầm" của game (picture-spec.json › colorRule; cùng rule với tools/color-confusion.mjs). Tắt: opts.colorRule === false hoặc PICTURE_COLOR_RULE=off
const CR = require('./color-rule.cjs');
const crOn = !(opts && opts.colorRule === false) && process.env.PICTURE_COLOR_RULE !== 'off' && SPEC.colorRule;
if (crOn) {
  const cfgCR = Object.assign({ art: SPEC.colorRule.strict.art }, SPEC.colorRule.must);
  const jr = CR.judgePalette(cfgCR, present.map((x) => x.c));
  const jStrict = CR.judgePalette(SPEC.colorRule.strict, present.map((x) => x.c));
  const badTxt = jr.bad.slice(0, 6).map((q) => `${q.a}~${q.b} (${q.issues.join('; ')})`).join(' | ') + (jr.bad.length > 6 ? ` … +${jr.bad.length - 6} cặp` : '');
  add('must', 'colorRule', jr.bad.length === 0, `không có cặp màu dễ nhầm: màu KHÁC họ sắc (lệch sắc ≥ ${cfgCR.hue.tolerance}°) luôn đạt; cặp CÙNG họ sắc phải cách xa đủ phân biệt: ΔE2000 ≥ ${jr.th.normal.toFixed(1)} và chênh L* ≥ ${cfgCR.deltaL.min}`, jr.bad.length ? `${jr.bad.length} cặp vi phạm` : 'đạt', 'lập bảng màu đạt rule TRƯỚC khi vẽ: node picture_color.cjs plan --k <số màu> [--seeds #hex,…]; sửa bảng màu đang có: node picture_color.cjs fix --grid … --out …; mỗi họ sắc chỉ 2–3 mức sáng cách nhau ≥ 25 L*; nhóm xám cũng cách nhau ≥ 25 L*', badTxt);
  if (jStrict.bad.length) add('warn', 'colorStrict', false, 'màu đủ xa theo rule SIẾT của game (cùng họ sắc rộng 60°, ΔE 20–32, ΔL* ≥ 25) — khuyến nghị, không bắt buộc', `${jStrict.bad.length} cặp`, 'tách màu cùng họ xa hơn nếu dễ (plan_palette lập bảng màu đạt cả mức siết)');
  if (jr.manyNeutral) add('warn', 'colorManyNeutral', false, `không quá ${cfgCR.neutral.manyFrom - 1} màu xám / trắng / đen`, `${jr.neutralCount} màu`, 'bớt màu xám: đổi bớt sang màu có sắc');
  if (jr.cvdWarn) add('warn', 'colorCvd', false, 'cặp cùng họ sắc cũng phân biệt được khi mù màu (chỉ cảnh báo)', `${jr.cvdWarn} cặp`, 'tách xa hơn nếu dễ');
  if (jr.lWarn) add('warn', 'colorDeltaL', false, `cặp cùng họ sắc chênh sáng ≥ ${cfgCR.deltaL.warn} L* (cảnh báo)`, `${jr.lWarn} cặp`, 'tách độ sáng xa hơn nếu dễ');
  if (jr.tentative) add('warn', 'colorTentative', false, 'cặp khác họ sắc mà ΔE thường vẫn gần (pass tạm thời)', `${jr.tentative} cặp`, 'ghi nhận, kiểm lại sau khi đổi palette');
}
const fragCells = Math.round(P.frag3Share * P.playArea);
add('must', 'fragments', P.frag3Share <= L.frag3ShareMax && fragCells <= L.frag3CellsMax, `ô thuộc mảng ≤ 3 ô ≤ ${Math.round(L.frag3ShareMax * 100)} % và ≤ ${L.frag3CellsMax} ô (chấm lẻ phải tô trước trong Studio)`, `${f(P.frag3Share * 100)} % = ${fragCells} ô trong ${P.nSmall3} mảng ≤ 3 ô (${P.nSmall2} mảng ≤ 2 ô)`, 'bớt chấm lẻ: gộp vào màu liền kề (kit: canvas.cleanup(min_region=4)) hoặc vẽ chi tiết ≥ 2×2',
  P.smallRegions.length ? 'vị trí (x,y từ góc trái-trên): ' + P.smallRegions.slice(0, 8).map((r) => `${r.color} ${r.size}ô @${r.cells.slice(0, 2).map((c) => c.join(',')).join('/')}`).join('; ') : '');
const tiny = Object.entries(P.colourCells).filter(([, n]) => n < L.minColourCells);
add('must', 'minColourCells', tiny.length === 0, `mỗi màu có ≥ ${L.minColourCells} ô`, tiny.length ? tiny.map(([c, n]) => `${c}:${n}ô`).join(' ') : 'đạt', 'màu quá ít ô: tăng diện tích hoặc bỏ màu đó');
// mảng VỤN (≤ fragSmallSize ô): Khó / Siêu khó BẮT BUỘC (≤ fragSmallMax), các bậc khác chỉ cảnh báo; luôn cảnh báo khi > fragSmallClean.
// Có tranh mẫu cần giữ chủ thể (opts.subjectRef) → mảng thuộc chủ thể mẫu không bị tính (không được sửa chúng).
let subjMask = null;
try {
  const RT = require('./route.cjs'); const FIDm = require('./fidelity.cjs');
  const Gf = { w, h, palette, rows };
  const info = RT.regionInfo(Gf);
  // chỉ tin mặt nạ khi bản cuối thật sự còn giữ chủ thể (≥ 60 % khớp); nếu không, mặt nạ lệch sẽ che mất cả mảng vụn lẫn đường đi
  let subjAlign = null;
  if (opts && opts.subjectRef) { try { const sm = FIDm.subjectMaskInFinal(opts.subjectRef, Gf); subjMask = sm.align && sm.align.fid >= 0.6 ? sm.mask : null; subjAlign = subjMask ? sm.align : null; } catch (e) { subjMask = null; } }
  const fsm = RT.fragSmall(Gf, subjMask, L.fragSmallSize, info);
  const mustTier = (L.fragSmallMustTiers || []).includes(tierKey);
  const spotTxt = fsm.spots.length ? 'vị trí (x,y từ góc trái-trên): ' + fsm.spots.map((s) => `${palette[ALPHA.indexOf(s.ch)] || '?'} ${s.size}ô @${s.x},${s.y}`).join('; ') : '';
  const fv = `${f(fsm.share * 100)} % = ${fsm.cells} ô trong ${fsm.n} mảng ≤ ${L.fragSmallSize} ô` + (subjMask ? ' (không tính chủ thể mẫu)' : '');
  if (mustTier) add('must', 'fragSmall', fsm.share <= L.fragSmallMax, `ô thuộc mảng vụn ≤ ${L.fragSmallSize} ô ≤ ${Math.round(L.fragSmallMax * 100)} % (tranh ${T.label} phải gọn, ít chấm li ti)`, fv, 'gộp / vẽ lại mảng vụn thành khối to hơn: c.cleanup(min_region=7) ở NỀN và vật phụ; chi tiết mới vẽ bằng khối ≥ 3×3', spotTxt);
  if (fsm.share > L.fragSmallClean) add('warn', 'fragSmallClean', false, `ô thuộc mảng vụn ≤ ${L.fragSmallSize} ô ≤ ${Math.round(L.fragSmallClean * 100)} % (gọn, dễ chơi)`, fv, 'bớt mảng vụn: gộp vào mảng kề hoặc vẽ thành khối ≥ 7 ô', spotTxt);
  else if (!mustTier) add('warn', 'fragSmallClean', true, `ô thuộc mảng vụn ≤ ${L.fragSmallSize} ô ≤ ${Math.round(L.fragSmallClean * 100)} %`, fv, '');
  // MỞ RỘNG CẢNH, KHÔNG DỰNG KHUNG (GD 16/12): dải viền mỏng sát mép (edgeStrip) + đường nối liền màu giữa tranh mẫu và phần thêm (seamJoin). Hard / Super: BẮT BUỘC.
  if ((L.chainTiers || []).includes(tierKey)) {
    const must = (L.edgeMustTiers || []).includes(tierKey) ? 'must' : 'warn';
    // phần MỞ RỘNG = ô nằm ngoài khung tranh mẫu (khi đã căn được mẫu vào bản cuối): chỉ phần thêm bị chấm dải viền / khối hộp, mẫu gốc không bị phạt
    let extM = null, extN = 0;
    if (subjAlign && opts.subjectRef) {
      const ar = opts.subjectRef, ax0 = subjAlign.ox, ay0 = subjAlign.oy, ax1 = ax0 + ar.w * subjAlign.scale - 1, ay1 = ay0 + ar.h * subjAlign.scale - 1;
      extM = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => { const e = x < ax0 || x > ax1 || y < ay0 || y > ay1; if (e) extN++; return e; }));
    }
    const es = RT.edgeStrip(Gf, subjMask, info, extM ? { ext: extM } : null);
    if (extM && extN) {
      const bx = RT.boxy(Gf, extM, info, { boxMin: L.boxyMin, boxFill: L.boxyFill });
      const bxs = bx.spots.length ? 'vị trí khối hộp (x,y từ góc trái-trên, rộng×cao): ' + bx.spots.map((q) => `${palette[ALPHA.indexOf(q.ch)] || '?'} ${q.size}ô ${q.w}×${q.h} @${q.x},${q.y}`).join('; ') : '';
      add(must, 'boxy', bx.share <= L.boxyMax, `phần mở rộng không có khối hộp / ô vuông (mảng gần chữ nhật ≥ ${L.boxyMin} ô, lấp ≥ ${Math.round(L.boxyFill * 100)} % hộp bao) ≤ ${Math.round(L.boxyMax * 100)} % ô thêm`, `${f(bx.share * 100)} % = ${bx.cells} ô trong ${bx.n} khối`, SPEC.kit_actions.boxy, bxs);
    }
    add(must, 'edgeStrip', es.share <= L.edgeStripMax, `không dựng khung / viền: ô nền thuộc mảng mỏng (dày ≤ 4 ô) sát mép tranh ≤ ${Math.round(L.edgeStripMax * 100)} %`, `${f(es.share * 100)} % = ${es.cells} ô trong ${es.n} mảng${subjMask ? ' (không tính chủ thể mẫu)' : ''}`, SPEC.kit_actions.edgeStrip);
    if (subjMask && subjAlign && opts.subjectRef) {
      const sm2 = RT.seam(opts.subjectRef, Gf, subjAlign);
      if (sm2 && sm2.n >= 16 && sm2.join != null) {
        const sd = Object.entries(sm2.sides).filter(([, v]) => v.n).map(([k, v]) => `${k}:${f(v.join * 100)} %`).join(' ');
        add(must, 'seamJoin', sm2.join >= L.seamJoinMin, `mở rộng cảnh, không phải khung: ≥ ${Math.round(L.seamJoinMin * 100)} % ô dọc đường nối giữa tranh mẫu và phần thêm liền màu với mẫu (vật chạm mép mẫu chạy tiếp ra ngoài)`, `${f(sm2.join * 100)} % (${sm2.extended} phía có phần thêm; ${sd})`, SPEC.kit_actions.seamJoin);
      }
    }
  }
  // CHUỖI MỞ KHOÁ của nền (GD 16/12): tầng 0 = vùng tô tự do ở đáy phải ít mảng + đủ to; không tầng nào quá đông ô / mảng. Chỉ cảnh báo (xử lý bắt buộc trong lượt chỉnh).
  if ((L.chainTiers || []).includes(tierKey)) {
    const ch = RT.chain(Gf, subjMask, info);
    const tbl = ch.table.map((t) => `tầng ${t.k}: ${t.n} mảng / ${t.cells} ô`).join(' · ');
    const stTxt = ch.start.spots.length ? 'vị trí mảng tầng 0 (x,y từ góc trái-trên): ' + ch.start.spots.map((s) => `${palette[ALPHA.indexOf(s.ch)] || '?'} ${s.size}ô @${s.x},${s.y}`).join('; ') : '';
    const stOk = ch.start.n >= 1 && ch.start.n <= L.startMaxRegions && ch.start.minSize >= L.startMinRegion && ch.start.share >= L.startShareMin;
    add('warn', 'startBlock', stOk, `vùng tô tự do ở đáy (tầng 0): ≤ ${L.startMaxRegions} mảng, mỗi mảng ≥ ${L.startMinRegion} ô, tổng ≥ ${Math.round(L.startShareMin * 100)} % số ô`, `${ch.start.n} mảng, nhỏ nhất ${ch.start.minSize} ô, tổng ${f(ch.start.share * 100)} %`, SPEC.kit_actions.startBlock, stTxt);
    add('warn', 'waveSpread', ch.wave.maxShare <= L.waveShareMax, `nền thành chuỗi mở khoá: không tầng nào chứa > ${Math.round(L.waveShareMax * 100)} % số ô nền`, `tầng ${ch.wave.maxK} chứa ${f(ch.wave.maxShare * 100)} %${subjMask ? ' (không tính chủ thể mẫu)' : ''}`, SPEC.kit_actions.waveSpread, tbl);
    add('warn', 'waveWidth', ch.wave.maxWidth <= L.waveWidthMax, `không tầng nào mở > ${L.waveWidthMax} mảng cùng lúc`, `tầng ${ch.wave.widthK} mở ${ch.wave.maxWidth} mảng`, SPEC.kit_actions.waveWidth, tbl);
  }
  // chi tiết QUÁ VỤN (GD 16/12): ô nền thuộc mảng ≤ fragMidSize ô ≤ fragMidClean (cảnh báo, PHẢI xử lý trong lượt chỉnh phong cách)
  if ((L.chainTiers || []).includes(tierKey) && L.fragMidSize) {
    const fm = RT.fragSmall(Gf, subjMask, L.fragMidSize, info);
    const fmSpots = fm.spots.length ? 'vị trí (x,y từ góc trái-trên): ' + fm.spots.map((q) => `${palette[ALPHA.indexOf(q.ch)] || '?'} ${q.size}ô @${q.x},${q.y}`).join('; ') : '';
    add('warn', 'fragMid', fm.share <= L.fragMidClean, `chi tiết không quá vụn: ô nền thuộc mảng ≤ ${L.fragMidSize} ô ≤ ${Math.round(L.fragMidClean * 100)} %`, `${f(fm.share * 100)} % = ${fm.cells} ô trong ${fm.n} mảng ≤ ${L.fragMidSize} ô` + (subjMask ? ' (không tính chủ thể mẫu)' : ''), SPEC.kit_actions.fragMid, fmSpots);
  }
  // NỀN NHIỀU MÀU + MẢNG TO CẤT SÂU (GD 17/12; cảnh báo, PHẢI xử lý trong lượt chỉnh): màu viền không tính
  if ((L.chainTiers || []).includes(tierKey) && L.spreadTopMax) {
    const cs = RT.colourSpread(Gf, info, {});
    const cx = `màu lớn nhất ${f(cs.topShare * 100)} % · ${cs.nCols} màu ≥ 3 % · một màu chiếm ${f(cs.patchTop * 100)} % số mảng` + (cs.outline.length ? ` (không tính màu viền ${cs.outline.join(' ')})` : '');
    add('warn', 'colourSpread', cs.topShare <= L.spreadTopMax && cs.nCols >= L.spreadColsMin && cs.patchTop <= L.spreadPatchMax, `nền nhiều màu, không spam vài màu chính: màu lớn nhất ≤ ${Math.round(L.spreadTopMax * 100)} % ô, ≥ ${L.spreadColsMin} màu ≥ 3 % ô, không màu nào chiếm > ${Math.round(L.spreadPatchMax * 100)} % số mảng`, cx, SPEC.kit_actions.colourSpread);
    add('warn', 'sameLayerDup', cs.dupLayer <= L.dupLayerMax, `hai mảng cùng màu không mở cùng tầng: ô thuộc mảng trùng màu với mảng khác CÙNG TẦNG ≤ ${Math.round(L.dupLayerMax * 100)} %`, `${f(cs.dupLayer * 100)} %`, SPEC.kit_actions.sameLayerDup);
    if (cs.nBig >= 2) add('warn', 'bigDeep', cs.bigL0 <= L.bigL0Max && cs.bigMean >= L.bigMeanMin, `mảng to (≥ ${cs.bigMin} ô) cất sâu: mở ngay từ đầu ≤ ${Math.round(L.bigL0Max * 100)} % ô mảng to, tầng TB ≥ ${f(L.bigMeanMin)} × Lmax`, `${cs.nBig} mảng to (${f(cs.bigCells * 100)} % ô): mở ngay ${f(cs.bigL0 * 100)} %, tầng TB ${f(cs.bigMean)} × Lmax`, SPEC.kit_actions.bigDeep);
  }
  // chủ thể to: đường mở khoá tới chủ thể (chỉ khi có mặt nạ chủ thể); chỉ cảnh báo
  const B = SPEC.bigSubject;
  if (B && subjMask && opts.subjectRef) {
    const share = subjMask.reduce((s, r) => s + r.filter(Boolean).length, 0) / (w * h);
    if (share >= B.shareMin) {
      const rt = RT.route(Gf, subjMask, info);
      if (rt) {
        add('warn', 'subjectLate', rt.subjL0 <= B.subjL0Max && rt.subjMean >= B.subjMeanMin, `chủ thể to mở SAU nền (ô chủ thể mở ngay từ đầu ≤ ${Math.round(B.subjL0Max * 100)} %, tầng TB ≥ ${f(B.subjMeanMin)} × Lmax)`, `mở ngay ${f(rt.subjL0 * 100)} %, tầng TB ${f(rt.subjMean)} × Lmax (Lmax = ${rt.Lmax})`, SPEC.kit_actions.subjectLate);
        add('warn', 'routeWinding', rt.winding >= B.windingMin, `đường mở khoá vòng quanh tới chủ thể (đi lên → sang bên → xuống chủ thể; ≥ ${B.windingMin}/4 dấu hiệu)`, `${rt.winding}/4 (chủ thể muộn ${rt.subjLate ? '✓' : '✗'}, đi lên ${rt.up ? '✓' : '✗'}, sang bên ${rt.side ? '✓' : '✗'}, xuống chủ thể ${rt.down ? '✓' : '✗'})`, SPEC.kit_actions.routeWinding);
      }
    }
  }
} catch (e) { /* không đo được: bỏ qua */ }
// đồng đều art style (cảnh báo, không tính điểm): khối 3×3 nghèo chi tiết nhất so với trung vị
try {
  const ev = require('./fidelity.cjs').detailEvenness({ w, h, rows, palette });
  const NAMES = ['trên-trái', 'trên-giữa', 'trên-phải', 'giữa-trái', 'giữa', 'giữa-phải', 'dưới-trái', 'dưới-giữa', 'dưới-phải'];
  add('warn', 'detailEven', ev.evenness >= 0.35, 'chi tiết đồng đều giữa các vùng (khối 3×3 nghèo nhất ≥ 0,35 × trung vị) — art style không lệch', f(ev.evenness) + ` (nghèo nhất: ${NAMES[ev.worstBlock]})`, `vùng ${NAMES[ev.worstBlock]} trống / phẳng hơn hẳn: thêm vật, kết cấu, 2–3 tông, viền tối cho vật ở đó`);
} catch (e) { /* bỏ qua */ }
// ---- BẮT BUỘC theo bậc
for (const m of T.must) {
  const v = P[m.metric]; const ok = (m.min == null || v >= m.min) && (m.max == null || v <= m.max);
  add('must', m.id, ok, m.text, f(v), m.fix);
}
// ---- NÊN (tiêu chí mềm)
const should = T.should.concat((SPEC.extra_should && SPEC.extra_should[tierKey]) || []);
const core = new Set(T.should.map((s) => s.id));
for (const s of should) {
  const v = P[s.metric]; const ok = (s.op === '>=' ? v >= s.value : v <= s.value) && (s.min == null || v >= s.min);
  checks.push({ grp: core.has(s.id) ? 'should' : 'warn', id: s.id, ok, text: s.text, value: f(v), fix: s.fix });
}
// ---- kết luận
const must = checks.filter((c) => c.grp === 'must'), sh = checks.filter((c) => c.grp === 'should');
const mustFail = must.filter((c) => !c.ok), shOk = sh.filter((c) => c.ok).length;
let verdict, code;
if (mustFail.length) { verdict = 'KHÔNG ĐẠT (vi phạm điều bắt buộc)'; code = 2; }
else if (shOk >= T.need) { verdict = 'ĐẠT'; code = 0; }
else if (shOk >= T.accept) { verdict = 'CHẤP NHẬN (cảnh báo: còn thiếu tiêu chí mềm)'; code = 1; }
else { verdict = 'KHÔNG ĐẠT (quá ít tiêu chí mềm)'; code = 2; }

const result = {
  name: G.name || path.basename(gridFile), tier: tierKey, tierLabel: T.label, spec: SPEC.version, w, h, verdict, code,
  mustPassed: must.length - mustFail.length, mustTotal: must.length, shouldPassed: shOk, shouldTotal: sh.length, need: T.need, accept: T.accept, aim: T.aim || null,
  checks, metrics: Object.fromEntries(SPEC.info_metrics.map((k) => [k, P[k]])), topRegions: P.topRegions, cls: P.cls,
};
  return { result, P };
}
module.exports = { evaluate, SPEC };
