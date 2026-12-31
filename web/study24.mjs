import {returnControls,showReturn} from './return24.mjs'
import {extraFields as trialFields,moreStudies,moreLinks,trialControls,showTrial,rear7} from './trial24.mjs'
export const extraFields={...trialFields,rxGround:[16],rxFault:[16],rxLoad:[16],rxData:[16],t8View:[17],t9Case:[18],t9View:[18]}
import back from './sim24/back.mjs'
import back6 from './sim24/back6.mjs'
import {chart,bars,tags,txt,rect} from './chart24.mjs'

export const studies=['母线与驱动电压','双路泄放电流','预充压差','分级门限试配','低门压功率管','滤波对照','试验板背面','电容故障','试验件国内渠道','T6 边界复核',...moreStudies,'回线故障与漏报','T8 双路监测','T9 就地耗能']
export const studyLinks={tune:3,mos:4,filters:5,back:6,capfault:7,parts:8,stable:9,...moreLinks,returns:16,t8:17,t9:18}
export const studyURL=mode=>Object.keys(studyLinks).find(k=>studyLinks[k]===+mode)||'power'
export function studyControls({opt,toggle,data}){
 return toggle('t9Case','双负线开路 · 11 A',['3 µs','加快响应','细步复核','30 µs','支路开路','负载增阻'])+
 toggle('t9View','回放数据',['母线电压','支路电流','峰值对比'])+
 toggle('t8View','诊断试验',['静止前检','回灌报警','途中增阻','监测失效','步长复核','逐网表峰值'])+toggle('studyDetail','对照表',['组合初筛','静态公差','91 组瞬态','六个位号'])+
 opt('devicePack','电池电压 / V',['9.6','12.6'])+opt('deviceAmp','回灌 / A',['11','4'])+
 toggle('filterItem','对照条件',['82 mΩ · 4 A','18 mΩ · 4 A','82 mΩ · 11 A','18 mΩ · 11 A','步长加密 · 4 A'])+
 toggle('filterView','图表',['支路开通次数','星点电压'])+
 opt('backId','试验版',['T6','T5','T7'])+
 opt('failCap','电容位号',Array.from({length:16},(_,i)=>'C'+(9+i)))+
 opt('failType','故障模拟',[['S','单颗短路'],['O','单颗开路'],['2S','同一串双短路'],['2O','两串各有一颗开路']],'S')+
 opt('failI','回灌 / A',['11','4'])+
 opt('powerParts','装配范围',['T6','T7','T5 与候选','对照资料'])+
 toggle('powerGroup','边界与故障',['试验总览','11 A 独立偏差','元件漂移','寄生电容','原工况复算','B 路反馈扫描'])+trialControls({opt,toggle,data})+returnControls({opt,toggle,data})
}

