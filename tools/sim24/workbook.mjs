// Regenerate with the bundled Node runtime and OAI_DEPS24 set to the directory containing node_modules.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const root=process.cwd(), dep=process.env.OAI_DEPS24
const api=createRequire(import.meta.url).resolve('@oai/artifact-tool',{paths:dep?[dep]:[root]})
const {Workbook,SpreadsheetFile}=await import(pathToFileURL(api))
const out=path.resolve(root,'outputs',process.env.OAI_PROJECT24||'01a2b2a3-9a89-7db1-8746-1b41fc095e0c')
const tmp=path.resolve(root,'tmp/sim24/sheet')
await Promise.all([out,tmp].map(p=>fs.mkdir(p,{recursive:true})))
const read=async k=>{
 const text=(await fs.readFile(path.resolve(root,'docs/SIM24/'+k+'.csv'),'utf8')).replace(/^\uFEFF/,'')
 let data=[],line=[],cell='',quoted=false
 for(let i=0;i<text.length;i++){
  const s=text[i]
  if(quoted&&s==='"'&&text[i+1]==='"'){cell+='"';i++}
  else if(s==='"')quoted=!quoted
  else if(!quoted&&s===','){line.push(cell);cell=''}
  else if(!quoted&&s==='\n'){line.push(cell);cell='';data.push(line);line=[]}
  else if(s!=='\r')cell+=s
 }
 if(line.length||cell)data.push([...line,cell])
 assert.ok(!quoted&&data.every(r=>r.length===data[0].length),k)
 return data.slice(1)
}
const [a,source,quotes,parts,weight,group,stats,risks,detail,cassette,alternates,stage,proof]=await Promise.all(
 ['budget','channels','quote-split','part-index','weights','weigh-in','mass-study','risks','W35-cost','W35-C/components','alternates','stage','catalog-proof'].map(read))
