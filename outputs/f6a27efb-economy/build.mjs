import fs from 'node:fs/promises';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const base='/home/longvv/.t3/projects/crystalfill',out=base+'/outputs/f6a27efb-economy';
const summaryOnly=process.argv.includes('--summary-only');
const tidyNotes=process.argv.includes('--tidy-notes');
const referenceLayout=process.argv.includes('--reference-layout');
const addWinAdNote=process.argv.includes('--add-win-ad-note');
const input=(summaryOnly||tidyNotes||referenceLayout||addWinAdNote)?out+'/CrystalFill_Economy_Balanced.xlsx':'/home/longvv/.t3/userdata/attachments/f6a27efb-6bb3-49cf-a7d1-a94d004150ea-27c24c90-892e-4354-865f-90501ad04dac-xlsx.xlsx';
const wb=await SpreadsheetFile.importXlsx(await FileBlob.load(input));
if(addWinAdNote){
 const s=wb.worksheets.getItem('Config thay đổi');
 s.getRange('A3').values=[['Lịch sử trước → sau điều chỉnh. Ads cuối màn x2 đã có trong config hiện tại; thưởng Normal và Gold đầu game vẫn là nhánh tài liệu.']];
 s.getRange('A3:F3').format.rowHeight=34;
 s.getRange('B8:C8').values=[['Trước thay đổi','Sau chốt sửa']];
 s.getRange('A11:F11').values=[['Hệ số Gold khi xem ads cuối màn',3,null,
 'Giảm phần Gold bổ sung qua ads để người xem nhiều quảng cáo không tích vốn quá nhanh. Giữ một lựa chọn tăng thưởng sau thắng, đồng thời bảo toàn giá trị của Gold và các gói IAP.',
 'Giữ nguyên thưởng gốc để so: tổng Gold sau ads giảm từ 3 lần xuống 2 lần (-33,3%); Gold thêm riêng nhờ ads giảm từ 2 lần xuống 1 lần (-50%). Ví dụ thưởng gốc 20: tổng 60 → 40, bonus 40 → 20.\nDự kiến: chậm tích Gold từ ads, tăng giá trị tương đối của IAP. Rủi ro: x2 kém hấp dẫn hơn, có thể giảm lượt xem hoặc tăng thời gian gom Gold; cần đo hành vi thực.',
 'Rewarded cuối màn; nguồn Gold và số dư ví; khả năng mua booster, revive/tim bằng Gold; giá trị tương đối của IAP; nhịp kiếm tài nguyên và retention. Không đổi thưởng gốc trong phép so này, không đổi ads revive.']];
 s.getRange('C11').formulas=[["='Hệ thống monet CrystalFill'!R16"]];
 s.getRange('A11:F11').format={font:{name:'Arial',size:11},wrapText:true,verticalAlignment:'center',rowHeight:165};
 s.getRange('B11:C11').setNumberFormat('"x"0');s.getRange('B11:C11').format.horizontalAlignment='right';
 s.getRange('A12').values=[['Tác động kết hợp: tăng vốn một lần để hỗ trợ đầu game; giảm thưởng Normal và hệ số ads cuối màn để hạ nguồn Gold lặp lại. Ads revive vẫn có thể tránh chi 900 Gold, nên cần theo dõi cả nguồn và chi trước khi kết luận cân bằng.']];
 wb.recalculate();
 if(s.getRange('C11').values[0][0]!==2)throw Error('Expected current win-ad multiplier x2');
 console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:10},maxChars:1000})).ndjson);
 const img=await wb.render({sheetName:s.name,range:'A1:F13',scale:1,format:'png'});await fs.writeFile(out+'/decision-summary.png',new Uint8Array(await img.arrayBuffer()));
 await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Balanced.xlsx');console.log('Added historical win-ad multiplier change x3 to x2.');process.exit(0);
}
if(referenceLayout){
 const name='Hệ thống monet CrystalFill',s=wb.worksheets.getItem(name);
 wb.recalculate();
 const sourceValues=s.getRange('A1:R144').values,sourceFormulas=s.getRange('A1:R144').formulas;
 const otherSheets=['Giả định economy','Config thay đổi'].map(n=>({s:wb.worksheets.getItem(n),formulas:wb.worksheets.getItem(n).getRange('A1:AN170').formulas}));
 const col=n=>{let r='';for(n++;n;n=Math.floor((n-1)/26))r=String.fromCharCode(65+(n-1)%26)+r;return r;};
 const ci=c=>[...c].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
 const addr=(c,r)=>col(c)+(r+1),mapping=new Map();
 const cell=(from,to)=>{if(mapping.has(from))throw Error('Duplicate '+from);mapping.set(from,to);};
 const block=(from,to)=>{const a=/([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(from),b=/([A-Z]+)(\d+)/.exec(to);for(let r=+a[2];r<=+a[4];r++)for(let c=ci(a[1]);c<=ci(a[3]);c++)cell(col(c)+r,col(ci(b[1])+c-ci(a[1]))+(+b[2]+r-a[2]));};
 // Core panels occupy the same upper-left, middle and upper-right areas as the reference.
 for(let r=11;r<=13;r++){cell('A'+r,'C'+(r-1));cell('B'+r,'D'+(r-1));cell('C'+r,'F'+(r-1));}
 block('A15:D21','B16');block('A30:E34','N10');block('F30:H34','U10');
 block('A45:B51','T17');block('A54:F55','K23');block('A60:E61','M123');
 cell('A57','N26');cell('B57','O26');cell('A35','N16');cell('B35','R16');
 block('A36:B39','H18');cell('A40','H11');cell('B40','K11');cell('A41','H17');cell('B41','J11');cell('A42','H12');cell('B42','K12');
 cell('A64','H28');cell('B64','J28');
 const order=[72,73,66,67,68,69,70,71,74,75,76,77,78];
 const iapCols={A:'C',B:'B',C:'D',D:'E',E:'J',F:'G',G:'H',H:'I',I:'K',J:'L',K:'N',L:'M',M:'O',N:'P',O:'Q',P:'R',Q:'S',R:'T'};
 for(const [a,b]of Object.entries(iapCols)){cell(a+'65',b+'30');order.forEach((r,i)=>cell(a+r,b+(31+i)));}
 block('A82:K89','V30');block('A93:G109','A53');block('A112:J125','A75');block('A129:K144','B94');
 block('F15:H19','M116'); // Existing unit-price/discount table becomes a supporting table.
 // Preserve every numeric input and formula, including any not in the visible core panels.
 const tail=[];for(let r=0;r<144;r++)for(let c=0;c<18;c++){const a=addr(c,r),v=sourceValues[r]?.[c],f=sourceFormulas[r]?.[c];if((f||typeof v==='number'||typeof v==='boolean')&&!mapping.has(a)){cell(a,'N'+(125+tail.length));tail.push({old:a,label:sourceValues[r]?.[0]||a});}}
 const remap=(formula,localMain)=>formula.split(/("(?:[^"]|"")*")/g).map((part,i)=>i%2?part:part.replace(/(?<![A-Za-z0-9_.])(?:(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*))!)?(\$?)([A-Z]{1,3})(\$?)(\d+)(?::(\$?)([A-Z]{1,3})(\$?)(\d+))?/g,(all,quoted,plain,ac,c,ar,r,bc,c2,br,r2)=>{
  const sheet=quoted?.replaceAll("''", "'")||plain;if(sheet?sheet!==name:!localMain)return all;
  const one=(c,r,absC,absR)=>{const dest=mapping.get(c+r);if(!dest)throw Error('Unmapped formula reference '+c+r+' in '+formula);const m=/([A-Z]+)(\d+)/.exec(dest);return absC+m[1]+absR+m[2];};
  const prefix=sheet?"'"+name+"'!":'';return prefix+one(c,r,ac,ar)+(c2?':'+one(c2,r2,bc,br):'');
 })).join('');
 s.getRange('A1:AF170').unmerge();s.getRange('A1:AF170').clear({applyTo:'all'});
 s.getRange('A1:AF170').format={font:{name:'Arial',size:10,color:'#202124'},rowHeight:20,verticalAlignment:'center',wrapText:true};
 s.showGridLines=true;s.freezePanes.unfreeze();
 const widths={A:6,B:18,C:22,D:27,E:27,F:15,G:17,H:14,I:14,J:18,K:15,L:14,M:14,N:18,O:16,P:17,Q:17,R:17,S:17,T:24,U:14,V:22,W:18,X:14,Y:14,Z:14,AA:14,AB:14,AC:14,AD:14,AE:16,AF:45};
 for(const [c,w]of Object.entries(widths))s.getRange(c+'1:'+c+'170').format.columnWidth=w;
 for(const [from,to]of mapping){const a=/([A-Z]+)(\d+)/.exec(from),r=+a[2]-1,c=ci(a[1]),f=sourceFormulas[r]?.[c],v=sourceValues[r]?.[c];if(f)s.getRange(to).formulas=[[remap(f,true)]];else if(v!==null&&v!==undefined&&v!=='')s.getRange(to).values=[[v]];}
 for(const {s:sheet,formulas}of otherSheets)for(let r=0;r<formulas.length;r++)for(let c=0;c<(formulas[r]?.length||0);c++){const f=formulas[r][c];if(f&&f.includes(name))sheet.getRange(addr(c,r)).formulas=[[remap(f,false)]];}
 const set=(a,v)=>{s.getRange(a).values=[[v]];},merge=(range,v)=>{s.getRange(range).merge();set(range.split(':')[0],v);};
 const header=(range,green=false)=>{s.getRange(range).format={fill:green?'#356854':'#C9DAF8',font:{name:'Arial',size:10,bold:true,color:green?'#FFFFFF':'#202124'},horizontalAlignment:'center',verticalAlignment:'center',wrapText:true,rowHeight:40,borders:{preset:'all',style:'thin',color:'#5F6368'}};};
 const grid=range=>{s.getRange(range).format.borders={preset:'all',style:'thin',color:'#5F6368'};};
 const title=(range,text)=>{merge(range,text);s.getRange(range).format.font.bold=true;};
 merge('A2:T3','SHOP IAP — CRYSTALFILL');s.getRange('A2:T3').format={fill:'#A4C2F4',font:{name:'Arial',size:20,bold:true},horizontalAlignment:'center',verticalAlignment:'center'};
 merge('A4:R5','Tổng hợp nguồn/chi Gold, thưởng và các gói IAP. Nhánh tài liệu: 20/60/100 + start600; chưa áp vào game.');
 merge('A6:R6','Ô vàng: input / value · Ô xanh: quy đổi · Ô đỏ: giả định. Lý do sửa: tab Config thay đổi.');
 title('B9:F9','Source');set('B10','#');set('C10','Name');set('D10','Earn by');set('F10','Used for');
 for(let r=10;r<=12;r++)s.getRange('D'+r+':E'+r).merge();set('B11',1);set('B12',2);header('B10:F10');grid('B10:F12');s.getRange('B11:F12').format.rowHeight=32;
 title('B15:E15','Sink');header('B16:E16');grid('B16:E22');s.getRange('B17:E22').format.rowHeight=35;
 set('B16','Sink');set('C16','Gold');set('D16','Value to Time');set('E16','Gold x3');
 s.getRange('B17:B22').format={fill:'#C9DAF8',font:{name:'Arial',size:10,bold:true},horizontalAlignment:'center'};s.getRange('D17:D22').format.fill='#FFE8B2';
 set('H10','Conversion table');set('I10','USD');set('J10','Time (m)');set('K10','Gold');set('L10','Level');header('H10:L10');
 set('H11','USD to Gold');set('I11',1);set('H12','Remove Ads');s.getRange('I12').formulas=[['=N31']];
 for(let i=0;i<3;i++){const r=13+i,rr=11+i;set('H'+r,['Normal','Hard','Super Hard'][i]);s.getRange('J'+r).formulas=[['=W'+rr]];s.getRange('K'+r).formulas=[['=O'+rr]];set('L'+r,1);}set('H16','1 Cycle');s.getRange('J16').formulas=[['=W14']];s.getRange('K16').formulas=[['=O14']];s.getRange('L16').formulas=[['=U14']];grid('H10:L16');s.getRange('I11:L16').format.fill='#B7DFCE';
 set('H17','Quy đổi / giả định');s.getRange('H17:I17').merge();s.getRange('H17:I17').format.fill='#C9DAF8';set('H18','Gold/phút + x2');set('H19','Gold/phút');set('H20','Gold/clear');set('H21','Phút/clear');grid('H18:I21');s.getRange('I18:I21').format.fill='#FFE8B2';
 header('N10:R10');grid('N10:R14');s.getRange('N11:N14').format={fill:'#C9DAF8',font:{name:'Arial',size:10,bold:true}};s.getRange('N10:R10').values=[['Level Type','Reward','Reward x2','Lịch sử flat40','Đang chạy']];
 set('N14','Gold / Cycle');s.getRange('N16:Q16').merge();set('N16','Hệ số x2 (từ L4)');
 set('T10','Level Type');for(let i=0;i<3;i++)set('T'+(11+i),['Normal','Hard','Super Hard'][i]);set('T14','Cycle');header('T10:W10');grid('T10:W14');set('U10','Weight / Pacing');set('V10','Time/level (s)');set('W10','Time/level (m)');
 title('T16:U16','Session model (giả định)');grid('T17:U23');s.getRange('T17:T23').format={fill:'#C9DAF8',font:{name:'Arial',size:10,bold:true}};s.getRange('T17:U23').format.rowHeight=25;
 header('K23:P23');grid('K23:P24');s.getRange('K24').format.fill='#FFE8B2';s.getRange('P24').format.fill='#F4CCCC';s.getRange('P24').setNumberFormat('0.0%');s.getRange('K23:P23').values=[['ValueGold / phút ∞','HeartTime (m)','HeartLost / min','Gold / heart','HeartValue','WinRate']];
 merge('K25:P25','∞ tim: quy đổi giả định; không phải Gold trong ví hay toàn bộ thời gian thực dùng.');set('N26','Hồi tim (phút)');header('M123:Q123');grid('M123:Q124');set('M123','Độ nhạy WinRate');set('Q123','Mặc định (P24)');
 title('A28:F28','Bảng liệt kê IAP và quy đổi quà ra Gold');set('H28','USD → VND');s.getRange('J28').setNumberFormat('#,##0.0');
 const heads=['#','Type','Name','Nội dung gói','Content ID','Quy đổi Gold','Điều kiện thời gian','Số lượng','Popup riêng','Vị trí xuất hiện','Giá trị Gold','Bonus Value','USD sau phí 30%','USD','VND','Gold per $','Time value (min)','Value / Normal','Value / Hard','Value / Cycle'];
 s.getRange('A30:T30').values=[heads];header('A30:T30',true);s.getRange('A30:T30').format.rowHeight=62;grid('A30:T43');s.getRange('A31:T43').format.rowHeight=70;
 order.forEach((r,i)=>{const row=31+i;set('A'+row,i+1);s.getRange('F'+row).formulas=[['=K'+row]];s.getRange('N'+row).format.fill='#FFF2CC';s.getRange('F'+row).format.fill='#D9EAD3';s.getRange('B'+row).format.fill=r===72||r===73?'#F4CCCC':r<=71?'#FFE8B2':'#D9EAD3';});
 s.getRange('K31:K43').setNumberFormat('#,##0');s.getRange('L31:L43').setNumberFormat('0.0%');s.getRange('M31:N43').setNumberFormat('$0.00');s.getRange('O31:O43').setNumberFormat('#,##0" ₫"');s.getRange('P31:T43').setNumberFormat('#,##0.0');
 title('V28:AF28','Bảng quy đổi giá trị pack IAP');header('V30:AF30',true);grid('V30:AF37');s.getRange('V31:AF37').format.rowHeight=70;
 merge('A45:T45','Value là tham chiếu theo giá lẻ và ∞ tim giả định; không phải Gold có thể tiêu hoặc mức tiết kiệm thực tế.');
 title('A51:G51','Daily reward — đang TẮT');header('A53:G53',true);grid('A53:G58');s.getRange('A54:G58').format.rowHeight=32;
 for(let r=60;r<=69;r++){s.getRange('A'+r+':E'+r).merge();s.getRange('A'+r+':G'+r).format.rowHeight=25;}s.getRange('F54:F68').setNumberFormat('#,##0.0');
 title('A73:J73','Collection reward');header('A75:J75',true);grid('A75:J87');s.getRange('A76:J87').format.rowHeight=28;s.getRange('A88:G88').merge();s.getRange('H76:J88').setNumberFormat('#,##0.0');
 merge('A90:J90','Nhận một lần/trang; trang cuối chỉ có L100. Sau L100 không nhận lại Collection.');
 title('B92:L92','Config khác ảnh hưởng economy');header('B94:L94');grid('B94:L109');for(let r=94;r<=109;r++){s.getRange('C'+r+':E'+r).merge();s.getRange('F'+r+':L'+r).merge();s.getRange('B'+r+':L'+r).format.rowHeight=48;}
 title('M114:O114','Booster x3 — bảng bổ sung');header('M116:O116');grid('M116:O120');s.getRange('N117:N120').setNumberFormat('0.00%');
 tail.forEach(({label},i)=>set('M'+(125+i),label));

 set('C11','Gold');set('C12','Vô hạn tim');set('B21','Revive (+1 ô, tối đa 2 lần)');set('B22','Hồi 1 tim');
 s.getRange('J11:J16').setNumberFormat('0.00');s.getRange('K11:K16').setNumberFormat('#,##0');s.getRange('I11:I12').setNumberFormat('$0.00');
 s.getRange('U11:U14').setNumberFormat('#,##0');s.getRange('V11:W14').setNumberFormat('#,##0.0');s.getRange('U17:U23').setNumberFormat('0.00');s.getRange('I18:I21').setNumberFormat('0.0');
 s.getRange('L24:M24').setNumberFormat('0.000');s.getRange('N24:O24').setNumberFormat('#,##0.0');
 s.getRange('C17:C22').setNumberFormat('#,##0');s.getRange('D17:D22').setNumberFormat('0.0');s.getRange('E17:E20').setNumberFormat('#,##0');s.getRange('F31:F43').setNumberFormat('#,##0');
 s.getRange('A54:G54').format.rowHeight=48;set('G57','Chẵn: Shuffle; lẻ: Pick (value trung bình).');s.getRange('A57:G57').format.rowHeight=62;
 set('G63','Giả định: cả hai booster chưa mở.');s.getRange('A63:G63').format.rowHeight=44;
 s.getRange('B97:L97').format.rowHeight=60;s.getRange('B102:L103').format.rowHeight=66;
 s.getRange('W31:AE37').setNumberFormat('#,##0');
 // Verify relocated calculations and every formula in other sheets against the source values.
 wb.recalculate();const problems=[];
 for(const [from,to]of mapping){const a=/([A-Z]+)(\d+)/.exec(from),expected=sourceValues[+a[2]-1]?.[ci(a[1])];if(typeof expected==='number'){const actual=s.getRange(to).values[0][0];if(typeof actual!=='number'||Math.abs(actual-expected)>Math.max(1e-7,Math.abs(expected)*1e-9))problems.push({from,to,expected,actual});}}
 if(problems.length)throw Error('Relocation results differ: '+JSON.stringify(problems.slice(0,12)));
 const check=await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:20},maxChars:1000});console.log(check.ndjson);
 await fs.writeFile(out+'/layout-cell-map.json',JSON.stringify(Object.fromEntries(mapping),null,2));
 for(const [range,n]of [['A1:W26','reference-core'],['A28:T43','reference-iap'],['V28:AF37','reference-components'],['A51:L109','reference-support']]){const img=await wb.render({sheetName:name,range,scale:1,format:'png'});await fs.writeFile(out+'/'+n+'.png',new Uint8Array(await img.arrayBuffer()));}
 await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Balanced.xlsx');console.log('Reference layout exported; relocated numeric results verified. Extra cells:',tail);
 process.exit(0);
}
if(tidyNotes){
 const s=wb.worksheets.getItem('Hệ thống monet CrystalFill');
 const note=(range,text,height=25)=>{const r=s.getRange(range);r.unmerge();r.merge();s.getRange(range.split(':')[0]).values=[[text]];r.format={font:{name:'Arial',size:11,color:'#595959'},wrapText:true,verticalAlignment:'center',rowHeight:height};};
 s.getRange('A4').values=[['Nhánh cân bằng: 20 / 60 / 100 Gold; khởi đầu 600. Chưa áp vào game.\nThông số đang chạy nằm ở cột E của bảng thưởng.\nLý do điều chỉnh: tab Config thay đổi. Giả định và mô phỏng: tab Giả định economy.']];
 s.getRange('H8').values=[['Cập nhật 30/11/2026 · Các giá trị quy đổi là tham chiếu, không phải giá trị thực nhận.']];
 note('A23:H23','Giữ giá booster. Magnet chỉ bán x3; giá x1 là tham chiếu.');
 s.getRange('A24:H24').clear({applyTo:'contents'});s.getRange('A24:H24').format.rowHeight=9;
 note('A29:H29','B: nhánh cân bằng · D: lịch sử flat40 · E: đang chạy.');
 s.getRange('D36').values=[['Thời gian theo số hành động, chưa gồm suy nghĩ, retry và chờ tim. Gold/phút có x2 gồm thời gian ads giả định.']];
 note('A56:F56','Quy đổi: Gold/1 tim = Gold/phút × thời gian hồi tim; lấy 1 phút ∞ làm đơn vị.');
 s.getRange('A58').values=[['WinRate 90% là giả định. Chưa tính hồi tim tự nhiên, trần tim và phần buff không được sử dụng.']];
 note('A80:R80','Value IAP là quy đổi tham chiếu (giá lẻ, ∞ tim, Remove Ads), không phải Gold trong ví hay mức tiết kiệm thực tế.');
 note('A126:J126','Collection nhận một lần/trang; trang 12 chỉ có L100. Giá trị ∞ tim phụ thuộc WinRate giả định.');
 wb.recalculate();
 console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:20},maxChars:1000})).ndjson);
 for(const [range,name]of [['A1:R8','cover'],['A15:H29','booster-notes'],['A53:H61','hearts'],['A78:R82','iap-notes'],['A123:J128','collection-notes']]){const img=await wb.render({sheetName:s.name,range,scale:1,format:'png'});await fs.writeFile(out+'/tidy-'+name+'.png',new Uint8Array(await img.arrayBuffer()));}
 await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Balanced.xlsx');console.log('Shortened main-sheet notes; tables unchanged.');process.exit(0);
}
function addDecisionSummary(){
 const s=summaryOnly?wb.worksheets.getItem('Config thay đổi'):wb.worksheets.add('Config thay đổi');
 s.getRange('A1:F16').unmerge();s.getRange('A1:F16').clear({applyTo:'all'});s.getRange('A1:F16').format.rowHeight=20;s.showGridLines=false;
 const line=(range,value,height)=>{s.getRange(range).merge();s.getRange(range.split(':')[0]).values=[[value]];s.getRange(range).format={font:{name:'Arial',size:11},rowHeight:height,wrapText:true,verticalAlignment:'center'};};
 line('A2:F2','CONFIG THAY ĐỔI — LÝ DO VÀ TÁC ĐỘNG',30);s.getRange('A2:F2').format.font={name:'Arial',size:14,bold:true};
 line('A3:F3','Nhánh tài liệu chốt 30/11/2026; chưa áp vào game. Chỉ có hai config dưới đây thay đổi so với bản đang chạy.',28);
 line('A5:F5','Lý do tổng thể: giảm nguồn Gold lặp lại để tài nguyên giữ giá trị về dài hạn, đồng thời bổ sung vốn một lần để giai đoạn làm quen không thiếu hụt quá sớm. Mục tiêu là cân bằng khả năng kiếm và tiêu Gold, tạo lựa chọn dùng trợ giúp / xem ads / mua IAP theo nhu cầu; không dùng thiếu tài nguyên để ép người chơi.',52);
 s.getRange('A8:F10').values=[
 ['Config','Đang chạy','Chốt sửa','Vì sao chọn sửa?','Hệ quả của thay đổi','Hệ thống chịu ảnh hưởng'],
 ['Thưởng Normal (Gold)',null,null,'Màn thường chiếm phần lớn tiến trình nên thưởng này quyết định tốc độ Gold đi vào nền kinh tế. Giảm nguồn lặp lại giúp hạn chế tích lũy ở nhóm ít tiêu; giữ thưởng Hard/Super để phần thưởng màn khó nổi bật hơn.',
 'Trực tiếp: mỗi lần thắng Normal nhận ít hơn 20 Gold; bonus x2 cũng giảm 40 → 20. Giá mua giữ nguyên nên cần nhiều lần thắng Normal hơn để tự kiếm đủ Gold.\nDự kiến: user cân nhắc tiêu booster/revive hơn; IAP tăng giá trị tương đối với nguồn miễn phí. Rủi ro: nhóm thua hoặc dùng trợ giúp nhiều có thể thiếu Gold, xem ads nhiều hơn hoặc khó chịu; chưa chứng minh conversion tăng hay hết lạm phát.',
 'Nguồn Gold và số dư ví; tốc độ mua lại booster; revive/tim trả Gold; giá trị rewarded x2 và IAP; pacing tài nguyên theo level, retry và retention. Không đổi độ khó level hoặc sức mạnh công cụ.'],
 ['Gold đầu game',null,null,'Tăng vốn khởi đầu để bù một phần lượng Gold hụt do giảm thưởng Normal khi user đang làm quen. Dùng khoản cấp một lần để hỗ trợ đầu game mà không tăng nguồn Gold lặp lại về sau.',
 'Trực tiếp: thêm 200 Gold một lần, tương đương phần hụt thưởng của 10 lần thắng Normal không x2. Sau 15 màn: 900 Gold từ start + thắng, hoặc 1.000 khi nhận Collection trang đầu, chưa trừ chi.\nDự kiến: có vốn thử trợ giúp và giữ quyền chọn tiêu/để dành. Không bảo đảm đủ vốn nếu tiêu sớm; không xử lý được thiếu hụt do nhu cầu cao kéo dài.',
 'Onboarding và ví đầu game; trải nghiệm trợ giúp lần đầu; khả năng trả revive 900; thời điểm cần rewarded hoặc IAP/Starter; cách nhận thưởng Collection. Không phải nguồn thu lặp lại.'],
 ];
 s.getRange('B9').formulas=[["='Hệ thống monet CrystalFill'!E31"]];s.getRange('C9').formulas=[["='Giả định economy'!O3"]];
 s.getRange('B10').values=[[400]];s.getRange('C10').formulas=[["='Giả định economy'!S3"]];
 s.getRange('A8:F10').format={font:{name:'Arial',size:11},wrapText:true,verticalAlignment:'center'};
 s.getRange('A8:F8').format={fill:'#C9DAF8',font:{name:'Arial',size:11,bold:true},rowHeight:34,horizontalAlignment:'center'};
 s.getRange('A9:F10').format.rowHeight=145;s.getRange('A10:F10').format.fill='#F3F6FA';
 s.getRange('B9:C10').setNumberFormat('#,##0');s.getRange('B9:C10').format.horizontalAlignment='right';
 s.getRange('A1:A13').format.columnWidth=25;s.getRange('B1:C13').format.columnWidth=12;
 s.getRange('D1:D13').format.columnWidth=48;s.getRange('E1:E13').format.columnWidth=65;s.getRange('F1:F13').format.columnWidth=45;
 line('A12:F12','Tác động kết hợp: vốn đầu game tăng nhưng tổng Gold về dài hạn giảm vì thưởng Normal thấp hơn ở mỗi lần thắng. Ads revive vẫn có thể giữ vốn bằng cách tránh khoản chi 900, nên cần theo dõi cả Gold kiếm được và Gold thực chi trước khi kết luận cân bằng.',42);
 line('A13:F13','Kiểm chứng: theo dõi nguồn/chi và tồn Gold, booster/revive dùng, chuỗi lose–retry, thời gian ads, mua IAP và retention theo tiến trình. Lý do và hệ quả trên là ghi chú tại ngày chốt; các kết quả hành vi là giả thuyết cần đo, không tự cập nhật khi đổi input.',42);
}

