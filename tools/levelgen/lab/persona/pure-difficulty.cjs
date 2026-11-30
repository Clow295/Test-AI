/* Independent seeded first attempts: no journeys, churn, ads, revive or boosters. */
const fs=require('fs'),path=require('path');
const {BR,C,cfg,layoutOf,playAttempt}=require('./persona-sim.cjs');
const {wilson,fingerprint,target}=require('./model.cjs');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d;};
const root=path.resolve(arg('root','/home/longvv/Project/crystal-fill-sort-puzzle'));
const outPath=path.resolve(arg('out',path.resolve(__dirname,'../../../../report/persona/v2/pure-difficulty.json')));
const n=+arg('runs',200), seed=+arg('seed',1), bounds=arg('levels','1-100').split('-').map(Number);if(bounds.length===1)bounds.push(bounds[0]);
const stats=a=>({n:a.length,mean:a.length?a.reduce((s,x)=>s+x,0)/a.length:null,median:a.length?a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)]:null,min:a.length?Math.min(...a):null,max:a.length?Math.max(...a):null});
const classification=(ci,t)=>!t?'not-applicable':ci.high<t[0]?'below-target':ci.low>t[1]?'above-target':'overlaps-target';
function main(){
  if(!Number.isInteger(n)||n<200)throw new Error('Pure difficulty requires n>=200 per level/mode');
  const out={schemaVersion:2,meta:{root,n,seed,levels:bounds,openSlots:C.openSlots,slotCount:C.slotCount,fingerprint:fingerprint(root),noChurn:true,noAds:true,noRevive:true,noBoosters:true,assumptions:['epsilon is per-action casual/smart mixture, not a calibrated player failure probability','GDD §8.5 targets are hypotheses; 0.75*casual and epsilon=.75 are different estimates','Tutorial actions/holdsAuto not simulated; pure rules/action lifecycle only']},levels:[],elapsedMs:0};
  const modes=[{id:'smart',mode:'smart'},{id:'casual',mode:'casual'},{id:'epsilon075',eps:.75},{id:'epsilon005',eps:.05}];
  const t0=Date.now();
  for(let lv=bounds[0];lv<=bounds[1];lv++){
    const L=layoutOf(lv),t=target(lv,L.tier), row={level:lv,tier:L.tier,gddTarget:t,modes:{}};
    for(let mi=0;mi<modes.length;mi++){
      const m=modes[mi],P={...cfg._defaults,...m,slip:0,explore:0,epsF:0,disableRevive:true},rs=[];
      for(let i=0;i<n;i++)rs.push(playAttempt(L,{P,emo:{lv,F:0,rust:0},S:{freeRevive:false,coins:0},rng:BR.util.mulberry32((seed*1000003+lv*100003+i*7919+mi*17389)>>>0)}));
      const valid=rs.filter(r=>['won','failed'].includes(r.terminalStatus)),failed=valid.filter(r=>!r.won),ci=wilson(failed.length,valid.length);
      row.modes[m.id]={trials:n,validTrials:valid.length,firstFail:ci,firstFailProgress:stats(failed.map(r=>r.firstFailProgress)),moves:stats(valid.map(r=>r.moves)),firstFailMoves:stats(failed.map(r=>r.moves)),slots:stats(valid.map(r=>r.maxSlots)),firstFailSlots:stats(failed.map(r=>r.maxSlots)),terminalStatus:Object.fromEntries([...new Set(rs.map(r=>r.terminalStatus))].map(s=>[s,rs.filter(r=>r.terminalStatus===s).length])),guard:rs.filter(r=>r.guardHit).length,noMove:rs.filter(r=>r.noMove).length,errors:rs.flatMap(r=>r.errors),warnings:[...new Set(rs.flatMap(r=>r.warnings))]};
    }
    row.targetComparison=classification(row.modes.epsilon075.firstFail,t);
    row.pointEstimateComparison=!t?'not-applicable':row.modes.epsilon075.firstFail.rate<t[0]?'below-target':row.modes.epsilon075.firstFail.rate>t[1]?'above-target':'inside-target';
    const casual=row.modes.casual.firstFail;
    row.gddScaledCasual={rate:.75*casual.rate,low:.75*casual.low,high:.75*casual.high,n:casual.n,note:'0.75 × casual fail per GDD; scaled interval, not Wilson binomial of human outcomes'};
    row.smartConstraint=L.tier==='hard'?.10:L.tier==='super'?.25:null;
    out.levels.push(row);
    if(lv%10===0)console.error('pure L'+lv,Date.now()-t0+'ms');
  }
  out.elapsedMs=Date.now()-t0;
  fs.mkdirSync(path.dirname(outPath),{recursive:true});fs.writeFileSync(outPath,JSON.stringify(out));
  writeMarkdown(out,outPath.replace(/\.json$/,'.md'));console.error('wrote',outPath,out.elapsedMs+'ms');
}
function writeMarkdown(d,file){
 const pc=x=>x==null?'—':(100*x).toFixed(1)+'%',f=x=>x==null?'—':x.toFixed(2);
 const lines=['# Pure difficulty v2 — L'+d.meta.levels.join('–'),'','Mỗi màn/mode: '+d.meta.n+' attempt độc lập, seeded; '+d.meta.openSlots+' ô mở. Không churn/ads/revive/booster. Thời gian '+(d.elapsedMs/1000).toFixed(1)+'s. SHA256 `'+d.meta.fingerprint.digest+'`.','','GDD §8.5 là đích [GT] cho người chơi: ε=.75 là hỗn hợp bot theo action, không đồng nhất với 0.75 × tỉ lệ thua casual. Cả hai được xuất riêng. CI Wilson95 chỉ cho các trials kết thúc bình thường; guard/noMove/error phải đọc kèm validTrials. Tutorial forced actions chưa mô hình.','','Mỗi ô: fail k/n (Wilson95). `below/above-target` khi toàn bộ CI nằm ngoài đích; `overlaps-target` chưa phân biệt được với đích. CI không hiệu chỉnh 100 phép so sánh. Đích Hard L10/L15 ≤18%; Hard sau đó ở L5–30 20–30%; Super L≤30 không có đích.','','| Màn | Tier | Đích | Smart | Casual | ε=.75 | ε=.05 | ε=.75 so đích (CI) |','|---|---|---|---|---|---|---|---|'];
 const cell=m=>`${m.firstFail.k}/${m.firstFail.n} [${pc(m.firstFail.low)}, ${pc(m.firstFail.high)}]`;
 for(const l of d.levels)lines.push(`| ${l.level} | ${l.tier} | ${l.gddTarget?l.gddTarget.map(pc).join('–'):'—'} | ${['smart','casual','epsilon075','epsilon005'].map(k=>cell(l.modes[k])).join(' | ')} | ${l.targetComparison} |`);
 lines.push('','## Màn lệch đích (toàn CI ngoài đích)','');
 for(const l of d.levels.filter(l=>['below-target','above-target'].includes(l.targetComparison)))lines.push(`- L${l.level} ${l.tier}: ${l.targetComparison}; ε=.75 ${cell(l.modes.epsilon075)}; đích ${l.gddTarget.map(pc).join('–')}.`);
 lines.push('','## Ràng buộc bot giỏi Hard ≥10% / Super ≥25%','');
 for(const l of d.levels.filter(l=>l.smartConstraint!=null))lines.push(`- L${l.level} ${l.tier}: smart ${cell(l.modes.smart)}; tối thiểu ${pc(l.smartConstraint)}; ${l.modes.smart.firstFail.high<l.smartConstraint?'below-minimum':l.modes.smart.firstFail.low>=l.smartConstraint?'meets-minimum':'uncertain'}.`);
 lines.push('','## Tiến độ OOS đầu và nước/ô (ε=.75)','', '| Màn | Thua n | Progress TB | Nước TB tất cả / khi thua | Max slots TB tất cả / khi thua | guard/noMove/errors |','|---|---:|---:|---:|---:|---|');
 for(const l of d.levels){const m=l.modes.epsilon075;lines.push(`| ${l.level} | ${m.firstFailProgress.n} | ${pc(m.firstFailProgress.mean)} | ${f(m.moves.mean)}/${f(m.firstFailMoves.mean)} | ${f(m.slots.mean)}/${f(m.firstFailSlots.mean)} | ${m.guard}/${m.noMove}/${m.errors.length} |`);}
 fs.writeFileSync(file,lines.join('\n')+'\n');
}
if(require.main===module)main();module.exports={classification,stats,writeMarkdown};