assert.equal(a.length,50);assert.equal(quotes.length,50);assert.equal(parts.length,150)
const book=Workbook.create()
const color={navy:'#162F4C',band:'#24516E',teal:'#007367',pale:'#E2F1EF',zebra:'#F3F6F9',ink:'#163249',muted:'#4C6678',blue:'#174C9F',input:'#FFF1BF',amber:'#975216',warn:'#FBE9D9',white:'#FFFFFF',rule:'#C9D6DD'}
const fmt='#,##0.00;[Red](#,##0.00);0.00',gfmt='#,##0.000;[Red](#,##0.000);0.000'
const alpha=i=>String.fromCharCode(65+i)
const range=(s,ref)=>s.getRange(ref)
const vals=(s,ref,m)=>{range(s,ref).values=m}
const form=(s,ref,m)=>{range(s,ref).formulas=m}
const row=(s,n,data)=>vals(s,'A'+n+':'+alpha(data.length-1)+n,[data])
const msg=(s,addr,t)=>vals(s,addr,[[t]])
const formula=(s,addr,t)=>form(s,addr,[[t]])
const style=(s,addr,p)=>{range(s,addr).format=p}
const font=(col=color.ink,bold=false,size=10)=>({name:'Microsoft YaHei',size,color:col,bold})
const num=(s,addr,v=fmt)=>range(s,addr).setNumberFormat(v)
const mark=(s,addr)=>{style(s,addr,{fill:color.input,font:font(color.blue,true),horizontalAlignment:'right'});num(s,addr)}
const rh=(s,r,h)=>{range(s,'A'+r).format.rowHeightPx=h}
const cf=(s,ref,operator,formula)=>range(s,ref).conditionalFormats.add('cellIs',{operator,formula,format:{fill:color.warn,font:{bold:true,color:color.amber}}})
const band=(s,n,z,txt)=>{
 const addr='A'+n+':'+z+n
 style(s,addr,{fill:color.band,font:font(color.white,true,11),rowHeightPx:31,verticalAlignment:'center'})
 if(txt)msg(s,'A'+n,txt)
}
const header=(s,n,items)=>{
 const addr='A'+n+':'+alpha(items.length-1)+n
 row(s,n,items)
 style(s,addr,{fill:color.navy,font:font(color.white,true),rowHeightPx:32,verticalAlignment:'center',wrapText:true,borders:{insideVertical:{color:'#D3DAE2',style:'thin'}}})
}
const total=(s,n,last)=>style(s,'A'+n+':'+last+n,{fill:color.pale,font:font(color.teal,true,11),rowHeightPx:33,verticalAlignment:'center'})
const section=(name,widths,n,title,sub,freeze=4,frozen=1)=>{
 const s=book.worksheets.add(name)
 s.showGridLines=false
 const z=alpha(widths.length-1)
 const r=range(s,'A1:'+z+n)
 r.format={font:font(),rowHeightPx:27,verticalAlignment:'center',fill:color.white}
 widths.forEach((w,i)=>{s.getRange(alpha(i)+'1:'+alpha(i)+n).format.columnWidthPx=w})
 for(let i=6;i<=n;i+=2)s.getRange('A'+i+':'+z+i).format.fill=color.zebra
 msg(s,'A1',title)
 style(s,'A1:'+z+'1',{fill:color.navy,font:font(color.white,true,14),rowHeightPx:44,verticalAlignment:'center'})
 msg(s,'A2',sub)
 style(s,'A2:'+z+'2',{fill:color.pale,font:font(color.teal,true),rowHeightPx:31,verticalAlignment:'center'})
 rh(s,3,10)
 s.freezePanes.freezeRows(freeze)
 if(frozen)s.freezePanes.freezeColumns(frozen)
 return s
}
const [dBill,dMarket,dWeight,dMass,dCost]=await Promise.all(['budget','market','r6-weigh','r6-mass','cost'].map(x=>read('BR/damper/'+x)))
const dv=section('24D评审',[214,115,117,112,118,111,125,278],36,'小砾    /    24D-R6','整机改型    ·    限速对照')
const db=section('24D核价',[82,164,145,287,72,97,98,97,125,121,114,166,342,405],69,'24D','61 项',4,2)
const dc=section('24D渠道',[84,155,250,71,116,170,106,99,85,103,109,418,422],36,'24D','来源',4,2)
const summary=section('整机评审',[240,150,144,150,135,138,143,158],27,'对照    /    D24.10','原工程预算    ·    D24.10',4,1)
const budget=section('分项预算',[136,286,66,130,103,110,110,122,116,98,165,110,110,114,125,315,275],55,'分项预算','人民币    /    50 项',4,2)
const mass=section('称重核对',[211,136,138,140,140,136,150,304],21,'整机称重核对','单位为克    /    含电池')
const mech=section('止跌模块',[181,208,224,70,183,121,126,122,302],40,'止跌模块','E10    /    W35-C')
const bom=section('图号索引',[158,220,84,125,115,115,185,125,173,358],156,'图号与质量','基础图号及附加预留',4,2)
const src=section('境内渠道',[137,265,107,196,120,114,431,442],4+source.length,'境内渠道','候选及对照',4,2)
const risk=section('验证缺口',[132,204,130,145,493,203],4+risks.length,'制造前验证','仅限软件评审')
const audit=section('交叉核对',[262,154,148,131,119,479],18,'一致性检查','余额和覆盖检查')
const cash=section('起订测算',[215,146,136,140,155,161,157,227],31,'起订与资金占用','得捷中国人民币订单',4,1)
const qualify=section('逐项核对',[95,275,72,135,165,115,410,250,410,99],54,'供货核对','单台 50 项',4,2)
const imports=await read('imports')
const inland=section('进口件核对',[102,198,115,166,158,154,108,155,119,102,381,472,105],imports.length+4,'进口品牌','国内供货路径与对应预算项',4,2)
const matching=await read('fit-plan')
const meter=section('量测选配',[94,235,65,107,105,105,109,109,106,110,110,139,102,102,105,105,364],46,'量测选配','38 个特性    /    假设误差与读数',4,2)
const [newParts,goalSources,targets]=await Promise.all(['stable/parts','target-sources','targets'].map(read))
const board=section('T6用料',[154,116,197,124,76,109,116,107,326,339,300],23,'T6 用料核价','试验增量    /    人民币',4,2)
const goals=section('雷达换型试算',[210,135,135,137,117,126,129,129,126,125,139,136],25,'雷达换型试算','仅用于比较情景    /    人民币',4,1)
const tripleParts=await read('triple/parts')
const board7=section('T7用料',[169,116,197,124,76,109,116,107,326,347,300],23,'T7 用料核价','试验增量    /    人民币',4,2)
const choice=section('板卡比较',[200,130,125,140,144,136,133,133,155],23,'板卡比较','单独试算    /    成本和克重',4,1)
const wrap=(s,addr)=>{range(s,addr).format.wrapText=true}
const C=id=>{const i=source.findIndex(r=>r[0]===id);assert.ok(i>=0,id);return i+5}
const sumBy=(s,l,x,y)=>"SUM('"+s+"'!"+l+x+":"+l+y+")"
header(src,4,['证据编号','候选型号或规格','品牌类别','国内渠道或资料','依据性质','参考单价 / 元','适配条件与未核事项','来源网址'])
msg(src,'B2','目录仅证明相应页面或系列存在')
msg(src,'G2','进口品牌须核中国境内供货、税费、最小起订量和交期')
vals(src,'A5:H'+(4+source.length),source.map(r=>r.map((v,j)=>j===5?(v?+v:null):v||null)))
const sn=source.length+4
num(src,'F5:F'+sn);wrap(src,'A5:H'+sn)
style(src,'H5:H'+sn,{font:font('#295D8C',false,9),wrapText:true})
source.forEach((r,i)=>rh(src,5+i,Math.max(59,Math.ceil(r[7].length/56)*18+11,Math.ceil(r[6].length/26)*18+12,Math.ceil(r[1].length/16)*19+12)))
header(risk,4,['编号','复核对象','当前结论','制造或采购','未闭环事项与试验要求','记录索引'])
msg(risk,'B2','全部风险保留至实证关闭')
vals(risk,'A5:F'+(risks.length+4),risks)
wrap(risk,'A5:F'+(risks.length+4));risk.getRange('A5:F'+(risks.length+4)).format.rowHeightPx=71
style(risk,'D5:D'+(risks.length+4),{fill:color.warn,font:font(color.amber,true)})
header(mech,4,['主预算项','分组或图号','内容','用量','证据编号','低位 / 元','中位 / 元','高位 / 元','计价说明'])
msg(mech,'B2','两侧合计，已含在第 31 和 36 项')
msg(mech,'E2','E10-B 按公开价，其余待询')
vals(mech,'A5:I16',detail.map(r=>r.map((x,j)=>[3,5,6,7].includes(j)?+x:x)))
wrap(mech,'A5:I16');range(mech,'A5:I16').format.rowHeightPx=49
num(mech,'F5:H19')
formula(mech,'F6',`=D6*'境内渠道'!F${C('DRV110Q')}`);formula(mech,'G6','=F6')
rh(mech,6,65)
for(const [j,left,right,name] of [[17,5,9,'31  双侧驱动'],[18,10,16,'36  止跌器总成'],[19,5,16,'已计入整机']]){
 msg(mech,'A'+j,name)
 form(mech,'F'+j+':H'+j,[['F','G','H'].map(c=>'=SUM('+c+left+':'+c+right+')')]);total(mech,j,'I')
}
band(mech,21,'I','W35-C 单套质量')
msg(mech,'B21','外壳和线圈按子件展开')
msg(mech,'E21','W38-C 单独列示')
header(mech,22,['局部代号','名称','材料','套内件数','运动','名义重 / g','包络 / mm³','两套 / g','说明'])
vals(mech,'A23:I37',cassette.map(r=>[r[0],r[1],r[2],1,r[3],+r[4],+r[5],null,r[6]]))
wrap(mech,'A23:I37');range(mech,'A23:I37').format.rowHeightPx=51
form(mech,'H23:H37',cassette.map((r,i)=>['=F'+(23+i)+'*D'+(23+i)+'*2']))
msg(mech,'A38','替换件合计');formula(mech,'F38','=SUM(F23:F37)');formula(mech,'H38','=SUM(H23:H37)')
total(mech,38,'I');num(mech,'F23:H38','0.000000')
msg(mech,'A40','C13 只计重量')
msg(mech,'B40','14 个三维实体加引线等预留')
const all=[...parts,...['X01','X02'].map(k=>{
 const items=weight.filter(r=>r[0].split('-')[0]===k)
 return [k,items[0][1],String(items.length),'附加项',String(items.reduce((s,i)=>s+Number(i[2])*1000,0)),'预算','已分摊','—','预留','整机已计入，勿重复累加']
})]
const getMassGroup=k=>group.find(r=>r[4].split(' ').includes(k))[0]
header(bom,4,['图号','零件','数量','类型','合计 / g','质量依据','称重分组','预算项','证据编号','成本条件或待核事项'])
msg(bom,'B2','原 W35 与 W38 仅作预算预留')
msg(bom,'G2','替换差额见称重核对')
vals(bom,'A5:J156',all.map(([k,name,q,kind,basis,how,item,src,_,note])=>[
 k,name,+q,kind,weight.filter(r=>r[0].split('-')[0]===k).reduce((s,r)=>s+Number(r[2])*1000,0),how,getMassGroup(k),item,src,note
]))
num(bom,'E5:E156',gfmt);wrap(bom,'A5:J156')
all.forEach((r,j)=>rh(bom,5+j,Math.max(43,Math.ceil(r[9].length/23)*17+14,Math.ceil((r[7]||'').length/17)*18+12)))
const rowOf=k=>5+all.findIndex(z=>z[0]===k)
header(mass,4,['称重组别','模型预留 / g','建议上限 / g','实称输入 / g','采用值 / g','剩余 / g','记录状态','称重要求'])
msg(mass,'B2','黄色填入整组实称')
msg(mass,'H2','任何空白组按模型预留，禁止由此放行实物')
const massNotes=['含电池保护及固定，按成套称重','包含活动线尾、锚头、连接与紧固预留','含覆层与带芯，两侧合计','含雷达、表情与摄像组件','含驱动、板卡及电气附件','含肩部制动与各组电机','含两侧 W35-C 与 W38-C，替换前按原质量预算']
group.forEach((r,i)=>{
 const n=i+5
 msg(mass,'A'+n,r[0]);msg(mass,'C'+n,+r[2]);msg(mass,'H'+n,massNotes[i])
 formula(mass,'B'+n,`=SUMIF('图号索引'!$G$5:$G$156,A${n},'图号索引'!$E$5:$E$156)`)
 form(mass,'E'+n+':G'+n,[[`=IF(AND(ISNUMBER(D${n}),D${n}>0),D${n},B${n})`,`=C${n}-E${n}`,`=IF(D${n}="","未称",IF(AND(ISNUMBER(D${n}),D${n}>0),IF(F${n}<0,"超限","已填"),"输入无效"))`]])
})
msg(mass,'A12','空机合计')
for(const col of ['B','C','E','F'])formula(mass,col+12,'=SUM('+col+'5:'+col+'11)')
formula(mass,'G12','=COUNTIF(G5:G11,"已填")')
msg(mass,'H12','记录状态合计仅统计已填且组内未超限项')
total(mass,12,'H');wrap(mass,'H5:H12');range(mass,'A5:A12').format.rowHeightPx=48
mark(mass,'D5:D11');num(mass,'B5:F12',gfmt);cf(mass,'F5:F12','lessThan',0)
band(mass,14,'H','名义与敏感性');msg(mass,'B14','统一以克计量')
for(const [r,label,v,note]of [
 [15,'两套原件已留质量',`='图号索引'!E${rowOf('W35')}+'图号索引'!E${rowOf('W38')}`,'包括两只锁舌，避免与替换模块重计'],
 [16,'C 版两套展开质量',"='止跌模块'!H38",'铜线按标称直径。部分粘接件只留预估重量'],
 [17,'C 版理论空机','=B12-B15+B16','仍用原预留执行分组限重，子件展开用于交叉核对'],
 [18,'装载输入 / g',150,'软件许可上限 150 g，超出即不允许动作'],
 [19,'含载荷估计','=E12+B18','模型目标按空机考核，分开列出载物重量'],
 [20,'空机 P95',Number(stats[0][7])*1000,'10 万次相关带宽抽样，不能代表实际良率'],
 [21,'超 12.5 kg 样本比例',Number(stats[0][8])/Number(stats[0][1]),'该比例来自固定抽样，实称输入不会重跑仿真']
]){
 msg(mass,'A'+r,label);if(typeof v==='string')formula(mass,'B'+r,v);else msg(mass,'B'+r,v)
 msg(mass,'H'+r,note);rh(mass,r,48)
}
mark(mass,'B18');num(mass,'B15:B20',gfmt);num(mass,'B21','0.00%');wrap(mass,'H15:H21')
header(budget,4,['项号','内容','数量','采购阶段','低位 / 元','中位 / 元','高位 / 元','实报合计 / 元','采用 / 元','原始口径','证据编号','标价部分','样品参考','估算余额','核对状态','分项依据与缺口','图号或用途'])
msg(budget,'B2','实报输入为整行合价，含税及运费口径需统一')
msg(budget,'H2','黄色可编辑')
msg(budget,'L2','中位构成')
msg(budget,'P2','预算不构成订单，空白实报价沿用中位估计')
a.forEach((r,j)=>{
 const i=j+5,q=quotes[j];assert.equal(r[0],q[0])
 const sub=r[0]==='31'?17:r[0]==='36'?18:0
 row(budget,i,[r[0],r[3],+r[4],r[1],sub?null:+r[7],null,sub?null:+r[9],null,null,r[6],r[5],0,0,sub?null:+q[6],null,r[11],r[2]])
 const quoted=q[1]
 if(sub){
  for(const [col,ref]of [['E','F'],['N','G'],['G','H']])formula(budget,col+i,`='止跌模块'!${ref}${sub}${col==='N'?'-L'+i+'-M'+i:''}`)
 }
 if(+q[4]>0||+q[5]>0){
  const qty=+q[2]===+r[4]?'C'+i:q[2]
  formula(budget,(+q[4]>0?'L':'M')+i,`=${qty}*'境内渠道'!F${C(quoted)}`)
 }
 formula(budget,'F'+i,`=SUM(L${i}:N${i})`)
 formula(budget,'I'+i,`=IF(AND(ISNUMBER(H${i}),H${i}>=0),H${i},F${i})`)
 formula(budget,'O'+i,`=IF(H${i}="","待询价",IF(AND(ISNUMBER(H${i}),H${i}>=0),IF(H${i}>G${i},"高于预算","已填"),"输入无效"))`)
 rh(budget,i,Math.max(49,Math.ceil(r[11].length/20)*17+15,Math.ceil(r[5].length/17)*18+15,Math.ceil(r[2].length/26)*17+18))
})
wrap(budget,'B5:D54');wrap(budget,'K5:K54');wrap(budget,'P5:Q54')
mark(budget,'H5:H54');num(budget,'E5:I55');num(budget,'L5:N55')
style(budget,'I5:I54',{font:font(color.teal,true),fill:color.pale})
msg(budget,'A55','整机')
for(const c of ['E','F','G','I','L','M','N'])formula(budget,c+'55',`=SUM(${c}5:${c}54)`)
total(budget,55,'Q');cf(budget,'H5:H54','lessThan',0)
budget.getRange('H5:H54').conditionalFormats.add('expression',{formula:'AND(ISNUMBER(H5),H5>G5)',format:{fill:color.warn,font:{bold:true,color:color.amber}}})
msg(summary,'B1','整机预算与称重');msg(summary,'H1','仅软件评审')
msg(summary,'B2','黄色格可填');msg(summary,'D2','国内采购优先');msg(summary,'F2','进口须有境内渠道')
header(summary,4,['采购预算 / 元','低位估算','中位估算','高位估算','当前采用','中位参考','采用增减','报价行数'])
msg(summary,'A5','单台整机 · 含电池及双侧止跌器')
form(summary,'B5:E5',[['=B15','=C15','=D15','=E15']])
formula(summary,'F5','=C5')
formula(summary,'G5','=E5-F5')
formula(summary,'H5',"=COUNT('分项预算'!H5:H54)")
total(summary,5,'H');num(summary,'B5:G5');rh(summary,5,35)
msg(summary,'A6','估算范围不含人工、认证和额外工装')
msg(summary,'E6','整行报价优先')
msg(summary,'G6','未下单')
rh(summary,7,9)
band(summary,8,'H','01    分阶段成本');msg(summary,'B8','整行计价 / 元')
header(summary,9,['阶段','低位估算','中位估算','高位估算','本阶段采用','累计采用','已查标价','估算部分'])
for(let i=0;i<5;i++){
 const n=10+i;msg(summary,'A'+n,stage[i][0])
 for(const [col,ref] of [['B','E'],['C','F'],['D','G'],['E','I'],['G','L'],['H','N']])
  formula(summary,col+n,`=SUMIF('分项预算'!$D$5:$D$54,$A${n},'分项预算'!${ref}$5:${ref}$54)`)
 formula(summary,'F'+n,`=SUM($E$10:E${n})`)
}
msg(summary,'A15','五阶段合计')
for(const col of ['B','C','D','E','G','H'])formula(summary,col+15,`=SUM(${col}10:${col}14)`)
formula(summary,'F15','=F14');total(summary,15,'H');num(summary,'B10:H15')
band(summary,17,'H','02    中位估算构成');msg(summary,'B17','不随整行报价变化')
header(summary,18,['证据口径','商品标价','样品价','待询估算','合计','标价覆盖率','组合明细','定制状态'])
msg(summary,'A19','含组合项中有标价的子件')
form(summary,'B19:F19',[['=G15',"='分项预算'!M55",'=H15','=SUM(B19:D19)','=B19/E19']])
msg(summary,'G19','见分项预算');msg(summary,'H19','未获报价');num(summary,'B19:E19');num(summary,'F19','0.0%')
band(summary,21,'H','03    含电池空机质量');msg(summary,'B21','单位为千克')
header(summary,22,['核对口径','模型空机','采用空机','目标上限','剩余空间','带载估计','假设 P95','实称合格组数'])
msg(summary,'A23','分组未填时沿用原分组预算')
form(summary,'B23:H23',[["='称重核对'!B12/1000","='称重核对'!E12/1000",'=12500/1000','=D23-C23',"='称重核对'!B19/1000","='称重核对'!B20/1000","='称重核对'!G12"]])
total(summary,23,'H');num(summary,'B23:G23','0.0000');cf(summary,'E23','lessThan',0)
msg(summary,'A25','使用时先填分项预算 H 列')
msg(summary,'C25','再填称重核对 D 列')
msg(summary,'E25','未核项见验证缺口')
msg(summary,'G25','金额按人民币计')
msg(summary,'A26','取舍条件')
msg(summary,'B26','末端近障与夹持传感器试配后，仍要满足制动、力控和电气保护要求。')
msg(summary,'A27','版本口径')
msg(summary,'B27','两套退爪器已计入。参看「起订测算」和「逐项核对」，标价不等于现货。')
const qual=await read('qualification')
header(qualify,4,['编号','内容','数量','采用金额 / 元','核对状态','优先核实','首要缺口','其他依据','国内入口','采购状态'])
msg(qualify,'B2','进口品牌可用国内渠道')
msg(qualify,'G2','编号可在「境内渠道」中交叉查阅，金额随整行报价更新')
vals(qualify,'A5:J54',qual.map(r=>r.map((v,j)=>j===2?+v:j===3?null:v||null)))
qual.forEach((r,j)=>{
 assert.equal(a[j][0],r[0])
 formula(qualify,'D'+(j+5),"='分项预算'!I"+(5+j))
 rh(qualify,5+j,Math.max(58,Math.ceil(r[8].length/47)*22+10,Math.ceil(r[6].length/25)*18+18,Math.ceil(r[7].length/28)*22+12))
})
num(qualify,'D5:D54');wrap(qualify,'A5:J54')
style(qualify,'I5:I54',{font:font('#295D8C',false,9),wrapText:true})
style(qualify,'E5:E54',{font:font(color.amber,true),fill:color.warn,wrapText:true})
msg(cash,'B2','黄色格可填')
msg(cash,'D2','人民币 / 元')
msg(cash,'F2','仅作预算')
msg(cash,'H2','按相同渠道的含税报价填写')
header(cash,4,['已计入的三项用料','数量','参考合计','本次采用','商城编号','境内备查','对应主表','审核说明'])
for(let j=0;j<3;j++){
 const i=5+j,m=j+11
 row(cash,i,[['LM393P','TC4420CPA','SB10100 轴向'][j],null,null,null,['CTLQ','DRVQ','FLY'][j],['CTL','DRV','SMCN'][j],'第 0'+(7+j)+' 项',['双路比较器','非反相栅极驱动','DO-201AD，非贴片'][j]])
 for(const [dst,col]of [['B','C'],['C','F'],['D','I']])formula(cash,dst+i,"='分项预算'!"+col+m)
}
msg(cash,'A8','三项合计');form(cash,'C8:D8',[['=SUM(C5:C7)','=SUM(D5:D7)']]);total(cash,8,'H');num(cash,'C5:D8')
range(cash,'E5:G7').format.horizontalAlignment='center'
msg(cash,'A10','人民币最低订购额');msg(cash,'B10',300);mark(cash,'B10')
msg(cash,'C10','规则编号 DGM');msg(cash,'E10','替换渠道后调整门槛')
msg(cash,'A11','已确定合并的同渠道金额');msg(cash,'B11',0);mark(cash,'B11')
msg(cash,'C11','仅冲抵门槛');msg(cash,'E11','须为项目内已计入的其他用料，避免重复计算')
range(cash,'C10:C11').format.horizontalAlignment='center'
header(cash,13,['台数情景','用料合计','三项合并','起订差额','需覆盖的金额','按台分摊','每台新增占用','口径'])
const cashRows=(await read('cash')).slice(0,-1)
cashRows.forEach((r,j)=>{
 const i=14+j
 msg(cash,'A'+i,+r[1])
 form(cash,'B'+i+':G'+i,[[`=A${i}*'整机评审'!E5`,`=A${i}*$D$8`,`=MAX(0,$B$10-C${i}-$B$11)`,`=B${i}+D${i}`,`=E${i}/A${i}`,`=D${i}/A${i}`]])
 formula(cash,'H'+i,`=IF(D${i}>0,"核起订额或另找渠道","用料已覆盖门槛")`)
})
total(cash,14,'H');num(cash,'B14:G19');cf(cash,'D14:D19','greaterThan',0)
range(cash,'H14:H19').format.horizontalAlignment='center'
range(cash,'A14:A19').format.horizontalAlignment='center'
band(cash,21,'H','单台评审提示')
msg(cash,'A22','资金口径');msg(cash,'B22','差额仅表示起订限制，实际应先核小单供货渠道，不为凑单购入无关器件。')
msg(cash,'A23','替换规则');msg(cash,'B23','若三项改用不同渠道，须先分别复核最低订购额。本表不能合并不同商家的门槛。')
msg(cash,'A24','金额校验');formula(cash,'B24','=IF(AND(ISNUMBER(B10),ISNUMBER(B11),B10>=0,B11>=0,B11<=(B14-C14)),"输入有效","复核输入")')
msg(cash,'A25','报价与发票');msg(cash,'B25','单价来自公开页面。批量询价、运税、包装、库存与交期须另查。')
band(cash,27,'H','贸泽中国    /    免运费条件')
msg(cash,'B27','独立估算，与得捷门槛分开')
header(cash,28,['已计价型号','主控','退爪控制器','标价合计','免运费条件','不足金额','另占资金','依据'])
msg(cash,'A29','N16R8 与 DRV110PWR')
formula(cash,'B29',"='分项预算'!L5");formula(cash,'C29',"='分项预算'!L35")
formula(cash,'D29','=SUM(B29:C29)');msg(cash,'E29',300)
formula(cash,'F29','=MAX(0,E29-D29)');msg(cash,'G29',0);msg(cash,'H29','MSHIP  ·  仅看公开价')
total(cash,29,'H');num(cash,'B29:G29')
msg(cash,'A30','小单运费另核');msg(cash,'B30','低于免运费额时仅另核运费。主表第 50 项已留运费预算，未把差额计入整机。')
header(inland,4,['项号','型号或系列','证据类别','国内渠道','商品编号','规格','主索引','同型号索引','标价索引','单价 / 元','核对要点','国内入口','库存交期'])
msg(inland,'G2','渠道按同一型号合并，价格来自「标价索引」所列渠道')
msg(inland,'K2','同型号的其余网址请在「境内渠道」检索编号')
const stop=imports.length+4
vals(inland,'A5:M'+stop,imports.map(r=>[...r.slice(0,9).map(x=>x||null),null,r[10],r[11],r[14]]))
imports.forEach((r,i)=>{
 if(r[8])formula(inland,'J'+(5+i),`='境内渠道'!F${C(r[8])}`)
 rh(inland,5+i,Math.max(49,18*Math.ceil(r[10].length/24)+14,19*Math.ceil(r[11].length/56)+14))
})
num(inland,'J5:J'+stop);num(inland,'A5:A'+stop,'00')
wrap(inland,'A5:M'+stop)
style(inland,'L5:L'+stop,{font:font('#295D8C',false,9),wrapText:true})
style(inland,'C5:C20',{font:font(color.teal,true),fill:color.pale})
style(inland,'C21:C24',{font:font(color.amber,true),fill:color.warn})
range(inland,'A5:A'+stop).format.horizontalAlignment='center'
msg(meter,'E2','黄色三列均需填写，不能只填一个读数')
msg(meter,'K2','仅作单项筛查，不作生产放行')
msg(meter,'Q2','另需七项关联核对及磨耗、热态与时序复核')
header(meter,4,['编号','特性','单位','建议小值','建议大值','最大误差 ±','读数最小','读数最大','误差 ±','折算下界','折算上界','单项复核','设计下限','设计上限','负漂移','正漂移','复核条件'])
matching.forEach((r,j)=>{
 const i=j+5
 row(meter,i,[r[0],r[1],r[2],+r[5],+r[6],+r[7],null,null,null,null,null,null,+r[3],+r[4],+r[8],+r[9],r[15]])
 const low=r[0]==='W7'?`MAX(0,G${i}-I${i}-O${i})`:`G${i}-I${i}-O${i}`
 formula(meter,'J'+i,`=IF(COUNT(G${i}:I${i})=3,${low},"")`)
 formula(meter,'K'+i,`=IF(COUNT(G${i}:I${i})=3,H${i}+I${i}+P${i},"")`)
 const strict={W1:`,K${i}>=0.076`,C1:`,K${i}>=0.024`,C2:`,K${i}>=0.040,J${i}<=-0.040`,S3:`,K${i}>=0.070`}[r[0]]||''
 const bad=`OR(G${i}<D${i},H${i}>E${i},I${i}>F${i},ROUND(J${i},9)<M${i},ROUND(K${i},9)>N${i}${strict})`
 formula(meter,'L'+i,`=IF(COUNTA(G${i}:I${i})=0,"未录入",IF(COUNT(G${i}:I${i})<>3,"补齐数字",IF(OR(I${i}<=0,G${i}>H${i}),"输入无效",IF(${bad},"超界复核","单项范围内"))))`)
 rh(meter,i,Math.max(49,Math.ceil(r[15].length/23)*17+14))
})
wrap(meter,'Q5:Q42');wrap(meter,'B5:B42')
num(meter,'D5:K42','0.000000');num(meter,'M5:P42','0.000000')
mark(meter,'G5:I42');num(meter,'G5:I42','0.000000')
range(meter,'L5:L42').format.horizontalAlignment='center'
meter.getRange('L5:L42').conditionalFormats.add('expression',{formula:'AND(L5<>"单项范围内",L5<>"未录入")',format:{fill:color.warn,font:{bold:true,color:color.amber}}})
msg(meter,'A43','单项统计');msg(meter,'B43','仅汇总有效的单项')
msg(meter,'D43','范围内');formula(meter,'E43','=COUNTIF(L5:L42,"单项范围内")')
msg(meter,'F43','未录入');formula(meter,'G43','=COUNTIF(L5:L42,"未录入")')
msg(meter,'H43','需复核');formula(meter,'I43','=38-E43-G43');total(meter,43,'Q')
msg(meter,'A44','适用范围');msg(meter,'B44','读数须分别覆盖左右组件、冷热、全行程、受载和批次工况。此页不核图纸间的关联关系、磨损分布及真实量具能力。')
msg(meter,'A45','边界保留');msg(meter,'B45','W7 仅核非负位移上界。C1、C2 和 S3 到达停用值时，即使仍在力学设计边界内也拒绝。')
msg(meter,'A46','使用方式');msg(meter,'B46','在工作簿副本录入读数及总误差。空白行始终保持未录入，全部单项通过也不能用于实物制造授权。')