export function showStudy(mode,context){
 const {d,data,sel,fmt,plot,rows,report}=context
 if(mode===18)return showT9(context)
 if(mode===17)return showT8(context)
 if(mode===16)return showReturn(context)
 if(mode>=10)return showTrial(mode,context)
 const item=(name,key)=>data(name+'/test').find(row=>row[0]===key)
 const waveform=(key,label)=>[label,d.graphs[key].map(t=>[t[0],t[1]])]
 const hits=t=>Math.max(+t[21],+t[22])
 const high=(values,j)=>Math.max(...values.map(q=>+q[j]))
 if(mode===3){
  const a=item('tune','T0_p11'),b=item('tune','T4_p11'),g=data('tune/design').at(-1)
  plot('门限调整前后 · 星点电压','11 A    /    10 ms','T0 沿用原阻值，扩大温漂和偏流假设。T4 的静态级差为 B 路最低接通电压减 A 路最高接通电压。',
   chart([waveform(a[0],'原阻值 T0'),waveform(b[0],'试配 T4')],{xu:'时间 / ms',yu:'电压 / V',level:14.8,base:12.2}))
  report('双路门限对照',[['T0 峰值',fmt(a[11],3),'V'],['T4 峰值',fmt(b[11],3),'V'],['最小级差',fmt(g[7],1),'mV'],['T4 剩余',fmt(g[13],1),'mV']],
   'T4 仍出现密集开关','单改 B 路可能颠倒先后次序。T4 降低了峰值，但在 4 A 高串阻反例中开通 5,231 次。继续查看“滤波对照”。',true)
  const ix=+sel('studyDetail')
  rows(['五组门限 · 仅试算','各支路独立计算 1,024 个端点','T0 至 T4 · 含失效反例','T4 分压与回差电阻'][ix],
       ['tune/design','tune/bounds','tune/test','tune/parts'][ix])
 }else if(mode===4){
  const pack=sel('devicePack'),amp=sel('deviceAmp')
  const a=['F','M','L'].map(key=>item('damping','fet'+key+Math.round(+pack*10)+'_'+amp))
  plot('功率管导通损耗估计',pack+' V   /   '+amp+' A','按支路电流平方积分与假设电阻计算，含续流时段。未计开关损耗，不代表结温或安全工作区。',
   bars(a.map(t=>[t[35]+'   ·   '+t[58],+t[43]]),'mJ'))
  report('门压与导通损耗',[['控制最低',fmt(Math.min(...a.map(q=>+q[27])),2),'V'],['原管筛查',a[0][38],'V'],['美佳音',a[1][38],'V'],['英飞凌',a[2][38],'V']],
   a[0][58]==='门压待核'?'原管低门压需复核':'三种器件分别核对',
   '读数为开通过程中的控制电源。美佳音按 N 沟道数据表建模，网页文字有冲突。三管均未核实实物脚径、批次、动态损耗和温升。',true)
  rows('T5 条件对照 · 仅当前选择','damping/test',a,[35,5,1,11,27,38,37,43,45,46,58,0])
 }else if(mode===5){
  const stage=+sel('filterItem'),prefix=['82_4','18_4','82_11','18_11','quarter'][stage]
  const bare=item('damping','bare_'+prefix),damped=item('damping','both_'+prefix)
  const t6=item('stable','T6_both_'+prefix)
  const rr=[bare,damped,t6],nm=['无滤波','T5 三颗','T6 矩阵']
  const wave=+sel('filterView')===1
  const spikes=rr.map(hits)
  const sub='同一比较器和功率管模型。次数取 A、B 两路中较多的一路，按完整自适应步长统计。'
  const body=wave?chart(rr.map((q,j)=>waveform(q[0],nm[j])),{xu:'时间 / ms',yu:'星点电压 / V',base:12.3,level:14.8}):
   bars(rr.map((q,j)=>[nm[j]+'   ·   '+fmt(q[11],3)+' V',spikes[j]]),'次')
  plot(wave?'滤波前后电压':'开关动作次数',bare[36]+' mΩ   /   '+bare[1]+' A   /   '+bare[6]+' µs',sub,body)
  report('滤波效果',[['无滤波',spikes[0],'次'],['T5',spikes[1],'次'],['T6',spikes[2],'次'],['T6 峰值',fmt(t6[11],3),'V']],
   '2 ms 短脉冲 · 并列复算','T5 在另一组漂移试验中有四例短脉冲。T6 增加 B 路反馈，四个位置分别采用两串并联。删减焊点会改变故障表现。',true)
  rows('同一输入的三组对照','damping/test',rr,[0,1,2,6,36,11,21,22,46,57,58])
 }else if(mode===6){
  if(sel('backId')==='T7')return rear7(context)
  const old=sel('backId')==='T5',group=old?'damping':'stable'
  const check=data(group+'/kicad')[0]
  plot('背面局部 · 与正面左右相反',old?'T5   /   3 颗':'T6   /   16 颗','基于 KiCad 坐标绘制。圆环是通孔，方形焊盘是新增背面电容。位号图注仅用于核对。',old?back:back6,true)
  report((old?'T5':'T6')+' 试验板',[['电气脚',check[2]],['ERC / DRC',check[4]+' / '+check[5]],['断线及差异',+check[6]+ +check[7]],['反例检出','2 / 2']],
    '独立 KiCad 工程 · 未批准生产','试验版保持通孔位置不变，背面新增器件须核托盘净空、焊接、返修与寄生耦合。未计入原三板结论或主预算。',true)
  if(old)rows('T5 装配候选','damping/parts',data('damping/parts').filter(q=>q[0].includes('T5')))
  else rows('T6 背面位置 · 坐标单位 mm','stable/pads')
 }else if(mode===7){
  const q=sel('failType'),multi=q.length===2,id=+sel('failCap').slice(1),c=9+Math.floor((id-9)/4)*4
  const name=multi?'T6_pair'+c+q[1]:'T6_C'+id+q+'_'+sel('failI')
  const row=item('stable',name),trip=+row[11]>=14.8
  const panel=data('stable/test').filter(a=>a[59]===row[59]&&a[61]===row[61]&&a[1]===row[1])
  const pairs=[['星点',7],['A 支路',8],['B 支路',9],['驱动端',10]]
  plot('故障下的峰值电压',row[1]+' A   /   '+row[2]+' ms   /   '+row[61],multi?'按所选电容所在的四颗同值组注入固定双故障。具体失效位号见右侧。':'每次仅注入一颗故障。模型按 0.1 Ω 模拟短路，开路移除电容，保留数值泄放通路。',
   bars(pairs.map(([n,j])=>[n,+row[j],fmt(row[j],3)]),'V',14.8))
  report('失效后停用',[['故障位号',row[60]],['最大峰值',fmt(row[11],3),'V'],['短脉冲',row[46],'次'],['锁停线',trip?'达到':'未到']],
   row[61]+' · '+(trip?'超过锁停线':'仍须停用检查'),
   '已知故障由试验脚本标注。真实电路能否自动识别仍需验证。电压低于界值也不能恢复运动。',true)
  rows('同类故障工况','stable/test',panel,[60,61,1,2,11,21,22,46,58,64,0])
 }else if(mode===8){
  const scope=sel('powerParts'),name=scope==='T7'?'triple/parts':scope==='T6'?'stable/parts':scope==='对照资料'?'stable/references':'damping/parts',p=data(name)
  if(name==='stable/references'){
   plot('模型依据','原厂与料号资料','表内链接可核对原始额定条件。',tags(p.map((q,j)=>txt(28,55+58*j,q[0],16,'#0a665b','start',700)+txt(255,55+58*j,q[1],15)).join('')))
   report('器件资料',[['参考资料',p.length,'份'],['试验版',4,'种']],'仅供仿真','行为开关保留统一阈值。极限值、脉冲曲线、温漂和安装需要分别复核。',true)
  }else{
   const used=p.filter(r=>r[0].includes(scope.slice(0,2)))
   plot('试验版用料数量',scope,'只列相对原板发生变化或重新指定具体型号的位号。下表可直接打开境内商品页。',bars(['06','10','12'].map((k,j)=>[['分压及滤波','功率管','储能电容'][j],used.filter(r=>r[7]===k).reduce((v,r)=>v+ +r[2],0)]),'件'))
   report('国内型号入口',[['装板型号',used.length,'种'],['核对位号',used.reduce((v,r)=>v+ +r[2],0)],['备选或待核',p.length-used.length],['已下单',0]],'库存和最小订量待核','通过国内渠道选型。与第 06、10、12 项重叠，实际只计算净差额。替代件须重新验证。',true)
  }
  rows(scope+' · 采购前核对',name,p,name==='stable/references'?null:[1,3,4,5,2,9,6,8,7,10,0,11,12])
 }else if(mode===9){
  const gp=+sel('powerGroup'),group=['','独立偏差','元件漂移','寄生耦合','基线重放','反馈试配'][gp]
  const t=data('stable/test'),a=t.filter(r=>r[59]===group),b=t.filter(r=>r[59]==='独立偏差'),cc=data('stable/cases')
  if(!gp){
   plot('试验范围 · 310 组','T6  /  ngspice','故障注入、过载、试配和正常工况分开统计。下表“仅本工况内”不包含故障组。',bars(cc.map(q=>[q[0],q[1]]),'组'))
   report('T6 边界复核',[['独立偏差',b.length,'组'],['最高峰值',fmt(high(b,11),3),'V'],['单颗故障',t.filter(r=>r[59]==='单故障').length,'组'],['双故障',t.filter(r=>r[59]==='双故障').length,'组']],
    '过载、失联和双故障仍会越界','48 组偏差试验为 11 A、10 ms。独立切断、故障诊断、开关热与器件安全工作区仍待验证。',true)
   rows('T6 按试验类型汇总','stable/cases')
  }else{
   const source=gp===4?a.filter(r=>!r[0].includes('isolated_drive')):a
   plot(group+' · 母线各点最高值','T6   /   '+a.length+' 组',gp===4?'图中剔除失去保护的理想电流源发散反例。原始数据仍在下表。':'每点代表一个离散工况。按试验顺序排列，不表示时间演化。',
     chart([['各点最大值',source.map((r,j)=>[j+1,+r[11]])]],{mode:'dot',base:12,level:14.8,yu:'电压 / V',xu:'工况序号'}))
   report(group,[['图中峰值',fmt(high(source,11),3),'V'],['达到锁停线',a.filter(r=>+r[11]>=14.8).length],['短脉冲工况',a.filter(r=>+r[46]).length],['输入超窗',a.filter(r=>r[58].includes('输入超')).length]],
    '试验结果仅限当前假设','检查完整序列。滤波试配扫描仅用于选择，板上 B 路反馈为 15 pF。理想源发散不能解释为实物耐压。',true)
   rows(group+' · 全部工况','stable/test',a,[0,1,2,5,11,46,58,64,36,51,52,53,54,55,62,63])
  }
 }
}

