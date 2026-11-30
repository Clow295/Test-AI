/* Schema-v2-only report. Never loads legacy v1 what-if files. */
const fs = require('fs'), path = require('path');
const { wilson } = require('./model.cjs');
const arg = (k,d) => { const i=process.argv.indexOf('--'+k); return i>0?process.argv[i+1]:d; };
const DIR=path.resolve(arg('dir',path.resolve(__dirname,'../../../../report/persona/v2')));
const OUT=path.resolve(arg('out',path.join(DIR,'PERSONA_SIM_v2.md')));
function load(file) { const d=JSON.parse(fs.readFileSync(file,'utf8')); if(d.schemaVersion!==2) throw new Error('Schema v2 required: '+file); return d; }
const fmt = x => x==null?'—':Number(x).toFixed(2);
const pct = x => x==null?'—':(x*100).toFixed(1)+'%';
const ci = c => `${c.k}/${c.n} ${pct(c.rate)} [${pct(c.low)}, ${pct(c.high)}]`;
function bandAgg(P,a,b) {
  const rows=Object.entries(P.per).filter(([lv])=>+lv>=a&&+lv<=b).map(([,r])=>r);
  const sum=k=>rows.reduce((s,r)=>s+(r[k]||0),0);
  const n=sum('attempted'), first=rows.reduce((s,r)=>s+r.firstAttemptWin.k,0), wins=sum('won');
  return { reached:sum('reached'), attempted:n, won:wins, attempts:sum('attempts'), terminalFail:sum('terminalFail'), oos:sum('failN'),
    firstAttemptWin:wilson(first,n), winWithoutRevive:wilson(rows.reduce((s,r)=>s+r.winWithoutRevive.k,0),wins),
    attemptsPerWin:wins?sum('attemptsToWinSum')/wins:null, movesPerAttempt:sum('attempts')?sum('movesSum')/sum('attempts'):null,
    interPerPlayer:sum('adsInter')/P.runs, rewardedPerPlayer:sum('adsRewarded')/P.runs,
    interPerPlayerLevel:sum('reached')?sum('adsInter')/sum('reached'):null,
    guard:sum('guard'), noMove:sum('noMove'), errors:rows.reduce((s,r)=>s+r.errors.length,0) };
}
function main() {
  const base=load(path.join(DIR,'persona-sim.json')), L=[]; const p=s=>L.push(s||'');
  p('# Persona simulation v2'); p();
  p(`Schema 2; ${base.meta.runs} seeded runs/persona; L${base.meta.levels.join('–')}; ${base.meta.openSlots} open slots. Seed ${base.meta.seed}. Fingerprint SHA256: \`${base.meta.fingerprint.digest}\`.`);
  p('Timing attempt dùng số thao tác bot thành công (actions), loại nước sweep tự động: actions × 2.4 × P.t + 6 [GT]. moveTol dùng actions; thời gian animation/autosort chưa mô hình riêng. Cột nước bên dưới vẫn là Rules.moves, gồm sweep.'); p();
  p('Luật action dùng plainEnd + afterAction chung với playtest (compact/sweep). Tutorial forced actions/holdsAuto không mô hình; action logic được kiểm, không khẳng định tương đương toàn bộ trải nghiệm UI.'); p();
  p(`Timing bảng thắng [GT]: thao tác cố định sau ${base.meta.winActionSeconds}s; Horus kiểm inter ở CONFIG.ads.interAfterFx=${base.meta.ads.interAfterFx}s. ×2 trước lần kiểm chặn inter; ×2 sau lần kiểm không xoá inter. Giả định ads luôn sẵn sàng và hoàn tất, không mô hình tải/lỗi SDK. CLAIM sớm kiểm ở winLeave sau thời gian coin-flight cố định 0.6s [GT]; tie đúng 2s ưu tiên lần kiểm. Đây không phải timing người thật.`);
  p('Tất cả tham số hành vi/cảm xúc là [GT]. NoAds và mọi purchase/paid offer đã tắt; không mô phỏng giá trị kinh tế hoặc doanh thu. P14 chỉ mô hình nghỉ sau attempt, không kiểm resume ván dở.'); p();
  p('firstAttemptWin = thắng attempt đầu, chưa từng OOS/revive / số player-level đã bắt đầu attempt. winWithoutRevive = attempt thắng không revive / số player-level thắng (có thể retry trước đó). Terminal fail = attempt kết thúc failed; OOS gồm cả lần sau đó được revive. firstFailProgress lấy OOS đầu mỗi player-level.');
  p('Khoảng Wilson95 dùng k/n ghi ngay trong bảng. Survival dùng runs độc lập trong persona. Số gộp nhiều màn cùng người có phụ thuộc: Wilson gộp chỉ mô tả mẫu, không phải CI độc lập cho retention hay dự báo người thật.'); p();
  p('| Persona | Còn hết dải, Wilson95 | Attempts | OOS / terminal fail | Inter/người | Rewarded/người | Inter/player-level | guard/noMove/errors |');
  p('|---|---|---:|---:|---:|---:|---:|---|');
  for(const P of base.personas){const g=bandAgg(P,...base.meta.levels);p(`| ${P.id} | ${ci(P.survival)} | ${g.attempts} | ${g.oos}/${g.terminalFail} | ${fmt(g.interPerPlayer)} | ${fmt(g.rewardedPerPlayer)} | ${fmt(g.interPerPlayerLevel)} | ${g.guard}/${g.noMove}/${g.errors} |`);}
  p(); p('## Điểm rời và đóng góp trội (không phải nguyên nhân)'); p();
  for(const P of base.personas) p(`- ${P.id}: exitPoint ${JSON.stringify(P.exitPoints)}; dominantContribution ${JSON.stringify(P.dominantContribution)}.`);
  p(); p('Hazard vẫn có F/B/T/A và nền. Rời ngay sau inter là exitPoint, không được diễn giải là “rời vì quảng cáo”. aScale chỉ nhân độ nhạy A một lần tại mỗi phép tính hazard; không nhân gA.');
  for(const P of base.personas){p();p('## '+P.id+' — '+P.name);p();
    p('| Dải | Tới / bắt đầu / thắng | First attempt win, Wilson95 | Win without revive, Wilson95 | Attempts TB để thắng | Nước TB/attempt | OOS / terminal fail |');p('|---|---:|---|---|---:|---:|---:|');
    for(const [a,b] of [[1,10],[11,30],[31,60],[61,100]]){const g=bandAgg(P,a,b);p(`| ${a}–${b} | ${g.reached}/${g.attempted}/${g.won} | ${ci(g.firstAttemptWin)} | ${ci(g.winWithoutRevive)} | ${fmt(g.attemptsPerWin)} | ${fmt(g.movesPerAttempt)} | ${g.oos}/${g.terminalFail} |`);}
  }
  const explorer=base.personas.find(p=>p.id==='P06_explorer');
  if(explorer){p();p('## P06 — chiến lược mở màn của attempt thắng');p();p('explore = chọn ngẫu nhiên ứng viên vùng/xe hợp lệ, có fallback casual; không phải fuzz nước bất hợp lệ. Signature là chuỗi tối đa 6 trạng thái sau action của chính attempt thắng; không lấy attempt đầu thua. Distinct signatures không chứng minh số lời giải toàn màn.');p();p('| Màn | Tier | Thắng | Signature khác nhau | guard/noMove/errors |');p('|---|---|---:|---:|---|');for(const [lv,r] of Object.entries(explorer.per))p(`| ${lv} | ${r.tier} | ${r.won} | ${r.distinctOpenings} | ${r.guard}/${r.noMove}/${r.errors.length} |`);}
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,L.join('\n')+'\n');console.log(OUT);
}
if(require.main===module) main();
module.exports={load,bandAgg,main};