function fillTrial(board,newParts,version){
header(board,4,['位号','厂商','订货号','立创编号','装机数','含税单价','用料小计','预算项号','境内入口','待核实','规格'])
msg(board,'C2','黄色格填每个器件的单价。采购起订、运费与焊接费用分开计。12 种用料均待核实。')
assert.equal(newParts.length,12)
newParts.forEach((r,j)=>{
 const i=j+5
 row(board,i,[r[1],r[3],r[4],r[5],+r[2],null,null,r[7],r[9],r[8],r[6]])
 formula(board,'G'+i,`=IF(AND(ISNUMBER(F${i}),F${i}>0),E${i}*F${i},"")`)
 rh(board,i,+r[2]===9?74:56)
})
wrap(board,'A5:K16')
mark(board,'F5:F16');num(board,'F5:G16','0.0000')
board.getRange('F5:F16').conditionalFormats.add('expression',{formula:'AND(COUNTA(F5)>0,OR(NOT(ISNUMBER(F5)),F5<=0))',format:{fill:color.warn,font:{bold:true,color:color.amber}}})
msg(board,'A17','变更件合计');msg(board,'B17','有效行数')
formula(board,'C17','=COUNT(G5:G16)');formula(board,'E17','=SUM(E5:E16)')
formula(board,'G17','=IF(C17=12,SUM(G5:G16),"缺单价")');total(board,17,'K');num(board,'G17')
band(board,18,'K','替换差额    /    原预算 06、10、12 三项还含保留用料。只有拆分后的旧件金额可抵扣。')
header(board,19,['旧件抵扣依据','旧件抵扣额','新增费用说明','费用合计','校验','录入状态',version+' 净增额','适用范围','计入方式'])
msg(board,'A20','按相同价位拆分');msg(board,'C20','板费差额、焊接与物流等')
msg(board,'E20','上限');formula(board,'F20',`=SUM('分项预算'!F10,'分项预算'!F14,'分项预算'!F16)`)
msg(board,'F19','抵扣上限');msg(board,'E19','检查')
formula(board,'G20','=IF(AND(C17=12,COUNT(B20,D20)=2,B20>=0,D20>=0,B20<=F20),G17+D20-B20,"待核")')
msg(board,'H20','仅中位');msg(board,'I20','仅在本页核价，独立于整机主表。')
range(board,'H5:H16').format.horizontalAlignment='center';range(board,'G20').format.horizontalAlignment='center'
mark(board,'B20');mark(board,'D20');num(board,'F20:G20');wrap(board,'A20:K20');rh(board,20,52)
msg(board,'A21','缺价处理');msg(board,'B21','单价为正数才有效。抵扣与费用都要填写，明确无此项时可填 0。抵扣超过三项中位总额时停止计算。')
msg(board,'A22','核价边界');msg(board,'B22','试验件还需核对订量、批次和实物引脚。若报价为整包分摊，请同时记录最低采购数量。')
msg(board,'A23','用途限制');msg(board,'B23','只比较使用金额，不改写主表与低位方案。相同位号不能按两份计价，未含整机新增配套。')
}
fillTrial(board,newParts,'T6')
fillTrial(board7,tripleParts,'T7')
header(goals,4,['独立情景','原低位','原中位','雷达含套件','其他净增','低位用料','中位用料','起订占用','低位资金','用料增减','含起订增减','中位资金'])
msg(goals,'C2','修改 D5 与 E5 可同时比较三种方案。增减均相对各方案原低位用料，含起订时加计起订测算 D14。')
const lidar=+a.find(r=>r[0]==='39')[8]
assert.equal(lidar,549)
const validScenario=`AND(ISNUMBER($D$5),$D$5>0,ISNUMBER($E$5),$E$5>=0,'起订测算'!B24="输入有效")`
alternates.forEach((r,j)=>{
 const i=5+j
 row(goals,i,[r[0],+r[1],+r[2]])
 if(j===0){msg(goals,'D5',lidar);msg(goals,'E5',0)}
 else form(goals,'D'+i+':E'+i,[['=IF(ISNUMBER(D$5),D$5,"")','=IF(ISNUMBER(E$5),E$5,"")']])
 const cells=[`B${i}-${lidar}+D${i}+E${i}`,`C${i}-${lidar}+D${i}+E${i}`,"'起订测算'!D14",`F${i}+H${i}`,`F${i}-B${i}`,`I${i}-B${i}`,`G${i}+H${i}`]
 form(goals,'F'+i+':L'+i,[cells.map(expr=>`=IF(${validScenario},${expr},"复核输入")`)])
 rh(goals,i,37)
})
total(goals,7,'L');mark(goals,'D5:E5');num(goals,'B5:L7')
band(goals,9,'L','换型费用拆分    /    先验证安全、功能与性能。同等条件下优先选择采购、适配及维护总成本较低的方案。')
header(goals,10,['独立情景','套件及净增','含起订占用','原套件','采用条件'])
alternates.forEach((r,j)=>{
 const i=j+11
 msg(goals,'A'+i,r[0])
 form(goals,'B'+i+':D'+i,[[`=IF(ISNUMBER(F${i-6}),D${i-6}+E${i-6},"")`,`=IF(ISNUMBER(B${i}),B${i}+H${i-6},"")`,`=${lidar}`]])
 msg(goals,'E'+i,r[5]);rh(goals,i,34)
})
num(goals,'B11:D13')
band(goals,15,'L','境内价格线索    /    仅原套件计入主表。请先核验接口、标定、质保、起订及含税交付条件。')
header(goals,16,['来源','参考金额','主表计入','内容','渠道说明'])
goalSources.forEach((r,j)=>{
 const i=j+17
 row(goals,i,[r[0],r[2]?+r[2]:null,r[3],r[1],r[5]+'    '+r[4]])
 range(goals,'E'+i+':L'+i).merge()
 wrap(goals,'D'+i+':L'+i);rh(goals,i,48)
})
num(goals,'B17:B21')
msg(goals,'A23','试算范围');msg(goals,'B23','以冻结情景为基准，暂不使用分项预算的改价。雷达填全套价，其他净增填已扣除旧件的非负金额。')
msg(goals,'A24','试验板独立复核');msg(goals,'B24','若计入 T6 或 T7，先按同一价位核实差额，再自行合并至 E5。两种价位的真实差额可能不同。')
msg(goals,'A25','起订情景');msg(goals,'B25','额外占用假设沿用原得捷料单，改用其他料号或渠道时须重算。雷达价格线索与兼容性仍待确认。')