function showT8({sel,data,fmt,rows,report,plot}){
 const i=+sel('t8View'),get=k=>data('loom/t8/'+k),tests=get('test'),gain=get('gain'),blind=get('blind')
 if(!gain.length){plot('T8 诊断回放','尚未汇总','等待网表复算',tags(''));report('计算中',[],'请勿接电','当前为仿真。',true);return rows('回线对照','loom/return/summary')}
 const sum=(a,k)=>a.reduce((t,r)=>t+Number(r[k]),0)
 const sub=tests.filter(r=>r[1]===['P','R','M'][i]&&+r[8]===1)
 const F=tests.filter(r=>r[1]!=='P'&&+r[8]===1&&r[11]!=='')
 const risk=F.filter(r=>!r[15]||+r[15]>=+r[11])
 const groups=gain.filter(x=>x[0]!=='完整'&&(+x[1]===0||+x[1]===100))
 const key=['gain','summary','active','blind','steps','test'][i]
 const failed=blind.filter(q=>q[5]==='0')
 if(i===0||i===3){
  const a=i===0?['A诊断地短接','B诊断地短接','A主正增阻','A远端钳地'].map(f=>groups.find(r=>r[0]===f)):
   [...new Set(blind.map(r=>r[3]))].map(k=>[k,0,blind.filter(r=>r[3]===k).length,failed.filter(r=>r[3]===k).length])
  plot(i?'测量通道也会发生故障':'停机前检增加两组压差读数',i?'每种 120 次注入　/　图示未报次数':'图示原方案漏检数　/　每类 6 组',i?'断线无值、归零、常数和正饱和均在采样后注入。静止差分无法辨认所有冻结读数。':'在两路测试脉冲前后读数。叠加正线 ±18 mV 与 2% 比例误差、诊断地 ±3 mV 的 16 个端点。',bars(a.map(r=>[r[0],i?+r[3]:+r[2]-r[3]]),'次'))
  report('T8B 虚拟差分观测',[['主要故障',sum(groups,2),'组'],['原拦截',sum(groups,3),'组'],['联合全报',sum(groups,4),'组'],['通道故障未报',failed.length+' / '+blind.length]],'监测存在盲区，禁止据此放行','主故障统计剔除小增阻扫描与正常组。独立读数为理想高阻探头，未建差分前端、开关隔离和自检硬线。',true)
 }else{
  const a=i===4?get('steps'):i===5?tests:sub
  const b=i===4?a.map((r,n)=>[n+1,+r[4]]):a.map((r,n)=>[n+1,+r[10]])
  plot(i===4?'时间步加密的峰值变化':'回灌过程的最高电压',i===4?'1 µs 与 0.25 µs':'星点、驱动与两路局部电源取最大值','运行报警检查 4 种相位、3 种错时和 3 组误差。仅记录读数，不改变能量通路。',chart([[i===4?'峰值差':'最高电压',b]],{xu:'网表序号',yu:i===4?'差值 / mV':'电压 / V',level:i===4?0:14.8}))
  report('T8 回灌与保护边界',[['网表',tests.length],['运行越界',F.length],['未能全提前',risk.length],['全局最高',fmt(Math.max(...tests.map(x=>+x[10])),3),'V']],'检测与耗能必须分别验证','越界统计采用运行和途中增阻的原步长样本。即使报警早于 14.8 V，也未验证执行延迟和剩余吸能能力。',true)
 }
 const t=get(key)
 rows('T8 · '+['压差检出','回灌分类','途中增阻','观测线故障','步长一致性','峰值记录'][i],'loom/t8/'+key,i===1?t.filter(x=>x[0]==='故障已存在'):i===2?t.filter(x=>x[0].startsWith('T8_M_')):t)
}
function showT9({sel,data,fmt,rows,report,plot}){
 const mode=+sel('t9Case'),i=+sel('t9View'),root='loom/t9/',detail=root+'results',all=data(detail)
 const trials=all.filter(r=>r[1]==='T8_R_05_1_126_11_000_100')
 const branch='HFQLOW'[mode],r=trials.find(r=>r[2]===branch)
 const trace=root+r[0]+'-trace',labels=['3 µs · 基准组','1 µs · 低阻','加密至 0.25 µs','30 µs · 迟缓','就地支路开路','1.55 Ω · 增阻']
 const t=data(trace),k=i===1?2:1
 const col=i===1?'电感电流 / A':'星点电压 / V'
 if(i===2){
  plot('同一双断输入的六种结果','14.8 V　/　项目筛查线','前两项的触发电压、滤波、电感及负载同时变化。30 µs 仅更改检测滤波常数。',bars(trials.map((q,n)=>[labels[n],+q[10],fmt(q[10],3)]),'V',14.8))
 }else{
  const u=t.filter(x=>+x[0]>=1.48&&+x[0]<1.9)
  plot('回灌开始后的响应',labels[mode]+'　/　双负线开路','展示约 0.4 ms 的峰谷抽样。完整样本用于统计，图示波形不可用于读开关频率。',chart([[col,u.map(x=>[+x[0],+x[k]])]],{xu:'时间 / ms',yu:col,...(i?{}:{level:14.8})}))
 }
 report('T9 独立耗能支路',[['原峰值',fmt(r[9],3),'V'],['新峰值',fmt(r[10],3),'V'],['开关峰流',fmt(r[13],2),'A'],['电阻吸能',fmt(r[16],3),'J']],
   +r[10]>=14.8?'该组越过 14.8 V，禁止放行':'仅此工况低于 14.8 V，未定型',
   '在星点增加独立迟滞开关和负载，未依赖主控报警。供电与检测为理想行为模型，未核器件脉冲能力、短路、散热与布线。器件未计入 P3 重量和报价。',true)
 rows(i===2?'T9 全部网表对照':'T9 峰谷记录',i===2?detail:trace)
}