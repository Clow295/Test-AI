import fs from 'node:fs/promises';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const out='/home/longvv/.t3/projects/crystalfill/outputs/f6a27efb-economy';
const data=JSON.parse(await fs.readFile(out+'/config-tree-source.json','utf8'));
const desc=JSON.parse(await fs.readFile(out+'/config-descriptions.json','utf8'));
const wb=await SpreadsheetFile.importXlsx(await FileBlob.load(out+'/CrystalFill_Economy_Template_1.xlsx'));
const sheet=wb.worksheets.add('Config tree - Template 2');sheet.showGridLines=false;
const sourceText=new Map();for(const s of data.sources)sourceText.set(s.file,await fs.readFile(data.projectRoot+'/'+s.file,'utf8'));
const colHeaders=['config_name','Tên dễ hiểu (VI / EN)','Mô tả ngắn / tác dụng','Config data (hiện tại, kèm đơn vị)','Config data sửa mới','File chứa config trong project'];
const rows=[],meta=[],seen=new Set(),units=[];
function title(label,description='',depth=0){rows.push([label,description,null,null,null]);meta.push({type:depth?'branch':'feature',depth});}
function tokens(text){const re=/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[A-Za-z_$][\w$]*|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[^\s]/gi;let arr=[];for(const m of text.matchAll(re)){if(m[0].startsWith('//')||m[0].startsWith('/*'))continue;arr.push({v:m[0],p:m.index});}return arr;}
function locations(file,start,prefix){
 const text=sourceText.get(file),ts=tokens(text.slice(start)),result=new Map();let i=0;
 const key=v=>v[0]==="'"||v[0]==='"'?v.slice(1,-1):v;
 const skip=()=>{let depth=0;while(i<ts.length){const v=ts[i].v;if(depth===0&&[',','}',']'].includes(v))break;if(['(','{','['].includes(v))depth++;if([')','}',']'].includes(v))depth--;i++;}};
 const parse=p=>{if(!ts[i])return;result.set(p,text.slice(0,start+ts[i].p).split('\n').length);const v=ts[i].v;
  if(v==='{'){i++;while(i<ts.length&&ts[i].v!=='}'){if(ts[i].v===','){i++;continue;}const k=key(ts[i++].v);if(ts[i]?.v===':'){i++;parse(p?p+'.'+k:k);}else skip();if(ts[i]?.v===',')i++;}i++;}
  else if(v==='['){i++;let n=0;while(i<ts.length&&ts[i].v!==']'){parse(p+'['+n+++']');if(ts[i]?.v===',')i++;}i++;}
  else skip();
 };parse(prefix);return result;
}
const cfgText=sourceText.get('js/config.js'),cfgStart=cfgText.indexOf('{',cfgText.indexOf('BR.CONFIG ='));
const configLoc=locations('js/config.js',cfgStart,'CONFIG');
const manifestLoc=locations('horus-game.json',sourceText.get('horus-game.json').indexOf('{'),'horus-game');
const remoteByPath=new Map(data.remoteDefs.params.map(p=>[p.path,p]));
const overrides={'CONFIG.coinsPerWin':20,'CONFIG.startCoins':600};
const fieldNames={from:'Mốc bắt đầu áp dụng',to:'Mốc kết thúc',on:'Bật/tắt tính năng',max:'Giới hạn tối đa',min:'Giới hạn tối thiểu',version:'Phiên bản dữ liệu',name:'Tên hiển thị',title:'Tiêu đề hiển thị',desc:'Mô tả preset',defaults:'Giá trị mặc định của preset',sku:'Mã sản phẩm IAP',id:'Định danh',usd:'Giá bán niêm yết',coins:'Gold được cấp',boosters:'Số lượt của mỗi loại booster',infMin:'Thời lượng vô hạn tim',once:'Chỉ mua một lần',fromWins:'Số lần thắng để mở gói',hours:'Thời hạn gói',promo:'Gói được dùng cho offer',icon:'Định danh icon',art:'Định danh ảnh',band:'Màu nền thẻ',tag:'Nhãn nổi bật',perDay:'Giới hạn mỗi ngày',label:'Nhãn hiển thị',path:'Đường dẫn config',scope:'Phạm vi cấu hình',type:'Kiểu dữ liệu',pattern:'Mẫu giá trị hợp lệ',key:'Mã định danh'};
const diffNames={tutorialCount:'Số màn hướng dẫn đầu game',normalFrom:'Ngưỡng điểm phân loại Normal',hardFrom:'Ngưỡng điểm phân loại Hard',superFrom:'Ngưỡng điểm phân loại Super Hard',simpleUpTo:'Màn cuối áp dụng xếp xe đơn giản',spamSafeUpTo:'Màn cuối yêu cầu bot kéo ngẫu nhiên vẫn thắng',colorStrictUpTo:'Màn cuối áp ngưỡng màu nghiêm ngặt',colorStrict:'Ngưỡng gộp màu đầu game',colorLimitUpTo:'Màn cuối áp giới hạn màu gần nhau',colorLimit:'Ngưỡng gộp màu giai đoạn tiếp theo',practice:'Số màn luyện sau khi mở mechanic',practiceLoop:'Số màn luyện trong vòng pacing',practiceOld:'Xác suất thêm mechanic cũ ở màn luyện',focusAfter:'Xác suất dùng mechanic mới sau luyện tập',loopLen:'Độ dài vòng pacing mechanic',earlyUpTo:'Ranh giới pacing đầu và giữa game',superMilestone:'Chu kỳ mốc Super Hard',superEvery:'Chu kỳ Super Hard về sau',softHardUpTo:'Màn cuối áp Hard nhẹ',softHardFail:'Lose-rate bot mục tiêu của Hard nhẹ',slot:'Trọng số số xe cất đồng thời',park:'Trọng số số lượt cất xe',per:'Điểm hoặc trọng số cho mỗi đơn vị',each:'Điểm cho mỗi màu vượt ngưỡng',near:'Ngưỡng đo màu gần nhau',unlockMax:'Trần hàng mở trong tạo màn',openMax:'Trần xe mở sẵn trong tạo màn'};
function extraDescription(path,ctx,v){
 const leaf=path.split('.').at(-1).replace(/\[\d+\]/g,''),last=/\[(\d+)\]$/.exec(path);
 if(/\.levels\[\d+\]$/.test(path))return {description:'Điểm độ khó author của màn '+(+last[1]+1)+'; có thể khác tag/độ khó đo được.',unit:'điểm 0–100'};
 if(/\.unlock\./.test(path))return {description:'Màn mở mechanic '+leaf+'.',unit:'màn'};
 if(/\.cols\./.test(path))return {description:'Số cột xe mặc định của tier '+leaf+'.',unit:'cột'};
 if(/hardEnds|superEnds/.test(path))return {description:'Đuôi số màn dùng để đặt Hard/Super theo nhịp thiết kế.',unit:'đuôi số'};
 if(/\.combo\[/.test(path))return {description:'Điểm cộng khi có '+last[1]+' loại mechanic trong màn.',unit:'điểm'};
 if(ctx.variable==='LANGS')return {description:path.endsWith('[0]')?'Mã ngôn ngữ hỗ trợ.':'Tên ngôn ngữ trong Settings.'};
 if(ctx.variable==='LOOK_DEFAULT'||ctx.variable==='BR.EDITS_DATA.look'){
  const noun={board:'tranh',cart:'xe',pic:'tranh',slots:'ô chờ',queue:'hàng xe',boost:'thanh booster',coin:'Gold HUD',level:'nút level',menu:'nút cài đặt'};
  const m=/^(pic|slots|queue|boost|coin|level|menu)(X|Y|Scale)$/.exec(leaf);
  if(m)return {description:(m[2]==='Scale'?'Hệ số kích thước ':m[2]==='X'?'Dịch ngang ':'Dịch dọc ')+noun[m[1]]+'.',unit:m[2]==='Scale'?'×':'% khung'};
  const look={boardTilt:'Góc nghiêng tranh',cartView:'Góc camera nhìn xe',cartLean:'Góc nghiêng xe',cartSize:'Hệ số cỡ xe',colGap:'Khoảng cách cột xe',rowStep:'Khoảng cách hàng xe',lightAz:'Góc phương vị đèn',lightEl:'Góc cao đèn',ambient:'Cường độ sáng môi trường',shadow:'Độ đậm bóng đổ',shadowSoft:'Độ mềm bóng đổ'};
  return {description:(look[leaf]||leaf)+'. '+(ctx.variable.includes('EDITS')?'Override đi kèm bản build.':'Fallback nếu không có override.'),unit:/Tilt|View|Lean|Az|El/.test(leaf)?'độ':undefined};
 }
 if(leaf in diffNames)return {description:diffNames[leaf]+'.'};
 if(ctx.variable==='QUALITY')return {description:leaf==='dpr'?'Giới hạn hệ số pixel ratio của preset chất lượng.':'Độ phân giải shadow map của preset chất lượng.',unit:leaf==='dpr'?'×':'pixel'};
 if(leaf in fieldNames)return {description:fieldNames[leaf]+'.',unit:leaf==='usd'?'USD':leaf==='coins'?'Gold':leaf==='infMin'?'phút':undefined};
 if(last)return {description:ctx.description.replace(/;.*$/,'')+' — phần tử '+last[1]+'.',unit:ctx.unit};
 return {description:ctx.description.replace(/;.*$/,'')+' — '+leaf+'.',unit:ctx.unit};
}
function getLocation(file,loc,path,baseLine=1){const line=loc?.get(path)||baseLine;return file+':'+line;}
function emit(path,value,ctx,depth=0){
 const object=value!==null&&typeof value==='object',children=object?Object.entries(value):[];
 if(object&&children.length){title('  '.repeat(depth)+'├─ '+path,ctx.branchDescription||'',depth+1);for(const [k,v]of children)emit(Array.isArray(value)?path+'['+k+']':path+'.'+k,v,ctx,depth+1);return;}
 const identity=ctx.file+'::'+path;if(seen.has(identity))throw Error('Duplicate config '+identity);seen.add(identity);
 let info=ctx.config?desc[path.replace(/^CONFIG\./,'')]:extraDescription(path,ctx,value);
 if(!info)throw Error('Missing description '+path);
 if(typeof info==='string')info={description:info};
 const remote=ctx.config?remoteByPath.get(path.replace(/^CONFIG\./,'')):null;
 if(remote)info={...info,description:info.description+(remote.scope==='remote'?' Có Remote Config '+remote.key+'.':' Chỉ sửa local/build.'),unit:remote.unit||info.unit};
 if(path==='CONFIG.winAd.mult'&&!info.description.includes('x3'))info={...info,description:info.description+' Đã đổi x3 → x2; hiện tại x2.'};
 if(/^CONFIG\.look\.(tile|panel|frame)$/.test(path))info={...info,description:info.description+' Giá trị sau override cuối config.js (không dùng ?board=old).'};
 let v=object?JSON.stringify(value):value,unit=info.unit;
 const sensitive=/(?:sdkKey|clientToken|appToken|licenseKey|devPassHash)/i.test(path);
 if(sensitive){v='[xem giá trị trong file nguồn]';unit=null;}
 if(value===null)v='null';if(value==='')v='""';
 let next=Object.hasOwn(overrides,path)?overrides[path]:null;
 rows.push(['  '.repeat(depth)+'└─ '+path,info.description,v,next,getLocation(ctx.file,ctx.locations,path,ctx.line)]);
 const i=rows.length-1;meta.push({type:'config',path,file:ctx.file,unit,value,next,redacted:sensitive});
 if(unit&&typeof v==='number')units.push({i,unit});
}
const groups=[
 ['Kinh tế — Gold và thưởng thắng',['coinsPerWin','coinsHard','coinsSuper','startCoins','winAd','winAuto']],
 ['Booster — giá, mở khóa và quà ban đầu',['boosterShop','boosterShopOnly','boosterUnlock','boosterGift','startBoosters','quickBoxes']],
 ['Hồi sinh, tim và ô chờ',['continueCost','revive','freeRevive','lives','adSlot','slotCount','openSlots','maxSlots','fullSlotsLose']],
 ['Quảng cáo và pop-up No Ads',['ads','noAdsOffer']],
 ['Shop IAP — gói Gold',['coinPacks']],['Shop IAP — gói và offer',['noAds','removeAds','bundles','failOffer','offers','shopCards','webPaySheet']],
 ['Daily Reward và Collection',['daily','collReward']],['Onboarding và gợi ý',['ftue','tutFail','tutorial','hint','nextUnlockWin']],
 ['Luật puzzle và thao tác',['openRows','diagonal','autoJump','autoSortMinCarts','drag','previewDefault','previewLevels','slotGhosts']],
 ['Level — vòng lặp, online và tạo màn',['levelLoop','levelsOnline','gen']],
 ['Xử lý tranh và bảng màu',['pictureColorExact','pictureSquare','picturePockets','smallPicturesUpTo','tutorialShrink','pictureMinRegion','keepDetails','palette','paletteExtraFrom','shownGapUpTo','paletteExtra']],
 ['Hoạt ảnh và tốc độ tô',['anim','fillSpeeds','defaultSpeed']],['Combo và hiệu ứng bàn chơi',['combo','boardFx','glare']],
 ['Hiển thị và ngôn ngữ',['layout','look','i18n']],['Nhắc chơi và đánh giá',['notify','rateUs']],
 ['Hệ thống, bản lưu và dev',['version','saveKey','saveVersion','privacyUrl','remote','devTools','devPassHash']],
];
const covered=new Set();for(const [label,keys]of groups){title(label);for(const k of keys){if(!(k in data.config))throw Error('Unknown '+k);covered.add(k);emit('CONFIG.'+k,data.config[k],{file:'js/config.js',config:true,locations:configLoc});}}
if(Object.keys(data.config).some(k=>!covered.has(k)))throw Error('Uncovered CONFIG root');
let previous='';for(const e of data.extra){if(e.group!==previous){title(e.group);previous=e.group;}
 let loc,baseLine=e.line;
 if(e.variable.startsWith('BR.')){const text=sourceText.get(e.file),root=e.variable.split('.').slice(0,2).join('.');const start=text.indexOf('{',text.indexOf(root+' ='));loc=locations(e.file,start,root);}
 else{const text=sourceText.get(e.file),m=[...text.matchAll(new RegExp('^([ \\t]*)(?:const|let|var)\\s+'+e.variable+'\\s*=\\s*','gm'))].sort((a,b)=>a[1].length-b[1].length)[0];loc=locations(e.file,m.index+m[0].length,e.variable);}
 emit(e.variable,e.value,{...e,locations:loc},0);
}
const manifestGroups={remoteConfig:'Remote Config — giá trị seed trong manifest',products:'IAP — danh mục sản phẩm đăng ký',ads:'Ads — danh sách placement SDK',events:'Telemetry — danh mục event đăng ký',release:'Release — tiêu chí manifest',sdk:'SDK — cấu hình tích hợp',android:'Android — tích hợp SDK',ios:'iOS — tích hợp SDK'};
for(const k of Object.keys(data.manifest)){title(manifestGroups[k]||'Manifest — '+k);const val=data.manifest[k];
 const description=k==='remoteConfig'?'Giá trị seed gửi lên Remote Config; không phải giá trị Firebase live.':k==='products'?'Thuộc tính đăng ký sản phẩm với SDK/store.':k==='events'?'Đăng ký hoặc ánh xạ sự kiện telemetry.':'Cấu hình manifest của ứng dụng.';
 const walk=(path,v,depth=0)=>{const r=path.startsWith('horus-game.remoteConfig.')?data.remoteDefs.params.find(d=>d.key===path.split('.').at(-1)):null;
  if(r&&!(v&&typeof v==='object')){
   const name=path,identity='horus-game.json::'+name;if(seen.has(identity))throw Error(identity);seen.add(identity);
   rows.push(['  '.repeat(depth)+'└─ '+name,(r.note||r.label)+' Seed → CONFIG.'+r.path+'; không phải remote live.',v,null,getLocation('horus-game.json',manifestLoc,path)]);meta.push({type:'config',path:name,file:'horus-game.json',value:v,next:null});return;
  }
  if(v&&typeof v==='object'&&Object.keys(v).length){title('  '.repeat(depth)+'├─ '+path,'',depth+1);for(const [key,a]of Object.entries(v))walk(Array.isArray(v)?path+'['+key+']':path+'.'+key,a,depth+1);}else emit(path,v,{file:'horus-game.json',locations:manifestLoc,description,variable:'manifest'},depth);
 };walk('horus-game.'+k,val);
}
const friendlyNames={coinsPerWin:'Thưởng thắng màn thường',coinsHard:'Thưởng thắng màn Hard',coinsSuper:'Thưởng thắng màn Super Hard',startCoins:'Gold khởi đầu',winAd:'Quảng cáo thưởng cuối màn',winAuto:'Tự nhận thưởng thắng',boosterShop:'Giá mua booster',boosterShopOnly:'Giới hạn lựa chọn mua booster',boosterUnlock:'Mốc mở khóa booster',boosterGift:'Quà khi mở khóa booster',startBoosters:'Booster khởi đầu',continueCost:'Giá hồi sinh cơ bản',revive:'Hồi sinh',freeRevive:'Hồi sinh miễn phí lần đầu',lives:'Tim / lượt chơi',adSlot:'Ô chờ mở bằng quảng cáo',slotCount:'Ô chờ dùng thiết kế màn',openSlots:'Ô chờ mở sẵn',maxSlots:'Trần ô chờ mặc định',fullSlotsLose:'Thua khi đầy ô chờ',ads:'Quảng cáo xen giữa',noAdsOffer:'Lời mời mua No Ads',coinPacks:'Gói Gold',noAds:'Gói No Ads kèm quà',removeAds:'Gói tắt quảng cáo',bundles:'Các gói vật phẩm',failOffer:'Gói cứu trợ khi thua',offers:'Điều kiện hiện offer',daily:'Thưởng hằng ngày',collReward:'Thưởng Collection',ftue:'Trải nghiệm người mới',tutFail:'Hướng dẫn thua và hồi sinh',tutorial:'Hướng dẫn chơi',hint:'Gợi ý nước đi',nextUnlockWin:'Thông báo tính năng sắp mở',openRows:'Hàng xe mở sẵn',diagonal:'Kết nối màu theo đường chéo',autoJump:'Tự lan sang vùng cùng màu',autoSortMinCarts:'Ngưỡng xe để tự hoàn thành',drag:'Thao tác kéo thả',previewDefault:'Xem trước mặc định',previewLevels:'Mốc màn bật xem trước',slotGhosts:'Bóng xe trong ô chờ',levelLoop:'Vòng lặp level',levelsOnline:'Level tải online',gen:'Tham số tạo màn',palette:'Bảng màu chính',paletteExtra:'Bảng màu bổ sung',anim:'Hoạt ảnh',fillSpeeds:'Preset tốc độ tô',defaultSpeed:'Tốc độ tô mặc định',combo:'Combo',boardFx:'Hiệu ứng bàn chơi',glare:'Hiệu ứng ánh sáng',layout:'Bố cục màn chơi',look:'Hiển thị và giao diện',i18n:'Ngôn ngữ',notify:'Thông báo nhắc chơi',rateUs:'Lời mời đánh giá',version:'Phiên bản',saveKey:'Khóa lưu tiến trình',saveVersion:'Phiên bản bản lưu',privacyUrl:'Link chính sách riêng tư',remote:'Kiểm tra Remote Config',devTools:'Bật công cụ dev',devPassHash:'Mã băm khóa Dev Settings',hand:'Hand / Grab',shuffle:'Shuffle / Swap',pick:'Pick & Pour',fill:'Magnet',mystery:'Xe ẩn màu',link:'Xe nối xích',ice:'Hộp băng',blaster:'Máy hút',shelf:'Kệ hai tầng',lock:'Khóa màu',RULES_DEFAULT:'Luật độ khó dự phòng',SCORING_DEFAULT:'Trọng số tính điểm độ khó',TEMPLATES:'Mẫu đường cong độ khó',MECHANICS:'Danh mục mechanic',LOOK_DEFAULT:'Hiển thị mặc định',QUALITY:'Preset chất lượng đồ họa',SFX_LEVEL:'Âm lượng hiệu ứng chung',SFX_VOL:'Âm lượng từng hiệu ứng',LANGS:'Danh sách ngôn ngữ',HARD_VOL:'Âm lượng thông báo Hard',SUPER_VOL:'Âm lượng thông báo Super Hard',SORT_LOW:'Nốt gốc tiếng sort',SORT_TOP:'Trần cao độ tiếng sort',GEM_NOTE:'Nốt gốc tiếng gem'};
function friendlyName(m,row){
 if(m.type==='feature')return null;
 const path=m.path||row[0].replace(/^[\s├└─]+/,''),plain=path.replace(/^CONFIG\./,'').replace(/^BR\./,'');
 if(path==='CONFIG.winAd.mult')return 'Hệ số thưởng ads cuối màn';if(path==='CONFIG.winAd.from')return 'Màn mở quảng cáo thưởng cuối màn';
 const level=/\.levels\[(\d+)\]$/.exec(path);if(level)return 'Điểm độ khó màn '+(+level[1]+1);
 const remote=path.startsWith('horus-game.remoteConfig.')?data.remoteDefs.params.find(d=>d.key===path.split('.').at(-1)):remoteByPath.get(plain);
 if(remote)return remote.label;
 const last=plain.split('.').at(-1);if(friendlyNames[plain])return friendlyNames[plain];
 if(m.type==='branch'){
  const item=/\[(\d+)\]$/.exec(last),base=last.replace(/\[.*$/,'');return (friendlyNames[base]||friendlyNames[last]||base.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replaceAll('_',' '))+(item?' — mục '+(+item[1]+1):'');
 }
 let text=(row[1]||'').split(/;|\.\s/)[0].replace(/\s+—\s+.*$/,'').replace(/\s*\([^)]*\)\s*$/,'').replace(/[.]$/,'');
 if(text.length>85){const key=last.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replaceAll('_',' ');text=friendlyNames[last]||key;}
 return text||friendlyNames[last]||last;
}
const displayRows=rows.map((r,i)=>[r[0],friendlyName(meta[i],r),...r.slice(1)]);
if(meta.some((m,i)=>m.type==='config'&&!displayRows[i][1]))throw Error('Missing friendly name');
sheet.getRange('A2:F2').merge();sheet.getRange('A2').values=[['TEMPLATE 2 — CÂY CONFIG CRYSTALFILL']];
sheet.getRange('A2:F2').format={font:{name:'Arial',size:15,bold:true},rowHeight:30};
const notes=[
 'Nguồn: '+data.projectRoot+' · Snapshot '+data.extractedAt.slice(0,10)+'. Từng config được ghi theo đường dẫn đầy đủ; chỉ cột sửa mới có thay đổi chưa áp dụng.',
 'Data hiện tại = mặc định trong file / override đi kèm build, chưa tính save local, query thử nghiệm hoặc Firebase live. Config tắt vẫn được liệt kê. Chỉ ghi sửa mới: Normal20, start600.',
 'Bao gồm CONFIG, độ khó (cả điểm từng màn), preset/hiển thị/âm thanh và manifest SDK/Remote. Không bung pixel/xe của từng level, bản dịch, asset nhị phân hay logic hàm. Key/token: xem file nguồn.',
 'Đơn vị nằm ngay trong ô data; 0/1 và true/false giữ đúng kiểu nguồn. Dòng tô màu là tính năng/nhánh; ô sửa mới vàng là thay đổi đề xuất. Lịch sử ads x3 → x2 đã nằm trong mô tả CONFIG.winAd.mult.',
];
notes.forEach((text,i)=>{sheet.getRange('A'+(3+i)+':F'+(3+i)).merge();sheet.getRange('A'+(3+i)).values=[[text]];sheet.getRange('A'+(3+i)+':F'+(3+i)).format={font:{name:'Arial',size:10,color:'#595959'},rowHeight:30,wrapText:true,verticalAlignment:'center'};});
sheet.getRange('A8:F8').values=[colHeaders];sheet.getRange('A8:F8').format={font:{name:'Arial',size:11,bold:true,color:'#FFFFFF'},fill:'#356854',wrapText:true,rowHeight:36,verticalAlignment:'center'};
const start=9,end=8+rows.length;sheet.getRange('A'+start+':F'+end).values=displayRows;
sheet.getRange('A'+start+':F'+end).format={font:{name:'Arial',size:11},rowHeight:38,verticalAlignment:'center',wrapText:true};
sheet.getRange('A1:A'+end).format.columnWidth=72;sheet.getRange('B1:B'+end).format.columnWidth=43;sheet.getRange('C1:C'+end).format.columnWidth=82;sheet.getRange('D1:E'+end).format.columnWidth=28;sheet.getRange('F1:F'+end).format.columnWidth=43;
sheet.getRange('D9:E'+end).setNumberFormat('#,##0.########');
meta.forEach((m,i)=>{const r=start+i;if(m.type==='feature')sheet.getRange('A'+r+':F'+r).format={fill:'#C9DAF8',font:{name:'Arial',size:11,bold:true},rowHeight:28};else if(m.type==='branch')sheet.getRange('A'+r+':F'+r).format={fill:'#F0F4F8',font:{name:'Arial',size:11,bold:true},rowHeight:27};else{
 if(m.next!==null)sheet.getRange('E'+r).format.fill='#FFF2CC';
 const len=rows[i][1].length;if(len>150)sheet.getRange('A'+r+':F'+r).format.rowHeight=54;
 if(typeof rows[i][2]==='number')sheet.getRange('D'+r).setNumberFormat(Number.isInteger(rows[i][2])?'#,##0':'#,##0.########');
 if(m.next!==null)sheet.getRange('E'+r).setNumberFormat(Number.isInteger(m.next)?'#,##0':'#,##0.########');
 if(typeof rows[i][2]==='string'&&rows[i][2].length>110)sheet.getRange('A'+r+':F'+r).format.rowHeight=Math.min(250,20*Math.ceil(rows[i][2].length/25));
 }});
units.forEach(({i,unit})=>{const fmt=(Number.isInteger(rows[i][2])?'#,##0':'#,##0.########')+'" '+unit.replaceAll('"','')+'"';sheet.getRange('D'+(start+i)).setNumberFormat(fmt);if(meta[i].next!==null)sheet.getRange('E'+(start+i)).setNumberFormat(fmt);});
sheet.freezePanes.freezeRows(8);sheet.freezePanes.freezeColumns(2);
wb.recalculate();
const changed=meta.flatMap((m,i)=>m.type==='config'&&m.next!==null?[{path:m.path,row:start+i,value:rows[i][2],newValue:m.next}]:[]);
if(changed.length!==2||!changed.some(c=>c.path==='CONFIG.coinsPerWin'&&c.newValue===20)||!changed.some(c=>c.path==='CONFIG.startCoins'&&c.newValue===600))throw Error('Wrong pending changes');
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:15},maxChars:1000})).ndjson);
await fs.writeFile(out+'/config-tree-rows.json',JSON.stringify({configCount:seen.size,rowCount:rows.length,changed,rows,displayRows,meta,sources:data.sources},null,2));
const diffRow=meta.findIndex(m=>m.path==='BR.DIFFICULTY_DATA.normalFrom')+start,audioRow=meta.findIndex(m=>m.path==='SFX_LEVEL')+start;
for(const [a,b,n]of [[1,28,'opening'],[changed.find(x=>x.path==='CONFIG.startCoins').row-4,changed.find(x=>x.path==='CONFIG.startCoins').row+4,'start-gold'],[meta.findIndex(m=>m.path==='CONFIG.winAd.mult')+start-3,meta.findIndex(m=>m.path==='CONFIG.winAd.mult')+start+3,'win-ad'],[diffRow-2,diffRow+12,'difficulty'],[audioRow-1,audioRow+16,'audio']]){const img=await wb.render({sheetName:sheet.name,range:'A'+a+':F'+b,scale:1,format:'png'});await fs.writeFile(out+'/template2-'+n+'.png',new Uint8Array(await img.arrayBuffer()));}
await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Template_2.xlsx');
console.log(JSON.stringify({configs:seen.size,rows:rows.length,changed}));