msg(choice,'C2','两块试验板互斥。各自核价和称重后才能与原方案比较。缺项由表格提示。')
header(choice,4,['方案','受影响位号','背面贴片','新增焊点','变更件合计','中位净增','整机中位','较主案增减','核价结果'])
for(const [i,k]of [[5,'T6'],[6,'T7']]){
 const addr="'" +k+"用料'!"
 msg(choice,'A'+i,k+' 试验板')
 formula(choice,'B'+i,'='+addr+'E17')
 msg(choice,'C'+i,dataFor(k).slice(8).reduce((v,q)=>v+ +q[2],0))
 form(choice,'D'+i+':I'+i,[[`=C${i}*2`,'='+addr+'G17','='+addr+'G20',`=IF(ISNUMBER(F${i}),'整机评审'!C5+F${i},"")`,`=IF(ISNUMBER(G${i}),G${i}-'整机评审'!C5,"")`,`=IF(ISNUMBER(H${i}),"待核性能","请补齐核价")`]])
 rh(choice,i,39)
}
function dataFor(k){return k==='T6'?newParts:tripleParts}
num(choice,'E5:H6')
msg(choice,'A7','原三板口径');msg(choice,'B7','中位参考');formula(choice,'C7',"='整机评审'!C5")
msg(choice,'E7','T7 减 T6');formula(choice,'F7','=IF(COUNT(F5:F6)=2,F6-F5,"待核")')
num(choice,'C7');num(choice,'F7');total(choice,7,'I')
band(choice,9,'I','成套替换质量    /    克    ·    称量边界包括板件、接头、散热、固定和新增配套。换板前后要保持同一口径。')
header(choice,10,['方案','原总成 g','新总成 g','差额上界误差 g','保守净增 g','名义空机 g','带物合计 g','距 12.5 kg','重量判断'])
for(const [i,k] of [[11,'T6'],[12,'T7']]){
 msg(choice,'A'+i,k+' 替换')
 const valid=`AND(COUNT(B${i}:D${i})=3,MIN(B${i}:D${i})>0,B${i}<='称重核对'!B12,ISNUMBER('称重核对'!B18),'称重核对'!B18>=0,'称重核对'!B18<=150)`
 form(choice,'E'+i+':I'+i,[[`=IF(${valid},C${i}-B${i}+D${i},"")`,`=IF(ISNUMBER(E${i}),'称重核对'!B12+E${i},"")`,`=IF(ISNUMBER(F${i}),F${i}+'称重核对'!B18,"")`,`=IF(ISNUMBER(G${i}),12500-G${i},"")`,`=IF(ISNUMBER(H${i}),IF(H${i}<0,"超重","仅名义范围内"),IF(COUNTA(B${i}:D${i})=0,"待称","复核输入"))`]])
 rh(choice,i,39)
}
mark(choice,'B11:D12');num(choice,'B11:H12',gfmt);cf(choice,'H11:H12','lessThan',0)
msg(choice,'A13','原方案带物余量');formula(choice,'B13',`=IF(AND(ISNUMBER('称重核对'!B18),'称重核对'!B18>=0,'称重核对'!B18<=150),12500-'称重核对'!B12-'称重核对'!B18,"复核载荷")`)
num(choice,'B13',gfmt);total(choice,13,'I')
msg(choice,'C13','载荷跟随称重核对 B18，空机使用原方案保守名义值，未自动采用分组实称。')
band(choice,15,'I','在相同 11 A、4 ms 脉冲下，两只电容同时短路的结果。保护板处于试验阶段。')
header(choice,16,['位置','T6 位号','T7 位号','T6 峰值 V','T7 峰值 V','下降 V','处置'])
;(await read('triple/pairs')).filter(r=>r[1]==='同串双短路').forEach((q,j)=>{
 const i=17+j
 row(choice,i,[q[0],q[2],q[3],+q[4],+q[5],null,q[9]])
 formula(choice,'F'+i,`=D${i}-E${i}`)
 rh(choice,i,32)
})
num(choice,'D17:F20',gfmt)
for(const pos of ['B5:F6','B13','G17:G20'])range(choice,pos).format.horizontalAlignment='center'
msg(choice,'A21','核价口径');msg(choice,'B21','引用 T6用料 和 T7用料 的单独差额，原始成本取冻结中位，仅用于选择方案。仍需审查批量、工时、税费与交期。')
msg(choice,'A22','称重口径');msg(choice,'B22','差额上界误差包括换板前后两次称重及新增部件的不确定性，必须填正数。单台名义结果不代表量产散差。')
msg(choice,'A23','投产限制');msg(choice,'B23','确认价格与重量后，仍需验证桥连、三处短路、诊断覆盖、实际散热与装配返修。禁止凭表格结果投产。')

