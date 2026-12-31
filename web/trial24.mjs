// Offline experiments only. Classification never grants actuator permission.
import {bars,chart,tags,txt,rect} from './chart24.mjs'
import back7 from './sim24/back7.mjs'

export const moreStudies=['诊断可见性','四路采样回放','T7 双故障复演','T7 逐位故障','T7 背面与装配','T7 试验记录']
export const moreLinks={observer:10,signals:11,triple:12,bank:13,rear7:14,study7:15}
export const extraFields={
 diagType:[10],diagV:[10],diagRate:[10],traceCap:[11],traceDt:[11],phaseId:[11],pairMode:[12],
 firstC:[13],secondC:[13],fault1:[13],fault2:[13],load7:[13],rearMode:[14],subset7:[15]}
const types=[['S','短路'],['O','开路']]
const nums=Array.from({length:36},(_,i)=>'C'+(i+9))
const order7=['试验总览','双故障复演','三级失效反例','单故障','双故障','独立偏差','元件漂移','寄生耦合','叠加偏差故障','功率管对照','基线重放']
export function trialControls({opt,toggle,data}){
 const log=data('observer/cases').filter(q=>q[3]).map(q=>[q[0],q[3]+' '+q[4]+' · '+q[1]+' A'])
 return opt('diagType','故障类别',['单故障','双故障'])+opt('diagRate','采样周期 / µs',['1000','100','10','2'])+
  opt('diagV','假设信号门限 / V',['1.05','1.25','1.45'],'1.25')+
  opt('traceCap','注入位置',log,'T6_C24S_4')+opt('traceDt','采样周期 / µs',['1000','100'])+
  opt('phaseId','起始相位',Array.from({length:16},(_,i)=>[String(i),i+' / 16']),'0')+
  toggle('pairMode','对照内容',['星点电压','同串双短路','两串分别断路','三处失效'])+
  opt('firstC','第一处',nums)+opt('fault1','第一处故障',types,'S')+
  opt('secondC','第二处',['无',...nums],'C10')+opt('fault2','第二处故障',types,'S')+
  toggle('load7','5 ms 回灌',['11 A · 满电','4 A · 满电','11 A · 叠加偏差'])+
  toggle('rearMode','装配复核',['底视图','间距投影','放置偏差','元件与焊盘依据'])+
  opt('subset7','试验组',order7)
}

// In this model only, series positions in one string and strings in one
// filter are interchangeable. Do not identify A, B or two distinct nets.
export function signature7(faults){
 if(faults.length<1||faults.length>2||new Set(faults.map(r=>r[0])).size!==faults.length)throw RangeError('需要一个或两个不同位号')
 const groups=Array.from({length:4},()=>['','',''])
 for(const [name,bad]of faults){
  const n=nums.indexOf(name)
  if(n<0||!['S','O'].includes(bad))throw RangeError('故障设置无效')
  groups[Math.floor(n/9)][Math.floor(n/3)%3]+=bad
 }
 return groups.map((lanes,j)=>{
  const q=lanes.filter(Boolean).map(f=>[...f].sort().join('')).sort()
  return q.length?j+':'+q.join(','):''
 }).filter(Boolean).join('|')
}
export function resolve7(source,faults,load){
 const sig=signature7(faults)
 if(!['0','1','2'].includes(String(load)))throw RangeError('负载无效')
 const cat=+load===2?'叠加偏差故障':faults.length===2?'双故障':'单故障'
 const matches=source.filter(r=>r[65]===sig&&r[59]===cat&&+r[1]===(+load===1?4:11))
 if(matches.length!==1)throw Error('缺少唯一对应的试验结果')
 return matches[0]
}

