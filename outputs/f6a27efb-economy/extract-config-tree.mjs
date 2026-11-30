import fs from 'node:fs/promises';
import vm from 'node:vm';
import crypto from 'node:crypto';
const game='/home/longvv/Project/crystal-fill-sort-puzzle',out='/home/longvv/.t3/projects/crystalfill/outputs/f6a27efb-economy';
const sources=[];
const sandbox={window:null,BR:{},location:{search:''},console:{log(){},warn(){},error(){}},localStorage:{getItem(){return null},setItem(){}},navigator:{},document:{}};sandbox.window=sandbox;
vm.createContext(sandbox);
for(const file of ['js/config.js','js/remote-defs.js','js/difficulty-data.js','js/edits-data.js']){
 const text=await fs.readFile(game+'/'+file,'utf8');vm.runInContext(text,sandbox,{filename:file,timeout:2000});sources.push({file,sha256:crypto.createHash('sha256').update(text).digest('hex')});
}
// Extract only named authored literal/default blocks, without loading rendering/SDK code.
function initializer(text,start){
 let i=start,depth=0,quote=null,line=false,block=false;
 for(;i<text.length;i++){
  const c=text[i],next=text[i+1];
  if(line){if(c==='\n')line=false;continue;}
  if(block){if(c==='*'&&next==='/'){block=false;i++;}continue;}
  if(quote){if(c==='\\'){i++;continue;}if(c===quote)quote=null;continue;}
  if(c==='/'&&next==='/'){line=true;i++;continue;}if(c==='/'&&next==='*'){block=true;i++;continue;}
  if(c==='"'||c==="'"||c==='`'){quote=c;continue;}
  if('({['.includes(c))depth++;if(')}]'.includes(c))depth--;
  if(c===';'&&depth===0)return text.slice(start,i);
 }
 throw Error('Unterminated initializer');
}
const extraDefs=JSON.parse(await fs.readFile(out+'/config-extra-definitions.json','utf8'));
const extracted=[];
const excluded=[];
const environments=new Map();
for(const def of extraDefs){
 if(['SCRIPTS','BOOSTER_SCRIPTS'].includes(def.variable)){excluded.push({...def,reason:'Kịch bản có hàm chạy theo trạng thái ván; không phải bảng config tĩnh. CONFIG.tutorial vẫn được liệt kê đầy đủ.'});continue;}
 const text=await fs.readFile(game+'/'+def.file,'utf8');
 if(def.variable.startsWith('BR.')){
  const value=def.variable.split('.').slice(1).reduce((v,k)=>v[k],sandbox.BR);
  extracted.push({...def,line:text.slice(0,text.indexOf('BR.'+def.variable.split('.')[1]+' =')).split('\n').length,value:JSON.parse(JSON.stringify(value))});continue;
 }
 const candidates=[...text.matchAll(new RegExp('^([ \\t]*)(?:const|let|var)\\s+'+def.variable+'\\s*=\\s*','gm'))];
 const m=candidates.sort((a,b)=>a[1].length-b[1].length)[0];if(!m)throw Error('Missing declaration '+def.file+':'+def.variable);
 const expression=initializer(text,m.index+m[0].length);
 if(!environments.has(def.file)){
  const env={Math,BR:sandbox.BR};for(const m of text.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g))env[m[1]]=()=>{};
  for(const m of text.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^;]*?\)|[A-Za-z_$][\w$]*)\s*=>/g))env[m[1]]=()=>{};
  environments.set(def.file,env);
 }
 const env=environments.get(def.file);
 let value;try{value=vm.runInNewContext('('+expression+')',env,{timeout:2000});}catch(error){throw Error(def.file+':'+def.variable+': '+error.message);}
 env[def.variable]=value;
 const json=JSON.stringify(value,(k,v)=>typeof v==='function'?undefined:v);if(json===undefined){excluded.push({...def,reason:'Hàm tính toán, không phải giá trị config tĩnh.'});continue;}
 extracted.push({...def,line:text.slice(0,m.index).split('\n').length,value:JSON.parse(json)});
 if(!sources.some(s=>s.file===def.file))sources.push({file:def.file,sha256:crypto.createHash('sha256').update(text).digest('hex')});
}
const manifest=JSON.parse(await fs.readFile(game+'/horus-game.json','utf8'));
sources.push({file:'horus-game.json',sha256:crypto.createHash('sha256').update(await fs.readFile(game+'/horus-game.json')).digest('hex')});
const data={projectRoot:game,extractedAt:new Date().toISOString(),config:JSON.parse(JSON.stringify(sandbox.BR.CONFIG)),remoteDefs:JSON.parse(JSON.stringify(sandbox.BR.REMOTE_DEFS)),difficultyData:JSON.parse(JSON.stringify(sandbox.BR.DIFFICULTY_DATA)),editsLook:sandbox.BR.EDITS_DATA.look,editsRevision:sandbox.BR.EDITS_DATA.rev,manifest,extra:extracted,sources,excluded};
await fs.writeFile(out+'/config-tree-source.json',JSON.stringify(data,null,2));
console.log('Extracted',sources.length,'source files;',extracted.length,'additional authored definitions.');