const [spoolsL,setsL,channelL]=await Promise.all(['loom/spools','loom/baskets','loom/market'].map(read))
const bids=section('L20询价',[150,94,228,98,115,117,124,118,110,122,127,198],44,'固定线束询价','4 组    /    人民币',4,2)
const incoming=section('来料读数',[168,126,126,117,117,120,121,127,126,134,178],31,'来料读数复核','软件筛查    /    4 组',4,1)
const channelSheet=section('补充来源',[126,95,129,169,242,148,454,456],4+channelL.length,'补充来源','用料与适配',4,2)
header(bids,4,['方案','键','料号或规格','分色数','每色 m','合计 m','整米参考 m','订购 m','含税元 / m','裁剪费元','小计元','核对状态'])
msg(bids,'C2','在副本填写黄色单元格，按单套分别核价。按每种线各裁一件的条款预填已知费。')
assert.equal(spoolsL.length,28)
for(const [n,r] of spoolsL.entries()){
 const i=n+5
 row(bids,i,[r[0],r[1],r[2],Number(r[4]),Number(r[5])/1000,null,null,null,null,r[8]?Number(r[8]):null])
 form(bids,'F'+i+':G'+i,[[`=D${i}*E${i}`,`=D${i}*ROUNDUP(E${i},0)`]])
 form(bids,'K'+i+':L'+i,[[`=IF(COUNT(H${i}:J${i})<3,"",IF(AND(H${i}>=ROUND(F${i},3),I${i}>0,J${i}>=0),ROUND(H${i}*I${i}+J${i},2),""))`,
   `=IF(COUNT(H${i}:J${i})<3,"待补齐",IF(ISNUMBER(K${i}),IF(H${i}<G${i},"核分色与拆零","已填价，待验规格"),"复核输入"))`]])
 rh(bids,i,32)
}
mark(bids,'H5:J32');num(bids,'E5:F32',gfmt);num(bids,'H5:H32',gfmt);num(bids,'I5:K32')
wrap(bids,'A5:C32')
band(bids,34,'L','本表已覆盖部分固定线。第 48 项的剩余端子、护套、线夹和未列布线需独立计入，未报价不得用零替代。')
header(bids,35,['方案','有效行','已知裁剪元','七种线合计元','其余费用元','整项合计元','整机试算元','中位差额元','备料估重 g','分项余量 g','另加 10% g','限重对照'])
setsL.forEach((q,j)=>{
 const i=36+j,start=5+7*j,end=start+6
 assert.ok(spoolsL.slice(7*j,7*j+7).every(r=>r[0]===q[0]))
 row(bids,i,[q[0],null,q[7]?+q[7]:'待核',null,null,null,null,null,+q[3]])
 formula(bids,'B'+i,`=COUNT(K${start}:K${end})`)
 formula(bids,'D'+i,`=IF(B${i}=7,SUM(K${start}:K${end}),"缺单价")`)
 form(bids,'F'+i+':H'+i,[[`=IF(AND(ISNUMBER(D${i}),ISNUMBER(E${i}),E${i}>0),D${i}+E${i},"待补齐")`,`=IF(ISNUMBER(F${i}),'整机评审'!C5+H${i},"待核")`,`=IF(ISNUMBER(F${i}),F${i}-'分项预算'!F52,"")`]])
 form(bids,'J'+i+':L'+i,[[`=135-I${i}`,`=I${i}*1.1`,`=IF(K${i}>135,"加量后超出预留","仅固定段内")`]])
 rh(bids,i,36)
})
mark(bids,'E36:E39');num(bids,'C36:H39');num(bids,'I36:K39',gfmt)
cf(bids,'K36:K39','greaterThan',135)
for(const pos of ['B36:H39','L36:L39','L5:L32'])range(bids,pos).format.horizontalAlignment='center'
for(const [n,t,v]of [
 [40,'按色分料','H 为该行总购入米数，须另核每种颜色的长度。短料可输入小数。I 为含税米价，J 为该行合计裁剪费，确认免收才填 0。'],
 [41,'已知费用','C36:C39 为网页条款情景，不参与加总。实际结算以黄色区为准。报价应包含分装损耗，运费已在原表预留。'],
 [42,'替换关系','按分项预算第 48 项的原始中位替换。整机试算不含板卡或其他换型，也不会自动回写到主表。'],
 [43,'限重关系','备料估重按 20 路及预留尾长，未计剩余固定线。整机已有 X01 固定线 135 g 份额，不能再全额相加。'],
 [44,'适用限制','采购前必须验证小批交付、端子、温升、磨损、弯径、回流和电磁兼容性。两路制动线更换为散线会改变屏蔽条件。']]){
 msg(bids,'A'+n,t);msg(bids,'B'+n,v);rh(bids,n,33)
}
header(channelSheet,4,['编号','预算行','供应路线','品牌或渠道','料号与规格','依据','采购条件和局限','来源网址'])
msg(channelSheet,'C2','存在渠道不代表库存。接收端候选仍未计价和装机。')
vals(channelSheet,'A5:H'+(4+channelL.length),channelL)
wrap(channelSheet,'A5:H'+(4+channelL.length));style(channelSheet,'H5:H'+(4+channelL.length),{font:font('#295D8C',false,9),wrapText:true})
channelL.forEach((r,j)=>rh(channelSheet,5+j,Math.max(74,Math.ceil(r[7].length/54)*18+10,Math.ceil(r[6].length/28)*18+12)))

msg(incoming,'C2','仅填副本中的黄色区域，所有尺寸均为 mm。每批保留来料证书、测量条件及热态复测记录。')
header(incoming,4,['C12 压簧','11.08 读数 N','9.98 读数 N','力误差 N','工装误差','刚度低 N/mm','刚度高 N/mm','预紧低 N','预紧高 N','回位下限 N','两点结论'])
band(incoming,9,'K','两端力量测值各按输入误差扩展。安装定位另计 ±0.01 mm，扣除 0.43 N 阻力和剩磁。另查压并高度、外径和疲劳。')
header(incoming,11,['C07 绕组','总长 m','外径含漆','20℃ Ω/m','铜温 ℃','附加 Ω','热态合计 Ω','余量 Ω','线间隙 μm','总匝数','电阻与排线'])
band(incoming,16,'K','长度含引线。请用含不利偏差的上界值，20℃ 单位电阻以纯铜实测和批次证明为准。另核磁力、绝缘和通断电时序。')
header(incoming,18,['J13 雷达','源端最低 V','启动峰值 A','每根长度 m','20℃ Ω/km','导体 ℃','端接合计 Ω','回路电阻 Ω','负载端 V','余量 V','电压对照'])
band(incoming,23,'K','适用 UL1061 28 AWG。以供回各一根、两端总接触电阻估算。需再核涌流上限、波形、线规、绝缘、温限与信号完整性。')
header(incoming,25,['S03 · S2 轴承','内圈内径','轴颈直径','合成误差','读数隙 μm','最小隙 μm','最大隙 μm','配组评审'])
for(let j=0;j<4;j++){
 const f=5+j,c=12+j,v=19+j,b=26+j
 for(const [n,s]of [[f,'压簧'],[c,'绕组'],[v,'雷达'],[b,'轴承']]){msg(incoming,'A'+n,s+'　0'+(j+1));rh(incoming,n,32)}
 const ok=`AND(COUNT(B${f}:E${f})=4,MIN(B${f}:E${f})>0,C${f}>B${f},D${f}<=0.02,E${f}<=0.005)`
 form(incoming,'F'+f+':K'+f,[[
  `=IF(${ok},(C${f}-B${f}-2*D${f})/(1.1+2*E${f}),"")`,`=IF(${ok},(C${f}-B${f}+2*D${f})/(1.1-2*E${f}),"")`,
  `=IF(${ok},B${f}-D${f}-(0.01+E${f})*G${f},"")`,`=IF(${ok},B${f}+D${f}+(0.01+E${f})*G${f},"")`,
  `=IF(${ok},H${f}-0.43,"")`,
  `=IF(COUNT(B${f}:E${f})<>4,"待录入",IF(AND(${ok},B${f}>=2.82,B${f}<=2.88,F${f}>=1,G${f}<=1.14,H${f}>=2.78,I${f}<=2.92,J${f}>=2.3),"仅力窗内","拒绝或复测"))`]])
 const co=`AND(COUNT(B${c}:F${c})=5,MIN(B${c}:D${c})>0,E${c}>=20,F${c}>=0)`
 form(incoming,'G'+c+':I'+c,[[
  `=IF(${co},B${c}*D${c}*(1+0.00393*(E${c}-20))+F${c},"")`,`=IF(${co},10-G${c},"")`,`=IF(${co},(0.231206-C${c})*1000,"")`]])
 formula(incoming,'K'+c,`=IF(OR(COUNT(B${c}:F${c})<>5,NOT(ISNUMBER(J${c}))),"待录入",IF(AND(${co},B${c}>=13.612395,B${c}<=13.72,C${c}>=0.214,C${c}<=0.226,D${c}<=0.5657,E${c}<=85,F${c}<=0.2,G${c}<=10,J${c}=408),"仅预算内","拒绝或复测"))`)
 const laser=`AND(COUNT(B${v}:G${v})=6,MIN(B${v}:E${v})>0,F${v}>=20,G${v}>0)`
 form(incoming,'H'+v+':K'+v,[[
  `=IF(${laser},2*D${v}*E${v}*(1+0.00393*(F${v}-20))/1000+G${v},"")`,
  `=IF(${laser},B${v}-C${v}*H${v},"")`,
  `=IF(${laser},I${v}-4.5,"")`,
  `=IF(COUNT(B${v}:G${v})<>6,"待录入",IF(AND(${laser},B${v}<=5.5,E${v}<=239,F${v}<80,I${v}>=4.5),"仅压降内","拒绝或复测"))`]])
 const gate=`AND(COUNT(B${b}:D${b})=3,MIN(B${b}:D${b})>0,D${b}<=0.001)`
 form(incoming,'E'+b+':H'+b,[[`=IF(${gate},ROUND(1000*(B${b}-C${b}),4),"")`,`=IF(${gate},E${b}-1000*D${b},"")`,`=IF(${gate},E${b}+1000*D${b},"")`,
  `=IF(COUNT(B${b}:D${b})<>3,"待录入",IF(AND(${gate},E${b}>=2,E${b}<=20,F${b}>=1,G${b}<=24),"仅间隙内","拒绝或复测"))`]])
}
for(const area of ['B5:E8','B12:F15','J12:J15','B19:G22','B26:D29'])mark(incoming,area)
for(const area of ['B5:J8','B12:I15','B19:J22','B26:G29'])num(incoming,area,'0.0000')
num(incoming,'J12:J15','0')
band(incoming,30,'K','S2 只核内圈相对轴颈的直径差，不能判定轴承型号、额定载荷及防爬移能力。所有结果均不得作为投产、运行或采购许可。')
msg(incoming,'A31','输入限制');msg(incoming,'B31','未输入数据的结果保持空白。请使用公制单位和实测值，不得直接代入网页中的典型值作为验收记录。')

header(audit,4,['交叉核对','计算值','参考值','绝对差','结果','判定依据'])
msg(audit,'B2','结果只校验表内关系')
msg(audit,'F2','若修改估算输入，参考值仍按原始软件基准保留')
const checks=[
 ['五阶段中位合计',"='整机评审'!C15",+stage.at(-1)[2],'按本批次源清单重新汇总'],
 ['分项实报与阶段合计',"='分项预算'!I55","='整机评审'!E15",'当前采用值应逐行对上'],
 ['公开标价拆分',"='整机评审'!B19",quotes.reduce((s,r)=>s+Number(r[4]),0),'含稳压、退爪控制与力传感组合项的已知单价'],
 ['标价、样品和估算',"='整机评审'!E19","='整机评审'!C15",'组成部分应等于中位合计'],
 ['质量单位及预留',"='称重核对'!B12",weight.reduce((s,r)=>s+Number(r[2])*1000,0),'原始组件和线束预留合计，克'],
 ['C 版替换质量',"='称重核对'!B17",Number((await read('W35-budget')).find(r=>r[0]==='成对替换空车')[2])*1000,'只替换两套 W35 和两只 W38，允许 0.001 g 取整差'],
 ['基础装配实例',"=SUM('图号索引'!C5:C154)",407,'不计重量预留，无重复计件'],
 ['驱动和防坠预算',"='止跌模块'!G19","='分项预算'!F35+'分项预算'!F40",'两项已在主表合并一次'],
 ['非法报价数',`=COUNTIF('分项预算'!O5:O54,"输入无效")`,0,'只能输入非负数字，空白表示尚未取得报价'],
 ['非法实称或超限组',`=COUNTIF('称重核对'!G5:G11,"输入无效")+COUNTIF('称重核对'!G5:G11,"超限")`,0,'组内超限时须复核，空白表示未称'],
 ['载荷超限或非法',`=IF(AND(ISNUMBER('称重核对'!B18),'称重核对'!B18>=0,'称重核对'!B18<=150),0,1)`,0,'软件情景只允许 0 至 150 克'],
 ['中位参考异常',`=IF(AND('整机评审'!F5='整机评审'!C5,'整机评审'!C5>0),0,1)`,0,'复核原方案中位合计']
]
checks.forEach(([k,calc,ref,note],j)=>{
 const i=j+5
 msg(audit,'A'+i,k);formula(audit,'B'+i,calc);if(typeof ref==='number')msg(audit,'C'+i,ref);else formula(audit,'C'+i,ref)
 form(audit,'D'+i+':E'+i,[[`=ABS(B${i}-C${i})`,`=IF(D${i}<0.001,"相符","复核")`]])
 msg(audit,'F'+i,note);rh(audit,i,41)
})
num(audit,'B5:D16',gfmt);cf(audit,'D5:D16','greaterThanOrEqual',.001)
msg(audit,'A18','需复核项数');formula(audit,'B18','=COUNTIF(E5:E16,"复核")')
msg(audit,'F18','预算无算术错误不能证明零件交期、耐久性或制造安全。')
total(audit,18,'F')
for(const [s,addr]of [[budget,'A5:A54'],[budget,'C5:C54'],[budget,'D5:D54'],[budget,'J5:J54'],[mass,'G5:G12'],[summary,'G19:H19'],[audit,'E5:E16'],[risk,'D5:D23']])range(s,addr).format.horizontalAlignment='center'
num(budget,'A5:A54','00');num(audit,'B13:D16','0')
for(let i=15;i<22;i++){
 const v=mass.getRange('H'+i).values[0][0]
 msg(mass,'C'+i,'  '+v);msg(mass,'H'+i,null)
}


