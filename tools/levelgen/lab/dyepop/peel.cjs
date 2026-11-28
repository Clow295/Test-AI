const F=require('./features.cjs');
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
module.exports=peel;
