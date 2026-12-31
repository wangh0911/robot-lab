import {tags,txt,rect,bars} from './chart24.mjs'
export const extraCost=['境内零件复核','线束用量和费用','雷达启动压降','线束与回灌','压簧选力','绕组热态电阻','活动线弯折','轴承换型']
export const costLinks=Object.fromEntries('imports vendors target sourcing wirecost voltage pulses spring winding flex bearings'.split(' ').map((s,i)=>[s,String(i+10)]))
export function linkCost(i){return Object.keys(costLinks).find(k=>costLinks[k]===String(i))||'cost'}
export const wireFields={
 trade:13,match:13,kitWire:14,wireData:14,vLaser:15,iLaser:15,tLaser:15,rLaser:15,
 groupWire:16,wirePower:16,forceTest:17,forceTable:17,wTemp:18,wLead:18,wDiam:18,wLength:18,
 flexType:19,priceBearing:20
}
export function wireControls({opt,toggle,data,unique}){
 return opt('trade','供货路线',['全部',...unique('loom/market',2)])+opt('match','预算行',['全部','14','17','23','25','36','39','48'])+
 opt('kitWire','线型方案',unique('loom/baskets',0),'五路散线')+toggle('wireData','清单范围',['分色用量','逐路备料','四套比较'])+
 opt('iLaser','雷达和负载',[['0.54','STL-19P · 启动 540 mA'],['0.29','STL-19P · 运行 290 mA'],['0.3','LD19 · 启动 300 mA'],['0.18','LD19 · 运行 180 mA'],['0.8','额外压力 · 800 mA']])+
 opt('vLaser','源端电压 / V',unique('loom/laser',4))+opt('tLaser','导体温度 / ℃',unique('loom/laser',2),'70')+opt('rLaser','两端接触电阻合计 / Ω',unique('loom/laser',3),'0.1')+
 opt('groupWire','布线与状态',data('loom/pulses/summary').map(r=>[r[0],r[0].padStart(2,'0')+' · '+r[1]]),'1')+
 toggle('wirePower','检查记录',['本组 13 项','13 种布线','等效电阻与电感'])+
 opt('forceTest','两点测力情景',unique('loom/force',0))+toggle('forceTable','弹簧记录',['误差复核','243 组尺寸','自由截面与力窗均满足'])+
 opt('wTemp','铜温 / ℃',unique('loom/winding',0),'85')+opt('wLead','附加连接电阻 / Ω',unique('loom/winding',2),'0.2')+
 opt('wDiam','漆后直径 / mm',unique('loom/winding',3),'0.226')+opt('wLength','导线总长 / m',unique('loom/winding',1),'13.72')+
 opt('flexType','运动部位',unique('loom/flex',0),'头部回环')+
 opt('priceBearing','轴承路线',[['B69','国产 · 6900-2RS'],['B69I','欧时 · 234-6979'],['B69S','异材 · SS6900-2RS']])
}
function levels(values,threshold,unit,minPad=.01,high=true){
 const lo=Math.min(...values.map(x=>x[1]),threshold)-minPad,hi=Math.max(...values.map(x=>x[1]),threshold)+minPad
 const x=v=>203+365*(v-lo)/(hi-lo)
 let s=txt(26,36,'局部刻度  /  '+unit,15,'#205454','start',700)+txt(688,36,'界限 '+threshold+' '+unit,15,'#9b4520','end',700)
 const h=318/values.length
 for(const [i,[name,v,sel]]of values.entries()){
  const y=62+h*(i+.5),color=(high?v>=threshold:v<threshold)?'#b05321':'#08736e'
  if(sel)s+=rect(12,y-h*.45,696,h*.9,'#dcece7')
  s+=txt(25,y+5,(sel?'●  ':'')+name,values.length>9?14:16,'#173e43','start',sel?700:500)
  s+=rect(x(lo),y-2,365,4,'#cbdedb',2)+rect(Math.min(x(v),x(threshold)),y-3,Math.abs(x(v)-x(threshold)),6,color,2)
  s+='<circle cx="'+x(v)+'" cy="'+y+'" r="5.2" fill="'+color+'"/>'+txt(690,y+5,v.toFixed(4),15,color,'end',700)
 }
 s+='<path stroke="#8f411d" stroke-dasharray="5 4" fill="none" d="M'+x(threshold)+' 54 V389"/>'
 return tags(s)
}
export function wireView(i,{data,sel,rows,report,plot,fmt,unique,sum}){
 const list=k=>data('loom/'+k)
 const tab=(label,k,all,index)=>rows(label,'loom/'+k,all,index)
 if(i===13){
  const chosen=list('market').filter(q=>(sel('trade')==='全部'||q[2]===sel('trade'))&&(sel('match')==='全部'||q[1].split('/').includes(sel('match'))))
  const n=t=>chosen.filter(r=>r[5]===t).length
  const names=unique('loom/market',5).filter(t=>n(t))
  const all=chosen.length,imp=chosen.filter(r=>r[2]==='进口可选').length
  plot('境内渠道与资料分开列示','补充核对  /  预算表行号','点击下表的“核对原页”可查看型号与适用限制。进口品牌也可以境内生产和交付。',all?bars(names.map(t=>[t,n(t)]),'条'):tags(txt(360,205,'没有交集，试试取消一个筛选条件',20,'#527374','middle')))
  report('国内采购复核',[['符合筛选',all,'条'],['进口可选',imp,'条'],['在华型号页',n('在华型号页'),'条'],['定制询样',n('定制询样'),'条']],'优先国产 · 接受境内可购进口件','资料、排除项和同一货号的多份依据分开列。与原渠道表有重合，不累加，也未确认现货和到货价。',true)
  tab('补充渠道、适配与反例','market',chosen,[0,1,2,3,4,5,7,6])
 }else if(i===14){
  const opts=list('baskets'),q=opts.find(v=>v[0]===sel('kitWire')),j=+sel('wireData')
  const key=['spools','replace','baskets'][j]
  plot('固定线束备料重量','线束预留 135 g','虚线为 X01 中的固定线束份额。四个方案均不含端接、接插件、活动线与未布回路。',bars(opts.map(r=>[(q===r?'●  ':'')+r[0],+r[3],fmt(r[3])]),'g',135))
  report(q[0],[['预计备料',fmt(q[3]),'g'],['预留余额',fmt(q[5]),'g'],['另加 10%',fmt(q[6]),'g'],['已知裁剪费',q[7]||'待询',q[7]?'元':'']],
   q[7]&&+q[8]<0?'裁剪费已超 48 项预算 '+fmt(-q[8],0)+' 元':'小批单价与裁剪条件待核',
   '整机已含这笔重量。两种兆龙成缆各合并成一件短料时，已知裁剪费共 198 元。散线和 LAPP 仍需询价。配束简化不能证明抗干扰能力。',true)
  tab(['分色与整米备料','单路用量与替换','采购方案对照'][j],key,list(key).filter(r=>j===2||r[0]===q[0]))
 }else if(i===15){
  const a=list('laser').filter(q=>q[2]===sel('tLaser')&&q[3]===sel('rLaser')),b=a.filter(q=>q[4]===sel('vLaser')),q=b.find(r=>r[5]===sel('iLaser'))
  plot('J13 供电压降','882 mm  /  28 AWG','按供回两根计入铜阻和接触电阻。虚线左侧的负载电压低于 4.5 V，电流按资料典型值与压力工况比较。',levels(b.map(r=>[r[0]+' '+Number(r[5])*1000+' mA',+r[7],r===q]),4.5,'V',.025,false))
  report('雷达供电窗口',[['末端',fmt(q[7],3),'V'],['回路压降',fmt(q[8],3),'V'],['源端至少',fmt(q[9],3),'V'],['回路总阻',fmt(q[6],3),'Ω']],q[11],
   '未计入电源瞬态、地电位差和纹波。80℃ 已是该线额定温度。实际雷达须核启动上限和板端实测波形，不能按本表调高电源。',q[11]!=='仅本点内')
  tab('同温度与端接条件 · 四档供电','laser',a)
 }else if(i===16){
  const all=list('pulses/summary'),q=all.find(r=>r[0]===sel('groupWire')),j=+sel('wirePower'),key=['pulses/test','pulses/summary','pulses/groups'][j]
  plot('T7 电路与 L20 线束','169 组  /  ngspice','局部放大显示每组的最高母线电压。虚线为 14.8 V。左侧也可能存在断线或元件短路，应锁停复核。',levels(all.map(r=>[r[1],+r[6],q===r]),14.8,'V',.08))
  report(q[1],[['仿真',q[2],'组'],['达锁停线',q[3],'组'],['完整滤波峰值',fmt(q[5],3),'V'],['本组最高',fmt(q[6],3),'V']],q[10],
   'A 路 J08 / J09，B 路 J18 / J10。按备料长度算导线电阻，端接与电感为假设。每组有四类双短路和两档步长对照。共线与断线只做反例。',true)
  tab(['本组瞬态与故障','按连接分组','不同线对的等效参数'][j],key,list(key).filter(r=>j||r[59]===q[0]),j?null:[0,1,2,6,36,62,7,8,9,11,12,18,20,58,63])
 }else if(i===17){
  const a=list('force'),q=a.find(r=>r[0]===sel('forceTest')),j=+sel('forceTable')
  const b=list('spring'),accepted=b.filter(r=>+r[15]&&+r[16])
  let s=txt(25,38,'两工位测力后的区间',20,'#163f43','start',700)
  for(const [n,[title,lo,hi,x,y,left,right,unit]]of [
    ['刚度',1,1.14,+q[5],+q[6],.86,1.28,'N/mm'],
    ['预紧力',2.78,2.92,+q[7],+q[8],2.60,3.10,'N'],
    ['净回位力',2.30,2.92,+q[9],+q[8],2,3.15,'N']
  ].entries()){
   const X=v=>35+645*(v-left)/(right-left),h=95+109*n
   s+=txt(34,h-20,title+'  /  '+unit,16,'#204145','start',700)+txt(678,h-20,fmt(x,3)+'  ～  '+fmt(y,3),17,'#284541','end',650)
   s+=rect(35,h,645,18,'#e2eae6')+rect(X(lo),h,X(hi)-X(lo),18,'#9bcdbd')+rect(X(x),h+4,X(y)-X(x),10,x<lo||y>hi?'#ae4c1c':'#016861')
   for(const v of [lo,hi])s+=txt(X(v),h+41,fmt(v),15,'#466762','middle')
  }
  plot('C12 微型压簧','计入力计和工装误差','浅绿色为设计范围，深色为读数可能对应的范围。11.08 mm 和 9.98 mm 两工位的误差独立计入。',tags(s))
  report(q[0],[['初始读数',fmt(q[1],3),'N'],['压缩后',fmt(q[2],3),'N'],['回位下限',fmt(q[9],3),'N'],['截面与力窗',accepted.length+' / '+b.length]],q[11],
   '最小回位力扣除阻力和剩磁共 0.43 N。尺寸表为离散情景，未表示合格率。还要复核压缩后外径、弯曲、碰擦与疲劳。',q[11]!=='仅力窗内')
  tab(['力计、定位及刚度','压簧尺寸情景','仍需检查压缩外径'][j],j?'spring':'force',j===1?b:j===2?accepted:a)
 }else if(i===18){
  const a=list('winding').filter(q=>q[1]===sel('wLength')&&q[3]===sel('wDiam')&&q[2]===sel('wLead')),q=a.find(r=>r[0]===sel('wTemp'))
  plot('408 匝绕组的热态串联电阻','W35-C  /  13 层','虚线为 10 Ω 预算。按 20℃ 每米上限 0.5657 Ω 推算。图中只比较电阻，电阻达标也可能超出直径、接头或温度边界。',levels(a.map(r=>[r[0]+' ℃',+r[5],r===q]),10,'Ω'))
  report('绕线批次复核',[['热态合计',fmt(q[5],4),'Ω'],['余量',fmt(q[6],4),'Ω'],['线间距',fmt(q[4],2),'μm'],['理论限长',fmt(q[7],3),'m']],q[9],
   '漆后上限 0.226 mm。13.72 m 含过渡和引线且附加电阻预算 0.20 Ω。85℃ 为验算边界，不能用于放宽控制温限。',q[9]!=='仅预算内')
  tab('相同线长、端接与漆径 · 七档铜温','winding',a)
 }else if(i===19){
  const a=list('flex'),pair=a.filter(q=>q[0]===sel('flexType')),q=pair[0]
  plot('20 万单等效弯折','单丝直径敏感性','显示 10D 与增大弯径后的假设损伤比。虚线为 0.5，达到即需调整。单丝铜径增加 0.01 mm 也会显著改变结果。',bars(pair.flatMap(r=>[[r[3]+' mm  ·  原 10D',+r[5],fmt(r[5],4)],[r[3]+' mm  ·  R'+r[7]+' 扣除 1 mm',+r[8],fmt(r[8],4)]]),'',.5))
  report(q[0],[['累计弯折',fmt(q[1]/1e4,1),'万次'],['假设单丝',fmt(q[3]),'mm'],['候选弯径',q[7],'mm'],['自由段',q[9],'mm']],'活动线尚未定型','保持至少 10D 的弯曲半径，再为偏差加 1 mm。须同时满足厂商下限和整机扫掠，未计扭转、绞距及磨损耦合。',true)
  tab('活动回环 · 两档单丝','flex')
 }else if(i===20){
  const a=list('bearing'),q=a.find(r=>r[0]===sel('priceBearing'))
  plot('S03 · 四只轴承合计','6900-2RS  /  10 × 22 × 6','虚线为第 25 行 36 元的预估。SS6900-2RS 材质不同，展示值只用于说明换型风险。',bars(a.map((r,n)=>[(q===r?'●  ':'')+['国内目录 · 估算','欧时 · 234-6979','异材 · 不锈钢'][n],+r[3],fmt(r[3])]),'元',36))
  report('采购价与更换条件',[['四只合计',fmt(q[3]),'元'],['中位变化',fmt(q[4]),'元'],['整机试算',fmt(q[5]),'元'],['实物配合','待核']],q[6],'逐只复核内圈、公差、载荷、转速与润滑。S2 直径隙读数 0.002～0.020 mm，测量误差假定 ±0.001 mm。材料和防爬移需厂商确认。',true)
  tab('打开型号页核实规格','market',list('market').filter(r=>r[0].startsWith('B69')),[0,2,3,4,5,7,6])
 }
}
export function loomControls({opt,toggle,data}){
 return toggle('loomMode','走线方案',['L20 和安装位置','仅看线束','原线套入兆龙制动线','改线 · 兆龙 ZL5416031','改线 · 缆普 0026100'])+
 opt('loomFocus','三维定位',[['all','全部线束'],['port','后盖穿线孔'],...data('loom/L20-pass').map(q=>[q[0],q[0]+' · '+q[1]])])+
 toggle('loomTable','数据记录',['扣差后间距','逐路备长与重量','直线与圆弧坐标','原 13 路比较'])
}
export function harnessView(mode,focus,renderer,{data,rows,report,plot,fmt,sel}){
 if(mode>=2){
  const a=data('loom/compare'),b=a.filter(r=>r[0]===(mode===2?'原线':'改线')&&r[1]===(mode===4?'0026100':'ZL5416031'))
  const min=i=>Math.min(...b.map(r=>+r[i]))
  plot('制动线 J11 / J12',renderer+'　·　'+b[0][1],mode===2?'红色原路线与 B01-1 支架干涉。右侧即使不碰，原弯径也不足。':'左侧末端移动至 (94, 323, −23) mm。右侧端点不变。仅为两根固定线的替换对照。',null)
  report(b[0][0]+' · '+b[0][1],[['束径',b[0][3],'mm'],['弯曲半径',b[0][4],'mm'],['实体净距',fmt(min(10)),'mm'],['扣差下界',fmt(min(14)),'mm']],b[0][16],
  '只替换两根制动线，其余线束沿用旧图。扣差后内弯余量 '+fmt(min(15))+' mm。未模拟终端、夹具和活动回环。',mode===2)
  rows('制动线 · 新旧条件对照','loom/compare',[...b,...a.filter(r=>!b.includes(r))])
  return
 }
 const all=data('loom/L20-pass'),j=+sel('loomTable'),key=['L20-pass','L20-cut','L20-segments','other'][j],id=focus==='port'?'J13':focus
 const selected=all.filter(q=>id==='all'||q[0]===id),q=selected.reduce((a,b)=>+a[9]<+b[9]?a:b)
 const v=data('loom/L20-cut').find(r=>r[0]===q[0])
 plot(focus==='port'?'雷达线后盖穿孔':id==='all'?'L20 · 固定线束':id+' · '+q[1],renderer+'　·　437 个姿态',focus==='port'?'金色为护圈候选，内孔 12 mm。面板局部孔心 (−96, 68) mm。':'橙色为电源与动力，紫色为双侧制动，蓝色为信号和辅助。安装位置图只显示相关部件。',null)
 report(id==='all'?'20 路走线验证':q[0]+' · '+q[1],id==='all'?[['姿态记录',all.length*+q[4]],['最小下界',fmt(q[9]),'mm'],['控制线号',q[0]],['最近部件',q[6]]]:[['成束外径',q[2],'mm'],['扣差下界',fmt(q[9]),'mm'],['备料长度',v[9],'mm'],['备料估重',fmt(v[11]),'g']],
 j===3?'原图更换制动线后仍有 5 路余量不足':'L20 固定段按 1 mm 净距筛查',
 '距实体扣 1.6 mm，距线束扣 2.2 mm。仅覆盖已画线段。'+(id==='all'?'整机实体用 431 件和一只候选护圈。':'最近件 '+q[6]+'，最近线 '+q[8]+'。')+'端子、卡扣、活动线仍待核。',j===3)
 rows(['新走线 · 最差净距','备料 · 85℃ 为电阻压力对照','局部坐标 / mm','旧方案仅改制动线 · 13 路'][j],'loom/'+key,data('loom/'+key).filter(r=>j===3||id==='all'||r[0]===id))
}