const dVendor=await read('BR/damper/landed')
const dn=section('轴承货源',[172,137,235,111,154,121,94,78,121,117,117,127,245,460],dVendor.length+8,'轴承国内发货','中国境内公示资料',4,2)
msg(dn,'B1','两组进口备选');msg(dn,'C2','库存数字仅代表核对时的页面显示')
header(dn,4,['记录日期','部位','型号','尺寸 mm','发货仓','页面产地','展示数','用量','含税单价','按用量','单项差价','整机中位','处理意见','页面链接'])
for(const [j,r] of dVendor.entries()){
 const n=j+5
 row(dn,n,[...r.slice(0,6),+r[6],+r[7],+r[8],null,null,null,...r.slice(12)])
 formula(dn,'J'+n,`=H${n}*I${n}`)
 formula(dn,'K'+n,`=J${n}-'24D核价'!G${r[1]==='S03'?29:30}`)
 formula(dn,'L'+n,`='24D评审'!C5+K${n}`)
 rh(dn,n,51)
}
wrap(dn,'A5:N'+(dVendor.length+4));num(dn,'I5:L'+(dVendor.length+4))
band(dn,dVendor.length+6,'N','按单独替换试算')
msg(dn,'B'+(dVendor.length+6),'统一用普通含税展示价，另核拆售、后缀、交期、运费、游隙和批次产地。排除行不得用于直接替换。')
msg(dn,'A'+(dVendor.length+7),'价格仅供比较')
msg(dn,'B'+(dVendor.length+7),'境内发货仓与批次原产地独立记录。渠道价格页另见「24D渠道」，不重复累加。')