function binaryFigure(q){
 const n=q[4].length,w=548/n
 let html=txt(25,39,'同一起点的四路二值读数',19,'#1b4c4b','start',700)+txt(694,39,q[6]==='1'?'所有采样相同':'有读数不同',16,q[6]==='1'?'#ab4d22':'#247276','end',700)
 for(let i=0;i<2;i++){
  const base=78+i*150
  html+=txt(24,base,i?'故障注入':'健康对照',16,'#315351','start',650)
  for(let bit=0;bit<4;bit++){
   const y=base+9+23*bit
   html+=txt(60,y+15,['PG A','PG B','ACT A','ACT B'][bit],13)
   for(let j=0;j<n;j++){
    const high=(parseInt(q[i+4][j],16)>>bit)&1
    const change=(parseInt(q[4][j],16)^parseInt(q[5][j],16))&(1<<bit)
    html+=rect(119+j*w,y,w-1.3,19,change&&i?'#cd7226':high?'#147f75':'#dde7e6',2)
   }
  }
 }
 html+=txt(119,359,'采样 1',12)+txt(665,359,'采样 '+n,12,'#426864','end')
 for(const [i,[c,t]] of [['#147f75','高电平'],['#dde7e6','低电平'],['#cd7226','与健康对照不同']].entries()){
  html+=rect(120+155*i,376,19,14,c,2)+txt(148+155*i,389,t,13)
 }
 return tags(html)
}

export function showTrial(mode,{data,d,sel,fmt,plot,rows,report}){
 if(mode===10){
  const name=sel('diagType'),dt=sel('diagRate'),v=sel('diagV')
  const a=data('observer/summary').filter(r=>r[0]===name&&r[1]===v)
  const r=a.find(r=>r[2]===dt)
  plot('四路信号完全相同的次数',name+'   /   '+v+' V','每种故障试 16 个采样起点。只对照同一初相、同一脉冲下的两路 ACT 与两路 PG，星点电压单独统计。',
   bars(a.map(q=>[q[2]+' µs 采样一次',q[6],q[6]+' / '+q[4]]),'次'))
  report(dt+' µs 采样',[['完全相同',r[6]+' / '+r[4]],['整组相同',r[7]+' / '+r[3]],['统计超窗',r[9],'次'],['星点超限',r[10],'次']],
   '不能依据四路信号放行','17 组健康样本提供每个工况的统计窗口。波形不同也可能源于正常漂移。数值为模型对比次数，不能代表实际检出率。',true)
  const list=data('observer/compare').filter(a=>a[5]===v&&a[6]===dt&&a[3].includes(' ')===(name==='双故障'))
  rows('诊断漏看对照 · 仅信号假设','observer/compare',list,[3,4,1,2,9,10,8,11,14,15,12,13,0,5,6,7])
 }else if(mode===11){
  const name=sel('traceCap'),dt=sel('traceDt')
  const list=data('observer/frames').filter(a=>a[0]===name&&a[1]===dt),q=list[+sel('phaseId')]
  const t=data('observer/cases').find(a=>a[0]===name)
  plot('诊断信号逐点比较',t[1]+' A   /   '+t[2]+' ms','假设 1.25 V 高阻接收。每次十六进制读数从低位到高位为 PG A、PG B、ACT A、ACT B。只在采样时刻比较。',binaryFigure(q))
  report(t[3]+' '+t[4],[['采样间隔',dt,'µs'],['第一点偏移',+q[3]*+dt/16,'µs'],['相同起点',list.filter(a=>a[6]==='1').length+' / 16'],['星点采样峰',fmt(q[7],3),'V']],
   q[6]==='1'?'本次采样无法区分':'有差异，仍需停用核查','同位置可换起点看漏读。显示的是独立试验接收器假设，未连接主控，也不能自动授权任何动作。',true)
  rows('各采样相位与逐点读数','observer/frames',list,[3,4,5,6,7,0,1,2])
 }else return showSeven(mode,{data,d,sel,fmt,plot,rows,report})
}

export function rear7({data,plot,report,rows}){
 const q=data('triple/kicad')[0]
 plot('T7 背面局部 · 与正面左右相反','36 颗   /   0603','根据焊盘与 B.Cu 铜路生成。位号为图注。T7、T6 的同一编号可能属于不同支路。',back7,true)
 report('T7 试验板',[['电气脚',q[2]],['ERC / DRC',q[4]+' / '+q[5]],['断线及差异',+q[6]+ +q[7]],['反例检出','2 / 2']],
  '独立 KiCad 工程 · 未批准生产','新增 36 颗电容，比 T6 多 40 个焊点。最小装配外框间距仅 0.04 mm。手工返修、间隙、背面绝缘与批次工艺待核。',true)
 rows('T7 背面位置 · 坐标单位 mm','triple/pads')
}

