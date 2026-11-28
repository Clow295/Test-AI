/* Đặc trưng cấu trúc tranh của Crystal Fill (luật mở: hàng đáy + loang vùng + mở 4 ô kề), dùng chung features.cjs.
 * node ours.cjs --levels 1-300 --shard i/n --out f.json */
'use strict';
const fs=require('fs'),path=require('path');
const F=require('./features.cjs');
const {createGame}=require('../../../playtest/lib/game-loader.cjs');
const args=Object.fromEntries(process.argv.slice(2).reduce((a,x,i,v)=>(x.startsWith('--')?a.concat([[x.slice(2),v[i+1]]]):a),[]));
const root=path.resolve(args.root||path.join(__dirname,'../../out/verify60b/site'));
const BR=createGame(root);
const [a,b]=(args.levels||'1-100').split('-').map(Number);const [si,sn]=(args.shard||'0/1').split('/').map(Number);
function peel(W,H,colors,openRows,diag){
  const N=W*H,rg=F.regionsOf(W,H,colors,new Uint8Array(N).fill(1),diag);
  const open=new Uint8Array(N),depth=new Int16Array(N).fill(-1),done=new Uint8Array(rg.sizes.length);
  for(let i=0;i<Math.min(H,openRows)*W;i++)open[i]=1;
  const cellsOf=rg.sizes.map(()=>[]);for(let i=0;i<N;i++)cellsOf[rg.id[i]].push(i);
  for(let L=0;L<400;L++){
    const sel=[];for(let g=0;g<done.length;g++)if(!done[g]&&cellsOf[g].some(i=>open[i]))sel.push(g);
    if(!sel.length)break;
    for(const g of sel){done[g]=1;for(const i of cellsOf[g]){depth[i]=L;}}
    for(const g of sel)for(const i of cellsOf[g]){const x=i%W;if(x>0)open[i-1]=1;if(x<W-1)open[i+1]=1;if(i>=W)open[i-W]=1;if(i+W<N)open[i+W]=1;}
  }
  return depth;
}
const out=[];
for(let n=a;n<=b;n++){if(n%sn!==si)continue;
  try{const def=BR.getLevelDef(n);const lay=BR.Generator.generateBase(def,{noStore:true});
    const N=lay.W*lay.H;const depth=peel(lay.W,lay.H,lay.colors,lay.openRows,lay.diagonal);
    const st=F.structure({W:lay.W,H:lay.H,color:Array.from(lay.colors),depth,has:new Uint8Array(N).fill(1),diag:lay.diagonal});
    out.push({n,tier:def.tier,diff:def.difficulty,W:lay.W,H:lay.H,B:lay.blocks.length,C:lay.columns.filter(c=>c.length).length,...st});
  }catch(e){out.push({n,error:String(e).slice(0,100)});}
}
fs.writeFileSync(path.resolve(args.out),JSON.stringify(out));