const wf=section('R6选配',[198,102,98,97,107,122,118,132,316],34,'24D-R6   /   选配','仅供软件评审',4,1)
const [ppBudget,ppMass]=await Promise.all(['tube-budget','tube-weigh'].map(k=>read('BR/damper/'+k)))
const pp=section('P3重量与核价',[175,106,105,102,113,105,120,140,290],28,'P3.1   /   试配','整机控制 · 克 / 元')
msg(pp,'B1','小砾');msg(pp,'E1','软件验证');msg(pp,'I1','未采购    /    未放行制造')
msg(pp,'C2','仅在黄色栏填入实测或含税合价。原 61 行在「24D核价」填写，E3 为两套限矩和阻尼的总预留。')
header(pp,4,['质量分组','名义 g','上限 g','实称 g','余量 g','状态','范围','口径','备注'])
for(const [k,r] of ppMass.entries()){
 const n=k+5
 row(pp,n,[r[0],+r[1],+r[2],null,null,null,'含电池','分组限重',k===6?'含 P3 改件及导管':''])
 formula(pp,'E'+n,`=C${n}-IF(ISNUMBER(D${n}),D${n},B${n})`)
 formula(pp,'F'+n,`=IF(COUNTA(D${n})=0,"待称",IF(AND(ISNUMBER(D${n}),D${n}>0),IF(E${n}<0,"超重","组内"),"复核输入"))`)
}
num(pp,'B5:E14',gfmt);mark(pp,'D5:D11');total(pp,12,'I')
msg(pp,'A12','空载合计')
for(const c of 'BCE')formula(pp,c+12,`=SUM(${c}5:${c}11)`)
formula(pp,'D12','=IF(COUNT(D5:D11)=7,SUM(D5:D11),"")')
formula(pp,'F12','=IF(COUNTIF(F5:F11,"超重")+COUNTIF(F5:F11,"复核输入")>0,"阻断",IF(COUNT(D5:D11)=7,"已称","待称"))')
msg(pp,'I12','空白行按名义值计余量，禁止跨组抵消')
row(pp,13,['载物上限',150,150]);msg(pp,'A14','满载合计')
for(const c of 'BC')formula(pp,c+14,`=${c}12+${c}13`)
formula(pp,'E14','=12500-C14');msg(pp,'I14','按七组限重及 150 克货物计余量')
header(pp,16,['成本构成','低位','中值','高位','实报合价','采用值','报价状态','关联项','含税口径待逐行核实'])
row(pp,17,['24D 基础 61 项',null,null,null,null,null,null,'24D核价','沿用原表 I 列汇总'])
for(const [col,ref]of [['B','F'],['C','G'],['D','H'],['F','J']])formula(pp,col+17,`='24D核价'!${ref}66`)
formula(pp,'G17',`=IF('24D核价'!K66>0,"复核输入",IF('24D核价'!I66<61,"待补齐","已录入"))`)
for(const [k,r]of ppBudget.slice(61).entries()){
 const n=k+18
 row(pp,n,[['双侧轴承','支承改件','配磨及孔槽'][k],...r.slice(5,8).map(Number),null,null,null,r[0],r[3]])
 formula(pp,'G'+n,`=IF(COUNTA(E${n})=0,"待询价",IF(AND(ISNUMBER(E${n}),E${n}>0),"已录入","复核输入"))`)
 formula(pp,'F'+n,`=IF(G${n}="已录入",E${n},C${n})`)
}
mark(pp,'E18:E20');num(pp,'B17:F24',fmt)
total(pp,21,'I');msg(pp,'A21','P3 合计 · 64 项')
for(const c of 'BCDF')formula(pp,c+21,`=SUM(${c}17:${c}20)`)
formula(pp,'G21','=IF(COUNTIF(G17:G20,"复核输入")>0,"阻断",IF(COUNTIF(G17:G20,"已录入")<4,"仍含估算","逐项复核"))')
msg(pp,'I21','未取得价格时采用中值。零元无效。')
row(pp,23,['采用值增减']);formula(pp,'F23','=F21-C21');msg(pp,'I23','相对工作值。整机预算不设上限。')
row(pp,24,['含起订及整包',284.76,244.92]);formula(pp,'F24','=C21+B24+C24');msg(pp,'I24','静态试算，含整包及最低订单差额')
band(pp,26,'I','限用说明');msg(pp,'B26','先核安全、功能和性能，等效时择总成本低者。国产优先，进口须有境内供应渠道。')
msg(pp,'A27','另计');msg(pp,'B27','T8 测量试验、外部校准设备与 HL3 头壳未纳入本版。实际报价更新后，须重新核算起订条件。')
msg(dv,'A2','最新试配见末页 P3重量与核价')
msg(wf,'B1','小砾');msg(wf,'I1','仅核尺寸与试验条件，禁止投产')
msg(wf,'B2','黄色栏填写含测量不确定度、温度和磨合后的下界及上界，未测请留空。')
header(wf,4,['整机项目','单位','设计下限','设计上限','仿真取值','实际下界','实际上界','登记状态','试验说明'])
const boundaries=[
 ['运行中心距','mm',14.141,14.155,14.148,'D02、D03 和紧固件成组偏移 −0.042 mm，含受力与偏心。'],
 ['齿轮节圆侧隙','mm',.025,.05,.037927,'较整机配套许用值 0.060 更严。中心距本身不证明实际齿侧隙。'],
 ['横销四处直径差之和','mm',0,.008,.006,'D08 与 D11 各跨两个孔，最小承力跨距按 4.98 mm。'],
 ['W37 传力径隙和','mm',0,.012,.01,'卷筒与 W41 两端切向间隙合计，径向长圆孔另核。'],
 ['实际卷绕半径','mm',7.8,8.2,8,'核全转程和最小包角，不计胶层填隙。'],
 ['单向机构空回','度',0,.08,.06,'按阻尼器轴折算，正反都须实测。'],
 ['绳头与读数余量','mm',0,.012,.01,'含绳接头、轴偏、未分配余差以及量测余差。'],
 ['整条绳路总空程','mm',0,.14,.121,'全行程实测，含离合与回卷，不可用尺寸加总代替。'],
 ['锚端刚度','N/mm',7,9,8,'用实际装绳状态核动态斜率。'],
 ['锚端等效阻尼','N·s/m',12,24,18,'与卷筒侧放绳阻尼分开。'],
 ['单向放绳阻尼','N·s/m',75,115,95,'需实测速域、温漂、寿命与污染物影响。'],
 ['绳端限力','N',6.6,7.4,7,'含磨损后限力平台。原厂单个扭矩点无法代替。'],
 ['入槽起始时刻','ms',.55,10.613,10.42,'控制回位过早及过晚，必须测得实际完整区间。'],
 ['失电释放耗时','ms',0,9.7,9.4,'含退磁延迟，独立于机械回位。'],
 ['最大收腕速度','mm/s',0,6,6,'以独立位移读数核对，含量测误差。'],
 ['卷筒侧限矩','mN·m',54.12,57.72,55.92,'放在小轮前。限矩与止跌传力必须分离。'],
 ['单指峰值需求','N',0,5,4.684207,'最差搜索值。另核摩擦系数、夹持稳定和载荷。'],
 ['单侧保持通电','秒',0,40,36.42,'超限即停。此处只核时间，不跨过过温联锁。']
]
for(const [j,[name,unit,min,max,v,info]] of boundaries.entries()){
 const k=j+5
 row(wf,k,[name,unit,min,max,v,null,null,null,info])
 formula(wf,'H'+k,`=IF(COUNTA(F${k}:G${k})=0,"待测",IF(COUNT(F${k}:G${k})<>2,"复核输入",IF(F${k}>G${k},"复核输入",IF(OR(F${k}<C${k},G${k}>D${k}),"越界","条件内"))))`)
 rh(wf,k,46)
}
wrap(wf,'I5:I22')
mark(wf,'F5:G22');num(wf,'C5:G22','0.000000')
style(wf,'H5:H22',{fill:color.pale,font:font(color.teal,true),horizontalAlignment:'center'})
band(wf,24,'I','分项空程上界')
msg(wf,'B24','单位 mm')
header(wf,25,['情景','齿轮副','横销','W37','离合','绳头与误差','上界合计','剩余量','口径'])
for(const [n,s,r]of [[26,'分项上界','D'],[27,'仿真取值','E'],[28,'实际全段','G']]){
 msg(wf,'A'+n,s)
 const z=r==='D'?'C':r==='G'?'F':'E'
 const terms=[`${r}9*${r}6*27/(${z}5*12)`,`2*${r}9*${r}7/4.98`,`${r}9*${r}8/5.10`,`${r}9*15/12*${r}10*PI()/180`,r+'11',`SUM(B${n}:F${n})`,`$D$12-G${n}`]
 for(const [i,term]of terms.entries())formula(wf,alpha(i+1)+n,r==='G'?`=IF(COUNTIF(H5:H11,"条件内")=7,${term},"")`:'='+term)
}
msg(wf,'I26','独立上界相加，须同时复测整条绳路。')
msg(wf,'I27','仿真选配样例，不代表到货。')
msg(wf,'I28','上方前七项成组有效后自动汇总。')
num(wf,'B26:H28','0.000000');cf(wf,'H26:H28','lessThan',0)
band(wf,30,'I','选配记录完整度')
msg(wf,'A31','18 项检查')
formula(wf,'B31','=COUNTIF(H5:H22,"条件内")')
formula(wf,'C31','=COUNTIF(H5:H22,"越界")')
formula(wf,'D31','=COUNTIF(H5:H22,"复核输入")')
formula(wf,'E31','=COUNTIF(H5:H22,"待测")')
msg(wf,'B30','条件内');msg(wf,'C30','越界');msg(wf,'D30','复核输入');msg(wf,'E30','待测')
formula(wf,'H31','=IF(C31+D31>0,"阻断",IF(B31<18,"缺测试",IF(H28<0,"阻断","另核整机")))')
msg(wf,'I31','任何状态都不代表制造或实物安全许可。')
msg(wf,'A33','成本口径');msg(wf,'B33','配磨与阻尼接口暂用「24D核价」E3、E4 的两项预留。改善后的实物价格未确认。')
// 24D stays independent of the baseline's experimental quote overrides.
assert.equal(dMarket.length,29);assert.equal(dBill.length,61)
msg(dc,'B1','国内供货与备选');msg(dc,'B2','人民币 / 国内渠道');msg(dc,'C2','品牌不代表本批原产地')
msg(dc,'F2','仅作询价参考');msg(dc,'L2','采购前核对国内拆售、交期、发票、批次产地及后缀')
header(dc,4,['索引','部位','型号或条件','用量','来源分类','国内核对入口','计价性质','整包价','包装数','按用量','按整包','核验链接','未决项或排除原因'])
for(const [j,r] of dMarket.entries()){
 const i=j+5
 row(dc,i,[...r.slice(0,3),+r[3],...r.slice(4,7),...r.slice(7,9).map(x=>x===''?null:Number(x)),null,null,...r.slice(11)])
 if(r[7]!==''){
  formula(dc,'J'+i,`=ROUND(H${i}*D${i}/I${i},2)`)
  formula(dc,'K'+i,`=ROUND(H${i}*ROUNDUP(D${i}/I${i},0),2)`)
 }
 rh(dc,i,Math.max(60,19*Math.ceil(r[11].length/53)+14,19*Math.ceil(r[12].length/23)+14,20*Math.ceil(r[2].length/18)+12))
}
for(const v of ['A5:G33','L5:M33'])wrap(dc,v)
num(dc,'H5:H33');num(dc,'J5:K33')
band(dc,35,'M','提示');msg(dc,'B35','未报部分留空');msg(dc,'C35','询价和资料项不自动计价')
msg(dc,'F35','排除行禁止直接替换');msg(dc,'L35','紧固件按包价摊销。未报价的定制项由增量预留覆盖，仍需正式核价。')
msg(db,'B1','改型预算与询价');msg(db,'B2','含改型增量，元 / 台')
msg(db,'D2','仅在本页 I 列填写含税整行合价')
msg(db,'I2','黄色可编辑');msg(db,'M2','技术线索和境内供应信息请看「24D渠道」')
header(db,4,['编号','分组','图号或原项','内容','数量','低位','中位','高位','实报合价','采用合价','核价状态','计价性质','参考条件或索引','参考页面'])
for(const [j,r] of dBill.entries()){
 const i=j+5
 const source=dMarket.findIndex(v=>v[0]===r[9])
 row(db,i,[...r.slice(0,4),+r[4],...r.slice(5,8).map(Number),null,null,null,...r.slice(8)])
 if(source>=0){
  for(const l of 'FGH')formula(db,l+i,`='24D渠道'!J${source+5}`)
 }else if(j<50){
  for(const [l,m]of [['F','E'],['G','F'],['H','G']])formula(db,l+i,`='分项预算'!${m}${i}`)
 }
 formula(db,'K'+i,`=IF(COUNTA(I${i})=0,"待询价",IF(AND(ISNUMBER(I${i}),I${i}>0),"已录入","复核输入"))`)
 formula(db,'J'+i,`=IF(K${i}="已录入",I${i},G${i})`)
 rh(db,i,Math.max(47,Math.ceil(r[3].length/17)*19+10,Math.ceil(r[9].length/19)*19+10,Math.ceil(r[10].length/46)*19+11))
}
wrap(db,'B5:D65');wrap(db,'K5:N65')
msg(db,'A66','汇总');msg(db,'D66','异常输入按中位回填，须先更正')
for(const l of 'FGHJ')formula(db,l+66,`=SUM(${l}5:${l}65)`)
formula(db,'I66','=COUNTIF(K5:K65,"已录入")');formula(db,'K66','=COUNTIF(K5:K65,"复核输入")')
total(db,66,'N');mark(db,'I5:I65');num(db,'F5:J65');num(db,'F66:H66');num(db,'J66')
cf(db,'K66','greaterThan',0)
msg(db,'B67','I66 为有效实报数');msg(db,'D67','K66 为异常输入数。空白按中位预算。')
msg(db,'B68','原 25、26 已替换');msg(db,'D68','A08 至 A11 按耗，E1 至 E7 作工程预留。')
msg(db,'M68','前 50 行沿用原分项预测，改型原料除外。原稿实报和新增实报分开。')
msg(dv,'C1','制造前核对');msg(dv,'F1','软件评审');msg(dv,'H1','未下单　·　未放行')
msg(dv,'C2','人民币 / 台');msg(dv,'E2','国产优先');msg(dv,'H2','进口品牌可选，须核中国境内供货')
header(dv,4,['按耗预算','低位','中位','高位','采用合计','中位参考','采用增减','核价状态'])
msg(dv,'A5','24D-R6　·　61 项')
for(const [c,l]of [['B','F'],['C','G'],['D','H'],['E','J']])formula(dv,c+5,`='24D核价'!${l}66`)
formula(dv,'F5','=C5');formula(dv,'G5','=E5-F5')
formula(dv,'H5',`=IF('24D核价'!K66>0,"复核输入",IF('24D核价'!I66<61,"含预留或未报","已录入，待审"))`)
total(dv,5,'H');num(dv,'B5:G5')
msg(dv,'A6','去「24D核价」填实报');msg(dv,'B6','增减相对本版中位。以下情景比较中位预算，不随实报价变化。')
band(dv,8,'H','01    国内供货与资金占用')
header(dv,9,['情景','按用量','整包差','起订差','备选销坯','所需金额','比按耗多','说明'])
const rail="'24D渠道'!"
for(const [i,label,n,pack,moq,pin,note] of [
 [10,'HRB　·　按耗',0,0,0,0,'　肩轴承 4 只，原型先核拆售'],
 [11,'NTN　·　按耗',1,0,0,0,'　仅替换 4 只，核 6901LLU 后缀'],
 [12,'HRB　·　整包',0,1,0,0,'　含 688 轴承及四种紧固小件'],
 [13,'HRB　·　整包与门槛',0,1,1,0,'　得捷人民币订单另查起订差额'],
 [14,'NTN　·　整包和欧时毛坯',1,1,1,1,'　备选销坯整包，仍须配磨']]){
 row(dv,i,[label,0,0,0,0,null,null,note])
 formula(dv,'B'+i,n?`=$C$5+${rail}J6-${rail}J5`:'=$C$5')
 if(pack)formula(dv,'C'+i,`=SUM(${rail}K11:K15)-${rail}J10-SUM(${rail}J12:J15)`)
 if(moq)formula(dv,'D'+i,"='起订测算'!D14")
 if(pin)formula(dv,'E'+i,`=${rail}K17`)
 formula(dv,'F'+i,`=SUM(B${i}:E${i})`);formula(dv,'G'+i,`=F${i}-$C$5`)
}
num(dv,'B10:G14');total(dv,13,'H')
band(dv,16,'H','02    七组实称与载荷')
msg(dv,'B16','克');msg(dv,'D16','仅作质量控制');msg(dv,'H16','黄色单元格填各组及载物实重')
header(dv,17,['称重分组','名义','控制上限','实称','采用','余量','组内复核','核对内容'])
for(const [j,g] of dWeight.entries()){
 const i=j+18
 row(dv,i,[g[0],+g[1],+g[2],null,null,null,null,['电池与固定','紧固、线束、接头及余量','左右带和面层','薄壳、面窗及头部传感器','板卡、电源与附件','含肩部制动','含阻尼附件、托座和双窗臂'][j]])
 formula(dv,'E'+i,`=IF(AND(ISNUMBER(D${i}),D${i}>0),D${i},B${i})`)
 formula(dv,'F'+i,`=C${i}-E${i}`)
 formula(dv,'G'+i,`=IF(COUNTA(D${i})=0,"待称",IF(OR(NOT(ISNUMBER(D${i})),D${i}<=0),"复核输入",IF(F${i}<0,"超重","组内")))`)
}
msg(dv,'A25','含电池空载')
for(const l of 'BCEF')formula(dv,l+25,`=SUM(${l}18:${l}24)`)
formula(dv,'G25','=IF(COUNTIF(G18:G24,"复核输入")>0,"复核输入",IF(COUNTIF(G18:G24,"超重")>0,"超重",IF(COUNT(D18:D24)=7,"需复秤","待称")))')
msg(dv,'H25','按分组上限核算，禁止跨组抵消')
row(dv,26,['载物与合计',150,12500,150,null,null,null,'含载物的 12.5 千克目标'])
formula(dv,'E26','=E25+IF(AND(ISNUMBER(D26),D26>=0,D26<=150),D26,150)')
formula(dv,'F26','=C26-E26')
formula(dv,'G26','=IF(AND(ISNUMBER(D26),D26>=0,D26<=150),IF(F26<0,"超重",G25),"复核输入")')
msg(dv,'A27','另装 HL3　·　可选');msg(dv,'B27',33.780256)
formula(dv,'E27','=E26+B27');formula(dv,'F27','=C26-E27')
formula(dv,'G27','=IF(F27<0,"超重",G26)');msg(dv,'H27','未含在主账或整机模拟中')
total(dv,25,'H');mark(dv,'D18:D24');mark(dv,'D26');num(dv,'B18:F27',gfmt);cf(dv,'F18:F27','lessThan',0)
band(dv,29,'H','03    风险与口径')
for(const [i,u,t] of [
 [30,'估重波动','空载 P95 为 '+Number(dMass[0][7]).toFixed(3)+' kg。10 万次假设抽样有 '+dMass[0][8]+' 次超过 12.5 kg，需按七组逐项实称。'],
 [31,'有效边界','肩部全失助力只在支承、回差、摩擦及放绳限力达到要求时有条件成立。阻尼器曲线和制动接口未确认。'],
 [32,'费用缺口','E1 至 E7 采用增量预留。未含人工、认证、专用工装与未报运费。实际订单另核最低订购额及含税金额。'],
 [33,'供货依据','核对「24D渠道」「轴承货源」和「24D核价」。国内可购的进口件可选，网页产地与国内仓分别看。'],
 [34,'版本边界','从「整机评审」起保留 D24.10 基线和独立试验。旧 6900 不适用新肩轴。旧量测选配表不签发 24D 许可。'],
 [35,'禁止直接下单','详见「R6选配」。E3、E4 含阻尼和配磨预留。E6 为诊断改板，T7、线束试样和 HL3 仍单列。']
]){msg(dv,'A'+i,u);msg(dv,'B'+i,t);rh(dv,i,28)}