function showSeven(mode,ctx){
 const {data,d,sel,fmt,plot,rows,report}=ctx
 if(mode!==14&&!d['triple/test']){
  plot('T7 工况复核中','等待整批完成','仿真尚未写入完整结果，现可查看装配图与 T6 复核。',back7,true)
  report('尚无整批记录',[],'等待试验完成','缺少完整结果时不显示结论。',true)
  rows('T7 背面位置','triple/pads')
  return
 }
 const trials=d['triple/test']?.slice(1)||[]
 const high=(a,i)=>Math.max(...a.map(r=>+r[i]))
 if(mode===12){
  const p=+sel('pairMode'),a=data('triple/pairs')
  const top=a.filter(q=>q[1]==='同串双短路'),h=trials.filter(q=>q[59]==='三级失效反例')
  if(!p){
   const wave=(key,name)=>[name,d.graphs[key].map(q=>[q[0],q[1]])]
   plot('A 路对地 · 同串两处短路','11 A   /   4 ms','以 A 路 C9、C10 短路比较两块板的星点波形。虚线为 14.8 V 锁停线。各测点峰值见下表。',
     chart([wave('T6_pair9S','T6 两串'),wave('T7_match0S','T7 三串')],{base:12,level:14.8,yu:'电压 / V',xu:'时间 / ms'}))
  }else if(p===3){
   plot('故障继续累积的结果','11 A   /   4 ms','每个滤波组分别注入同一串三颗短路或三条支路各开路一颗。电源、反馈和传感器的共因失效还需独立处理。',
    bars(h.map(r=>[r[60]+'  '+r[61].split(' ')[0],r[11],fmt(r[11],3)]),'V',14.8))
   report('三级失效反例',[['试验数',h.length],['最高峰',fmt(high(h,11),3),'V'],['达到锁停线',h.filter(r=>+r[11]>=14.8).length],['故障停用',h.length]],
    '三颗短路仍可超过 17 V','本工况揭示失效边界。不能假定故障互相独立，污染或桥连可能一次影响整个滤波组。',true)
   rows('T7 三处故障 · 超界对照','triple/test',h,[60,61,1,2,11,46,58,64,0])
   return
  }else{
   const a0=a.filter(r=>r[1]===(p===1?'同串双短路':'两串各一处开路'))
   plot('T6 与 T7 的峰值对比','11 A   /   4 ms','每个位置对应同种故障。即使峰值低于锁停线，仍须检查输入窗口和开关行为。',
    bars(a0.flatMap(r=>[['T6 '+r[0],r[4],fmt(r[4],3)],['T7 '+r[0],r[5],fmt(r[5],3)]]),'V',14.8))
  }
  report('双故障配对试验',[['T6 双短路峰',fmt(high(top,4),3),'V'],['T7 双短路峰',fmt(high(top,5),3),'V'],['成对对比',a.length,'组'],['额外焊点',40]],
   '故障后仍须停用','每组由两串每串两颗增至三串每串三颗。未补偿的线路耦合、桥连与伪健康读数仍可能同时影响多路。',true)
  rows('同一脉冲下的八组对比','triple/pairs',p===0?a:a.filter(r=>r[1]===(p===1?'同串双短路':'两串各一处开路')))
 }else if(mode===13){
  const f=[[sel('firstC'),sel('fault1')]]
  if(sel('secondC')!=='无')f.push([sel('secondC'),sel('fault2')])
  const r=resolve7(trials,f,sel('load7'))
  const a=trials.filter(k=>k[65]===r[65]&&['单故障','双故障','叠加偏差故障'].includes(k[59]))
  const names=f.map(([k,x])=>k+' '+(x==='S'?'短路':'开路'))
  plot(names.join(' · '),r[1]+' A   /   '+r[2]+' ms','同一滤波组内的相同元件和无中间支路的串联器件按等效关系归类。表内保留实际仿真的代表位号。',bars(['星点','A 支路','B 支路','驱动端'].map((n,i)=>[n,r[7+i],fmt(r[7+i],3)]),'V',14.8))
  report('T7 逐位比对',[['代表位号',r[60]],['组内组合',r[63]],['全局峰值',fmt(r[11],3),'V'],['短脉冲',r[46],'次']],
   r[58]==='仅本工况内'?'波形未告警 · 故障停用':r[58],(+sel('load7')===2?'9.6 V 偏差组合，附加 8 pF 耦合。':'12.6 V，82 mΩ 对照。')+' 等效关系不含中间节点耦合、批次差异和损伤扩散。故障标识来自注入记录。',true)
  rows('所选等效类 · 三个工况','triple/test',a,[0,1,5,60,61,11,46,58,64,63,65,62])
 }else if(mode===14){
  const p=+sel('rearMode')
  if(!p)return rear7(ctx)
  const a=data('triple/nominal'),b=data('triple/placement'),r=b.find(r=>+r[0]===.1&&+r[1]===3)
  if(p===2){
   const seq=b.filter(a=>+a[1]===3)
   plot('中心偏差对本体间距的影响','3° 旋转包络','按最差尺寸和相向贴偏估算本体之间的剩余投影间距。0 表示投影重叠或接触。线为情景间插值。',
    chart([['本体间距',seq.map(r=>[+r[0],+r[4]])],['通孔间距',seq.map(r=>[+r[0],+r[5]])]],{base:0,xu:'中心偏差 / mm',yu:'净空 / mm',level:.2}))
  }else plot('背面间距投影','0603   /   1608 公制','圆角焊盘用外包矩形保守近似。装配外框间隙与器件本体间隙分开查看。',bars(a.map(r=>[r[0],r[1],fmt(r[1],3)]),'mm'))
  report('T7 背面工艺',[['外框间隙',fmt(a[2][1],3),'mm'],['到通孔',fmt(a[1][1],3),'mm'],['带偏差本体',fmt(r[4],3),'mm'],['工况数',b.length]],
   '焊接与返修未放行','带偏差一项按每轴 ±0.1 mm、±3° 试算。0.2 mm 是本轮筛查值。借用一种料号的封装包络，实际厚度、焊料与通孔引脚另核。',true)
  rows(['','背面投影下界','最差放置偏差 · 敏感性','外形和焊盘参考'][p],'triple/'+['','nominal','placement','references'][p])
 }else if(mode===15){
  const group=sel('subset7'),summ=data('triple/summary')
  if(group===order7[0]){
   plot('实际求解的代表工况','T7   /   ngspice','36 个位置的单、双开短路共有 2,592 种组合。等值模型可归为 56 类。表中组合数与实际求解数分列。',bars(summ.map(q=>[q[0],q[1]]),'组'))
   report('T7 试验记录',[['仿真记录',trials.length],['单故障组合',72],['双故障组合','2,520'],['等效类',56]],
    '故障工况不允许运行','告警统计覆盖电压、短脉冲和输入窗口等。三级失效、驱动孤岛与过载均保留。未知失效不能靠本表排除。',true)
   rows('T7 按试验组汇总','triple/summary')
  }else{
   const a=trials.filter(r=>r[59]===group),s=a.filter(r=>!r[0].includes('isolated_drive'))
   plot(group+' · 电压最高点',a.length+' 组','图示按试验顺序排列，不表示时间。理想电流源驱动孤岛的数值发散仅保留在表中。',chart([['工况峰值',s.map((r,j)=>[j+1,+r[11]])]],{mode:'dot',base:12,level:14.8,yu:'电压 / V',xu:'工况序号'}))
   report(group,[['图中峰值',fmt(high(s,11),3),'V'],['达到锁停线',a.filter(r=>+r[11]>=14.8).length],['短脉冲工况',a.filter(r=>+r[46]).length],['波形告警',a.filter(r=>r[58]!=='仅本工况内').length]],
    '仅用于设计复核','低于电压上限仍需复核开关、工作窗、器件发热和诊断能力。已知故障按停用处理。',true)
   rows(group+' · 实际求解记录','triple/test',a,[0,1,2,5,11,46,58,64,60,61,63,65,36,51,52,53,54,55,62])
  }
 }
}