if(summaryOnly){
 addDecisionSummary();wb.recalculate();
 console.log((await wb.inspect({kind:'table',range:'Config thay đổi!A8:F10',include:'values',tableMaxRows:15,tableMaxCols:8,maxChars:1600})).ndjson);
 console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:20},maxChars:1500})).ndjson);
 const img=await wb.render({sheetName:'Config thay đổi',range:'A1:F14',scale:1,format:'png'});await fs.writeFile(out+'/decision-summary.png',new Uint8Array(await img.arrayBuffer()));
 await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Balanced.xlsx');
 console.log('Updated decision summary only.');process.exit(0);
}
const data=JSON.parse(await fs.readFile(out+'/current-data.json','utf8')),cfg=data.config;
const main=wb.worksheets.getItem('Hệ thống monet CrystalFill'),sim=wb.worksheets.getItem('Giả định economy');
const set=(s,a,v)=>{s.getRange(a).values=[[v]];},formula=(s,a,f)=>{s.getRange(a).formulas=[[f]];};
const q="'Hệ thống monet CrystalFill'!",z="'Giả định economy'!";
const band=(s,a,text)=>{set(s,a.split(':')[0],text);s.getRange(a).merge();s.getRange(a).format={fill:'#C9DAF8',font:{name:'Arial',size:11,bold:true},rowHeight:26,wrapText:true};};
const table=(s,a,values)=>{s.getRange(a).write(values);s.getRange(a).format={font:{name:'Arial',size:11},rowHeight:25,verticalAlignment:'center'};};
const head=(s,a)=>{s.getRange(a).format={fill:'#C9DAF8',font:{name:'Arial',size:11,bold:true},wrapText:true,rowHeight:40,horizontalAlignment:'center',verticalAlignment:'center'};};
for(const s of [main,sim])s.showGridLines=false;
set(main,'A1','CRYSTAL FILL — ECONOMY CÂN BẰNG 20 / 60 / 100 + 600 GOLD');
set(main,'A4','Bản tài liệu cân bằng: thưởng Normal / Hard / Super Hard = 20 / 60 / 100, khởi đầu 600 Gold. Giá và cách bán booster giữ nguyên. Chưa áp vào game.\nGiữ bố cục file mẫu; mốc quy đổi dùng nhánh cân bằng. Cột E31:E33 là thưởng đang chạy 40 / 60 / 100.\nTimeplay, WinRate, phí nền tảng và tỷ giá đều là giả định. Giá trị quy đổi của gói không phải giá trị người chơi thực nhận hoặc willingness to pay.');
set(main,'H8','Bản xuất 30/11/2026. Giữ level, booster, revive, ads và IAP. Chỉ nhánh thưởng/start đổi trong tài liệu.');
set(main,'B12','Thắng màn, IAP, Collection, AD x2 từ L4, start 600 (nhánh tài liệu). Daily đang tắt.');
set(main,'A16','Hand / Grab');set(main,'A17','Shuffle / Swap');
set(main,'A23','Giữ giá x1/x3. Giá đơn vị và discount tại F:H chỉ là phép quy đổi; Magnet x1/1.000 là giá tham chiếu, hiện chỉ bán x3/2.900.');
set(main,'A24','Booster hỗ trợ một phần là mục tiêu thiết kế. Giá cao không bảo đảm sức mạnh phù hợp. Revive: lần chết thật đầu miễn phí, các lần sau 900 Gold hoặc AD, tối đa 2 lần/attempt.');
main.getRange('F15:H15').values=[['Gold / lượt x3','Discount x3','Cách bán']];head(main,'F15:H15');
for(let i=0;i<4;i++){const r=16+i,k=['hand','shuffle','pick','fill'][i];set(main,'B'+r,cfg.boosterShop[k][0][1]);set(main,'D'+r,cfg.boosterShop[k][1][1]);formula(main,'F'+r,`=D${r}/3`);formula(main,'G'+r,`=1-D${r}/(3*B${r})`);set(main,'H'+r,k==='fill'?'Chỉ x3':'x1 và x3');}
main.getRange('F16:F19').setNumberFormat('#,##0.0');main.getRange('G16:G19').setNumberFormat('0.00%');
set(main,'C15','Phút chơi quy đổi');
set(main,'A29','Reward B31:B33 liên kết nhánh cân bằng ở O3/P3/R3 tab Giả định. Cột E là cấu hình đang chạy; cột D giữ lịch sử flat40 của file mẫu.');
set(main,'B30','Reward cân bằng');set(main,'C30','Reward mỗi win có AD x2');set(main,'D30','Lịch sử flat40');set(main,'E30','Đang chạy 40/60/100');
for(const [r,c] of [[31,'O'],[32,'P'],[33,'R']])formula(main,'B'+r,`=${z}$${c}$3`);
set(main,'A36','Gold/phút khi x2 đủ điều kiện, gồm thời gian AD giả định');
formula(main,'C34',`=SUM(${z}R7:R106)`);
formula(main,'B36',`=ROUND(C34/(H34+COUNTIF(${z}A7:A106,">="&${z}$D$4)*${z}$AN$3/60),1)`);
set(main,'D36','Time level = (xe + lần cất lời giải) × giây/hành động + overhead. Chưa tính retry, suy nghĩ hoặc chờ tim. C34 trừ các màn chưa có x2. B36 cộng thời gian AD giả định.');
set(main,'A44','SESSION MODEL — giả định 20 phút/phiên × 1,75 phiên/ngày, chưa phải số đo Crystal Fill');
set(main,'A49','D0: clear tương đương, nếu mọi attempt thắng');set(main,'A50','D1: clear tích lũy, nếu mọi attempt thắng');set(main,'A51','D2: clear tích lũy, nếu mọi attempt thắng');
set(main,'F55',.9);
set(main,'A58','WinRate 90% là giả định biên để quy đổi ∞ tim, không phải ước lượng người thật. Bỏ hệ số bot cũ 0,75 ngoại suy từ một level. Value giả định không tính hồi tim tự nhiên, cap5, thời gian claim và phần ∞ tim hết khi offline.');
set(main,'C72','Chỉ tắt quảng cáo bắt buộc; rewarded vẫn có');set(main,'C73','Tắt QC bắt buộc + 2.000 Gold + mỗi booster x3; rewarded vẫn có');
set(main,'L65','USD sau phí giả định 30%');
set(main,'A80','Bonus Value dùng giá lẻ tham chiếu và giá trị ∞ tim giả định. Không phải mức tiết kiệm có thể thực hiện hay dự báo mua. Remove Ads quy đổi theo giá USD cơ sở, không dự báo doanh thu.');
set(main,'B130',600);formula(main,'B130',`=${z}$S$3`);main.getRange('B130').setNumberFormat('#,##0" Gold"');
set(main,'E130','Nhánh cân bằng; config game hiện tại start400');
set(main,'B131','Mỗi loại x2 khi bắt đầu; unlock bảo đảm ít nhất2, không cộng thêm2');
set(main,'E131','startBoosters; unlock topup = max(tồn kho, boosterGift)');
set(main,'B144','Remove Ads $5.99; No Ads Pack $9.99; chỉ tắt QC bắt buộc');
set(sim,'A1','GIẢ ĐỊNH ECONOMY — cấu hình đang chạy và nhánh cân bằng, chưa trừ chi tiêu');
set(sim,'A2','Đang chạy 40/60/100 + start400. Cân bằng 20/60/100 + start600. Giữ nguyên giá booster, pack, revive và ads.');
set(sim,'O2','Cân bằng — Normal');set(sim,'P2','Cân bằng — Hard');set(sim,'R2','Cân bằng — Super');set(sim,'S2','Start cân bằng');
set(sim,'O3',20);set(sim,'P3',60);set(sim,'R3',100);set(sim,'S3',600);
set(sim,'F4','Lịch sử flat40');set(sim,'I4','Đang chạy');set(sim,'L4','Đang chạy + x2');set(sim,'O4','Cân bằng (tài liệu)');set(sim,'R4','Cân bằng + x2');
set(sim,'AL2','Giây / hành động');set(sim,'AM2','Overhead (s)');set(sim,'AN2','Giây / AD');set(sim,'AL3',2.4);set(sim,'AM3',6);set(sim,'AN3',30);
head(sim,'AL2:AN2');sim.getRange('AL3:AN3').format.fill='#F4CCCC';
head(sim,'AL5:AM5');sim.getRange('AL5:AM5').values=[['Số xe hiện tại','Lần cất lời giải']];
const names={tut:'Very Easy',easy:'Easy',normal:'Normal',hard:'Hard',super:'Super Hard'};
for(const l of data.levels){const r=l.n+6;set(sim,'B'+r,names[l.tier]);set(sim,'C'+r,l.tier==='hard'?'Hard':l.tier==='super'?'Super Hard':'Normal');set(sim,'AL'+r,l.carts);set(sim,'AM'+r,l.parks);formula(sim,'D'+r,`=(AL${r}+AM${r})*$AL$3+$AM$3`);formula(sim,'I'+r,`=INDEX(${q}$E$31:$E$33,MATCH($C${r},${q}$A$31:$A$33,0))`);formula(sim,'L'+r,`=IF($A${r}<$D$4,I${r},I${r}*${q}$B$35)`);}
// Existing F:S comparison builds are required by the supplied form; preserve them.
set(sim,'U20','F:G = lịch sử flat40 của mẫu. I:M = đang chạy. O:S = cân bằng tài liệu. Kho Gold chưa gồm chi tiêu. AE:AJ bổ sung Collection claim ngay, một lần cho12trang.\nMốc15: cân bằng có900 chỉ từ start+thắng; cộng Collection trang1 là1.000. SauL100 loop31–100, Collection không lặp.\nTime, WinRate, session và AD duration là giả định. Nhu cầu người thật, churn và IAP conversion chưa được đo.');
sim.getRange('U20:AC27').format.wrapText=true;
sim.getRange('AE5:AJ5').values=[['Collection Gold','Collection tích lũy','Đang chạy + sổ','Đang chạy x2 + sổ','Cân bằng + sổ','Cân bằng x2 + sổ']];head(sim,'AE5:AJ5');
sim.getRange('AE6:AF6').values=[[0,0]];formula(sim,'AG6','=J6');formula(sim,'AH6','=M6');formula(sim,'AI6','=P6');formula(sim,'AJ6','=S6');
for(let r=7;r<=106;r++){formula(sim,'AE'+r,`=IF(OR(MOD(A${r},9)=0,A${r}=100),${q}$D$113,0)`);formula(sim,'AF'+r,`=AF${r-1}+AE${r}`);for(const [col,src]of [['AG','J'],['AH','M'],['AI','P'],['AJ','S']])formula(sim,col+r,`=${src}${r}+AF${r}`);}
sim.getRange('AE6:AJ106').setNumberFormat('#,##0');
band(sim,'U30:Y30','KHO GOLD GỒM COLLECTION — CHƯA TRỪ CHI TIÊU');
sim.getRange('U31:Y31').values=[['Xong level','Đang chạy','Cân bằng','Đang chạy x2','Cân bằng x2']];head(sim,'U31:Y31');
const marks=[10,15,16,20,30,43,50,65,80,100];
for(let i=0;i<marks.length;i++){let r=i+32;set(sim,'U'+r,marks[i]);for(const [col,src]of [['V','AG'],['W','AI'],['X','AH'],['Y','AJ']])formula(sim,col+r,`=INDEX($${src}$6:$${src}$106,MATCH($U${r},$A$6:$A$106,0))`);}
sim.getRange('V32:Y41').setNumberFormat('#,##0');
const chart=sim.charts.add('line',sim.getRange('U31:Y41'));chart.title='Gold nhận tích lũy, gồm Collection';chart.titleTextStyle.fontSize=12;chart.titleTextStyle.typeface='Arial';chart.setPosition('U44','AC61');
for(let i=0;i<chart.series.items.length;i++)chart.series.items[i].line={fill:['#6B7280','#2E75B6','#9E7C28','#3F8873'][i],style:'solid',width:2};
chart.yAxis={numberFormatCode:'#,##0',numberFormatSourceLinked:false};
band(sim,'A110:H110','GIẢ ĐỊNH & PHẠM VI — CÓ THỂ CHỈNH ĐỂ TÍNH LẠI');
const assumptions=[
 ['Tham số','Giá trị','Đơn vị','Cơ sở / giới hạn'],
 ['Normal cân bằng',null,'Gold / win','Nhánh tài liệu, chưa áp game'],
 ['Hard cân bằng',null,'Gold / win','Giữ mức60'],['Super cân bằng',null,'Gold / win','Giữ mức100'],['Start cân bằng',null,'Gold','600 thay cho400 trong nhánh tài liệu'],
 ['WinRate quy đổi tim',null,'Win / attempt','Giả định90%, không dùng để dự báo progression'],
 ['Input time',null,'s / hành động','Ước lượng, chưa có telemetry'],['Overhead',null,'s / attempt','Ước lượng'],['Video rewarded',null,'s / AD','Chỉ dùng quy đổi thời gian, chưa có SDK đo'],
 ['Session',null,'phút','Mượn mô hình mẫu'],['Phiên/ngày',null,'phiên','Mượn mô hình mẫu'],
 ['Collection claim',1,'ngay khi đủ trang','Một lần mỗi trang,12trang; không lặp sau100'],
 ['Spending trong F:AJ',0,'Gold','Chưa trừ booster/revive/tim; xem bảng ledger bên dưới'],
 ['Giá và pack booster','Giữ nguyên','x1 / x3','Magnet chỉ x3, các loại khác x1+x3'],
 ['Nhu cầu / retry','Chưa đo','Người thật','Không suy conversion hoặc churn từ giả định'],
 ['Dữ liệu level','30/11/2026','100 level','Tier, xe, parks đọc logic hiện tại; level26 không lấy pack'],
 ['Nguồn mô phỏng','Pure v2 lịch sử','Bot','Fingerprint generator đã khác; không xem là telemetry live'],
 ['Giá trị IAP','Quy đổi tham chiếu','Gold','Tính ∞ tim phụ thuộc WinRate; không phải giá trị cảm nhận'],
 ];