for(const [s,key] of [[dv,'G18:G27'],[dv,'H5'],[db,'K5:K66'],[dc,'D5:D33'],[dc,'G5:G33']])range(s,key).format.horizontalAlignment='center'
const runChecks=()=>{
 const get=(s,k)=>s.getRange(k).values[0][0]
 const approx=(s,k,want)=>assert.ok(Math.abs(get(s,k)-want)<.001,k+' '+get(s,k)+' vs '+want)
 for(const [key,n]of [['B5',5589.24],['C5',8826.24],['D5',17737.84],['G5',0],['E25',12292.4143865],['C25',12344],['F26',57.5856135],['F27',23.8053575]])approx(dv,key,n)
 for(const [j,row]of dCost.slice(0,5).entries())approx(dv,'F'+(j+10),+row[2])
 for(const [j,row]of dMarket.entries())if(row[9]!==''){approx(dc,'J'+(j+5),+row[9]);approx(dc,'K'+(j+5),+row[10])}
 for(const [j,row]of dBill.entries())for(const [c,n]of [['F',5],['G',6],['H',7]])approx(db,c+(j+5),+row[n])
 approx(wf,'G26',.13718704);approx(wf,'H26',.00281296);assert.equal(get(wf,'H31'),'缺测试')
 for(const [i,b]of boundaries.entries()){msg(wf,'F'+(5+i),b[2]);msg(wf,'G'+(5+i),b[3])}
 assert.equal(get(wf,'H31'),'另核整机');approx(wf,'H28',.00281296)
 msg(wf,'G12',.141);assert.equal(get(wf,'H31'),'阻断')
 msg(wf,'F12',.145);assert.equal(get(wf,'H12'),'复核输入')
 for(const [i,b]of boundaries.entries()){msg(wf,'F'+(5+i),null);msg(wf,'G'+(5+i),null)}
 assert.equal(get(wf,'H31'),'缺测试');approx(wf,'E31',18)
 for(const [i,v]of dVendor.entries()){approx(dn,'J'+(i+5),+v[9]);approx(dn,'K'+(i+5),+v[10]);approx(dn,'L'+(i+5),+v[11])}
 msg(db,'I29',36);approx(dv,'E5',8853.76)
 msg(db,'I29',-3);approx(dv,'E5',8826.24);assert.equal(get(dv,'H5'),'复核输入')
 msg(db,'I29',null);assert.equal(get(dv,'H5'),'含预留或未报')
 msg(dv,'D18',-1);assert.equal(get(dv,'G26'),'复核输入');msg(dv,'D18',654);assert.equal(get(dv,'G26'),'超重')
 msg(dv,'D18',null);assert.equal(get(dv,'G26'),'待称');msg(dv,'D26',151);assert.equal(get(dv,'G26'),'复核输入');msg(dv,'D26',150)
 const initial=Number(stage.at(-1)[2])
 approx(summary,'E5',initial);approx(audit,'B18',0)
 approx(budget,'L35',47.8);approx(budget,'N35',161);approx(mech,'G6',47.8)
 approx(cash,'D29',157.32);approx(cash,'F29',142.68);approx(cash,'G29',0)
 approx(inland,'J'+(5+imports.findIndex(r=>r[8]==='DRV110Q')),23.90)
 msg(budget,'H35',210);approx(summary,'E5',initial+1.2);msg(budget,'H35',null)
 approx(cash,'D14',+cashRows[0][4]);approx(cash,'E14',+cashRows[0][6])
 msg(cash,'B11',250);approx(cash,'D14',0);msg(cash,'B11',0)
 msg(budget,'H5',+a[0][8]+6);approx(summary,'E5',initial+6)
 approx(qualify,'D5',+a[0][8]+6);approx(cash,'E14',+cashRows[0][6]+6)
 msg(budget,'H5',-1);approx(summary,'E5',initial);approx(audit,'B13',1)
 msg(budget,'H5',null);msg(mass,'D5',701);approx(mass,'E5',701);approx(audit,'B14',1)
 msg(mass,'D5',null);msg(mass,'B18',151);approx(audit,'B15',1)
 msg(mass,'B18',150);approx(audit,'B18',0);approx(summary,'E5',initial)
 approx(summary,'C23',Number(stats[0][2]))
 approx(meter,'E43',0);approx(meter,'G43',38);approx(meter,'I43',0)
 vals(meter,'G5:I42',matching.map(r=>[+r[5],+r[6],+r[7]]));approx(meter,'E43',38)
 msg(meter,'I11',.002);assert.equal(get(meter,'L11'),'超界复核')
 msg(meter,'I11',0);assert.equal(get(meter,'L11'),'输入无效')
 msg(meter,'I11',null);assert.equal(get(meter,'L11'),'补齐数字')
 vals(meter,'G5:I42',matching.map(()=>[null,null,null]));approx(meter,'G43',38)
 approx(board,'E17',26);approx(board,'F20',139);assert.equal(get(board,'G20'),'待核')
 vals(board,'F5:F16',newParts.map(()=>[1.5]));approx(board,'G17',39)
 msg(board,'B20',16);msg(board,'D20',10);approx(board,'G20',33)
 msg(board,'B20',140);assert.equal(get(board,'G20'),'待核')
 msg(board,'F15',0);assert.equal(get(board,'G17'),'缺单价');approx(board,'C17',11)
 vals(board,'F5:F16',newParts.map(()=>[null]));msg(board,'B20',null);msg(board,'D20',null)
 approx(board,'C17',0);assert.equal(get(board,'G20'),'待核')
 approx(goals,'B13',549);approx(goals,'C13',793.92);approx(goals,'J7',0);approx(goals,'K7',244.92);approx(pp,'F23',0)
 msg(goals,'D5',299);msg(goals,'E5',80);approx(goals,'F7',4997.72);approx(goals,'I7',5242.64);approx(goals,'J7',-170);approx(goals,'K7',74.92)
 msg(goals,'E5',-1);assert.equal(get(goals,'G6'),'复核输入')
 msg(goals,'E5',0);msg(goals,'D5',null);assert.equal(get(goals,'J6'),'复核输入')
 msg(goals,'D5',lidar);approx(goals,'G5',initial);approx(goals,'F7',+targets.find(t=>t[0]===alternates[2][0])[3])
 approx(board7,'E17',46);approx(choice,'C6',36);approx(choice,'D6',72)
 assert.equal(get(choice,'I6'),'请补齐核价');assert.equal(get(choice,'I12'),'待称')
 vals(board7,'F5:F16',tripleParts.map(()=>[1.5]));msg(board7,'B20',18);msg(board7,'D20',4)
 approx(board7,'G17',69);approx(choice,'F6',55);approx(choice,'G6',8249.4);approx(choice,'H6',55);assert.equal(get(choice,'I6'),'待核性能')
 vals(board7,'F5:F16',tripleParts.map(()=>[null]));msg(board7,'B20',null);msg(board7,'D20',null)
 assert.equal(get(choice,'I6'),'请补齐核价')
 vals(choice,'B12:D12',[[95,119,1]]);approx(choice,'E12',25);assert.equal(get(choice,'I12'),'超重')
 msg(choice,'C12',96);approx(choice,'H12',21.028675875)
 msg(choice,'D12',0);assert.equal(get(choice,'I12'),'复核输入')
 vals(choice,'B12:D12',[[null,null,null]]);assert.equal(get(choice,'I12'),'待称')
 approx(bids,'C36',198);approx(bids,'I39',113.5205143)
 assert.equal(get(bids,'F36'),'待补齐')
 vals(bids,'H5:J11',spoolsL.slice(0,7).map(r=>[+r[7],1,0]));msg(bids,'E36',80)
 const actual=spoolsL.slice(0,7).reduce((a,r)=>a+Number(r[7]),0)
 approx(bids,'D36',actual);approx(bids,'G36',initial-167+80+actual)
 msg(bids,'H5',0);assert.equal(get(bids,'D36'),'缺单价')
 vals(bids,'H5:J11',spoolsL.slice(0,7).map(r=>[null,null,r[8]?Number(r[8]):null]));msg(bids,'E36',null)
 assert.equal(get(bids,'G36'),'待核')
 for(const [addr,r,key,expected]of [
  ['B5:E5',[2.85,4.033,.02,.005],'K5','仅力窗内'],
  ['B12:F12',[13.72,.226,.5657,85,.20],'K12','仅预算内'],
  ['B19:G19',[4.75,.54,.882,239,70,.10],'K19','拒绝或复测'],
  ['B26:D26',[10,9.998,.001],'H26','仅间隙内']]){
  assert.equal(get(incoming,key),'待录入')
  if(key==='K12')msg(incoming,'J12',408)
  vals(incoming,addr,[r]);assert.equal(get(incoming,key),expected)
  if(key==='K12'){approx(incoming,'G12',9.9440547);msg(incoming,'F12',.26);assert.equal(get(incoming,'K12'),'拒绝或复测');msg(incoming,'J12',null)}
  if(key==='K19'){approx(incoming,'I19',4.4236026);msg(incoming,'B19',4.9);assert.equal(get(incoming,'K19'),'仅压降内')}
  if(key==='H26'){msg(incoming,'D26',0);assert.equal(get(incoming,'H26'),'拒绝或复测')}
  if(key==='K5'){msg(incoming,'E5',.03);assert.equal(get(incoming,'K5'),'拒绝或复测')}
  vals(incoming,addr,[r.map(()=>null)]);assert.equal(get(incoming,key),'待录入')
 }
approx(pp,'F21',8995.24);approx(pp,'F24',9524.92);approx(pp,'C12',12335);approx(pp,'E14',15)
msg(pp,'E18',0);assert.equal(get(pp,'G21'),'阻断');msg(pp,'E18',20);approx(pp,'F21',9000.24);msg(pp,'E18',null)
msg(pp,'D5',655);assert.equal(get(pp,'F12'),'阻断');msg(pp,'D5',null)
assert.equal(get(pp,'F12'),'待称');assert.equal(get(pp,'G21'),'仍含估算')
 console.log('Input, roll-up, reset and error tests passed')
}
runChecks()
for(const [s,c] of [[summary,'A5:H5'],[mass,'A12:H12'],[audit,'A5:E16']]){
 const q=await book.inspect({kind:'table',range:c,sheetId:s.name,tableMaxRows:13,tableMaxCols:8,maxChars:1400})
 console.log(s.name,JSON.stringify(q.ndjson).slice(0,290))
}
for(const [s,view,key] of [[pp,'A1:I27','p3'],[dv,'A1:H35','dhead'],[wf,'A1:I33','r6'],[dn,'A1:M22','vendors'],[db,'A1:K12','dbill'],[dc,'A1:K16','dsource'],[summary,'A1:H27','summary'],[budget,'A1:K11','budget'],[mass,'A1:H21','mass'],[src,'A1:H9','src'],[audit,'A1:F18','audit'],[cash,'A1:H31','cash'],[inland,'A1:J24','inland'],[mech,'A1:I21','mech'],[meter,'A1:L15','meter'],[qualify,'A1:J9','list'],[board,'A1:I23','t6'],[goals,'A1:L25','target'],[board7,'A1:I23','t7'],[choice,'A1:I23','choice'],[bids,'A1:L12','wire1'],[bids,'A34:L44','wire2'],[incoming,'A1:K31','incoming'],[channelSheet,'A1:H10','more']]){
 const img=await book.render({sheetName:s.name,range:view,scale:1,format:'png'})
 await fs.writeFile(path.join(tmp,key+'.png'),new Uint8Array(await img.arrayBuffer()))
}
const pathX=path.resolve(out,'XL650-24.xlsx')
const result=await SpreadsheetFile.exportXlsx(book)
await result.save(pathX)
console.log('saved',pathX)