table(sim,'A111:D128',assumptions);head(sim,'A111:D111');
for(const [r,f]of [[112,'$O$3'],[113,'$P$3'],[114,'$R$3'],[115,'$S$3'],[116,q+'$F$55'],[117,'$AL$3'],[118,'$AM$3'],[119,'$AN$3'],[120,q+'$B$45'],[121,q+'$B$46']])formula(sim,'B'+r,'='+f);
sim.getRange('B116').setNumberFormat('0.0%');
for(let r=111;r<=128;r++){sim.getRange(`D${r}:H${r}`).merge();sim.getRange(`A${r}:H${r}`).format.rowHeight=32;sim.getRange(`A${r}:H${r}`).format.wrapText=true;}
band(sim,'A131:H131','GIÁ X3 — SO SÁNH SỐ HỌC, KHÔNG ĐỔI BẢNG GIÁ');
for(const [c,label]of [['A','Booster'],['B','x1 tham chiếu'],['C','x3 hiện tại'],['D','Discount hiện tại'],['F','x3 không giảm'],['G','x3 giảm 5%'],['I','x3 giảm 10%'],['J','Giá 5% trừ hiện tại']]){set(sim,c+'132',label);head(sim,c+'132');}
for(let i=0;i<4;i++){const r=133+i,m=16+i;set(sim,'A'+r,['Hand','Shuffle','Pick','Magnet*'][i]);formula(sim,'B'+r,`=${q}B${m}`);formula(sim,'C'+r,`=${q}D${m}`);formula(sim,'D'+r,`=1-C${r}/(3*B${r})`);formula(sim,'F'+r,`=3*B${r}`);formula(sim,'G'+r,`=F${r}*(1-5%)`);formula(sim,'I'+r,`=F${r}*(1-10%)`);formula(sim,'J'+r,`=G${r}-C${r}`);}
sim.getRange('D133:D136').setNumberFormat('0.00%');sim.getRange('B133:C136').setNumberFormat('#,##0');sim.getRange('F133:J136').setNumberFormat('#,##0');
band(sim,'A138:K138','NHU CẦU — SNAPSHOT MÔ HÌNH CŨ/MỚI, KHÔNG TỰ CẬP NHẬT KHI SỬA INPUT');
const ledger=JSON.parse(await fs.readFile(base+'/private/economy/demand-ledger/summary.json','utf8'));
const select=ledger.cases.filter(c=>Object.entries({mode:'epsilon075',pacing:'uniform',retry:.9,pack:'current',ads:0,horizon:100}).every(([k,v])=>c.spec[k]===v));
const snapshot=[['Thưởng','Nhu cầu','Booster muốn','Booster dùng','Revive muốn','Revive đáp ứng','Ví cuối','Từng thiếu Gold','Lose / attempt','Retry ngay / lose','Mốc thiếu đầu*'],...select.map(c=>{const m=c.metrics;return[c.spec.economy==='old'?'40/60/100 +400':'20/60/100 +600',{rare:'Hiếm',situational:'Vừa',frequent:'Thường xuyên'}[c.spec.demand],m.booster_requests,m.booster_used,m.revive_requests,m.revive_used,m.wallet,m.any_denial,m.observed_replay_lose_rate,m.retry_rate,m.first_denial_p50_if_any??'—'];})];
const snapshotCols=['A','B','C','D','F','G','I','J','L','M','O'];
snapshotCols.forEach((col,i)=>{for(let j=0;j<snapshot.length;j++)set(sim,col+(139+j),snapshot[j][i]);head(sim,col+'139');sim.getRange(col+'140:'+col+'145').format={font:{name:'Arial',size:11},rowHeight:32,wrapText:true,verticalAlignment:'center'};});
for(const col of ['C','D','F','G','I'])sim.getRange(col+'140:'+col+'145').setNumberFormat('#,##0.0');
for(const col of ['J','L','M'])sim.getRange(col+'140:'+col+'145').setNumberFormat('0.0%');
sim.getRange('A139:O139').format.rowHeight=54;
band(sim,'A147:O147','SNAPSHOT: bot epsilon075, 60 seed/case, 100 clear, không ads, pack hiện hành. *Median mốc trong nhóm từng thiếu.');
band(sim,'A149:K150','Nhu cầu hiếm/vừa/thường: yêu cầu booster2%/10%/30% mỗi attempt đủ điều kiện; revive10%/40%/80% mỗi loss. Các tỷ lệ là đầu vào giả định.');
band(sim,'A152:K153','Ledger giữ outcome không hỗ trợ cố định: dùng booster/revive chỉ trừ tài nguyên, không đổi win/loss. Retry chưa mô phỏng churn. Không dùng snapshot để dự báo conversion hoặc cảm giác khó chịu.');
band(sim,'A155:K156','Nguồn: CONFIG và logic level hiện tại; file mẫu CrystalFill_Economy_Monetization.xlsx; pure-difficulty v2; demand-ledger 576case. Giá x3 giữ nguyên theo quyết định30/11/2026.');
// Useful widths for added sections; preserve the supplied main-sheet layout.
for(const c of ['AE','AF','AG','AH','AI','AJ','AL','AM','AN'])sim.getRange(`${c}1:${c}106`).format.columnWidth=19;
sim.getRange('U30:AC61').format.font.name='Arial';sim.freezePanes.freezeRows(5);sim.freezePanes.freezeColumns(1);
addDecisionSummary();
wb.recalculate();
console.log((await wb.inspect({kind:'table',range:'Hệ thống monet CrystalFill!A30:H39',include:'values,formulas',tableMaxRows:10,tableMaxCols:8,maxChars:3500})).ndjson);
const baseline=sim.getRange('AI106:AJ106').values;console.log('balance inclCollection',baseline);
const expected=[600+data.levels.reduce((sum,l)=>sum+(l.tier==='hard'?60:l.tier==='super'?100:20),0)+1200,600+data.levels.reduce((sum,l)=>sum+(l.tier==='hard'?60:l.tier==='super'?100:20)*(l.n>=4?2:1),0)+1200];
if(baseline[0].some((x,i)=>x!==expected[i]))throw Error('Balance totals mismatch '+JSON.stringify({baseline,expected}));
// Exercise one live driver and the video-duration zero boundary, restoring both.
set(sim,'O3',21);wb.recalculate();if(sim.getRange('AI106').values[0][0]!==expected[0]+79)throw Error('Reward driver did not propagate');set(sim,'O3',20);
set(sim,'AN3',0);wb.recalculate();const adZero=main.getRange('B36').values[0][0];if(!(adZero>0))throw Error('Zero video boundary');set(sim,'AN3',30);wb.recalculate();
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:40},maxChars:2000,summary:'Final error scan'})).ndjson);
for(const [sheetName,range,name]of [['Hệ thống monet CrystalFill','A1:R8','cover'],['Hệ thống monet CrystalFill','A15:H21','boosters'],['Hệ thống monet CrystalFill','A28:H42','rewards'],['Hệ thống monet CrystalFill','A53:H61','hearts'],['Hệ thống monet CrystalFill','A65:H78','iap'],['Giả định economy','U30:Y41','milestones'],['Giả định economy','A110:H128','assumptions'],['Giả định economy','A131:P145','discount-demand'],['Giả định economy','U44:AC61','chart']]){const blob=await wb.render({sheetName,range,scale:1,format:'png'});await fs.writeFile(out+'/'+name+'.png',new Uint8Array(await blob.arrayBuffer()));}
await(await SpreadsheetFile.exportXlsx(wb)).save(out+'/CrystalFill_Economy_Balanced.xlsx');
console.log('Exported. Formula drivers and independent totals PASS.',expected);
