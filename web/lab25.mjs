import data from './table25.mjs'
import {viewer} from './view25.mjs'
import {mass} from './power25.mjs'
import {link} from './control25.mjs'
const $=id=>document.getElementById(id),view=viewer($('model'))
const fmt=(x,d=2)=>Number(x).toFixed(d),v=id=>$(id).value
const names=['整机概览','履带与减速器','双臂与夹爪','视觉配送','算力与通信','续航与散热','境内选型','物料核价','塑料件']
const tabs=['main','drive','arm','vision','compute','power','parts','cost','plastics']
let sheet=[]
const sets=k=>data[k].slice(1)
function table(title,head,rows){
 sheet=[head,...rows];$('subtitle').textContent=title+' · '+rows.length+' 项'
 const el=$('records');el.replaceChildren()
 for(const [n,row] of sheet.entries()){
  const tr=el.insertRow()
  for(const x of row){
   const t=document.createElement(n?'td':'th')
   tr.append(t)
   if(/^https:\/\//.test(x)){
    const a=document.createElement('a');a.href=x;a.textContent='查看 ↗';a.target='_blank';a.rel='noreferrer';t.append(a)
   }else{t.textContent=x??'—';if(String(x).length>18)t.className='wide'}
  }
 }
 el.parentElement.scrollTop=el.parentElement.scrollLeft=0
}
function controls(list){
 $('opts').replaceChildren()
 for(const [id,title,options] of list){
  const l=document.createElement('label'),s=document.createElement('select')
  l.textContent=title;s.id=id
  for(const o of options)s.add(Array.isArray(o)?new Option(o[1],o[0]):new Option(o,o))
  l.append(s);$('opts').append(l);s.onchange=refresh
 }
}
function info(title,stats,note,warn){
 $('topic').textContent=title;$('stats').replaceChildren()
 for(const [label,value] of stats){const e=document.createElement('div'),s=document.createElement('strong')
  e.textContent=label;s.textContent=value;e.append(s);$('stats').append(e)}
 $('note').textContent=note;$('warn').textContent=warn
}
let page=0
function refresh(){
 if(page===0){
  info('P4 · 650 mm 双履带平台',[['含电池空载',fmt(mass,3)+' kg'],['带载 150 g',fmt(mass+.15,3)+' kg'],['按耗估算','¥ '+data.cost[2][2]],['中阻续航预估',Math.round(sets('energy').find(r=>r[0]==='中阻'&&r[1]==='83'&&r[2]==='3'&&r[3]==='1'&&r[4]==='0.11')[11])+' 分钟']],
  '双履带和双肩共用 FIT0185，保留 60∶1 蜗杆、独立制动和止跌。主控与视觉分开，双孔头壳容纳彩色与深度模组。下方可切换三维分组。',
  '样机未放行。新增头部总成按 46 g 预留，各组都到上限时整机只余 5 g。高噪声下有 1 单杯子落点越界。')
  table('本轮复核',['项目','结果','决策'],[
   ['底盘','384 组刚体测试','选 131∶1，门槛目标 30 mm'],['机械臂','卷扬 210∶1，夹爪 298∶1','保持原防坠联锁，单肩 ≤0.35°/s'],['视觉','常规 8/8，高噪声 3/4','丢失深度时拒绝启动'],['主控','ESP32-S3 + MaixCAM','禁止视觉板直接驱动电机'],['电池','57.72 Wh 情景','按 96 单原始负载记录推演，非实测'],['阻断','电机连续工况、热、失电防坠','复核传动、视觉配准和供电后再评审']])
 }else if(page===1){
  const all=sets('track').filter(r=>r[3]===v('g')&&r[5]==='step'&&r[6]===v('step'))
  const score=id=>all.filter(r=>r[0]===id&&r[7]==='1').length+' / 12'
  info('越障对照 · 同一履带与载荷',[['90∶1 · FIT0403',score('FIT0403')],['131∶1 · FIT0185',score('FIT0185')],['共同限流','1.95 A'],['轴端上限','0.88 N·m']],
   '每款组合 3 档带速、2 档余电和 2 档力矩系数。下表可看全部坡道、制动与转向结果。','堵转参数仅用于建立电机模型。10° 坡叠加 0.35 m/s² 加速需 0.951 N·m，超过设定上限。')
  table('履带物理测试',data.track[0],v('filter')==='all'?sets('track'):all)
 }else if(page===2){
  const w=sets('wrist').filter(r=>r[2]===v('bus')&&r[3]===v('eta'))
  const [a,b]=[w.find(x=>x[0]==='卷扬'&&x[1]==='210'),w.find(x=>x[0]==='夹爪'&&x[1]==='298')]
  info('卷扬与夹爪独立减速',[['卷扬余量',fmt(a[8])+' mN·m'],['夹爪余量',fmt(b[8])+' mN·m'],['低位转速 · 卷扬',fmt(a[5])+' rpm'],['低位转速 · 夹爪',fmt(b[5])+' rpm']],
  '按 0.6 V 线损、额定速度下偏 10% 比较。卷扬需 80 rpm，夹爪需 60 rpm 且保留 10 mN·m。双肩坐实才可单腕运动。',
  a[9]==='1'&&b[9]==='1'?'试配在模型内。仅收腕到位才允许单肩运动，仍须验证失电与断绳。':'该组合未满足速度或力矩要求。禁止按此参数启动。')
  const shoulder=v('part')==='s'
  table(shoulder?'肩部角度扫描':'卷扬及夹爪',data[shoulder?'shoulder':'wrist'][0],shoulder?sets('shoulder'):w)
 }else if(page===3){
  const rows=data[v('mode')],ok=rows.filter(x=>x.success),moving=rows.filter(x=>x.dist>0)
  info('彩色轮廓与深度融合',[['配送完成',ok.length+' / '+rows.length],['最差落点',moving.length?fmt(Math.max(...rows.map(x=>x.error)))+' mm':'未移动'],['底盘接触',rows.reduce((n,x)=>n+x.contacts,0)],['物理行程',fmt(rows.reduce((n,x)=>n+x.dist,0))+' m']],
  '虚拟相机仅取 100 × 100 视场内的深度样本。原卷积分类器识别杯与盒，彩色轮廓和近距测距用于估计尺寸。点击右上角可亲自授权配送。',
  '测试假定双镜头已配准。高扰动杯子偏差超过 20 mm，保留失败。已加入启动深度检查。')
  table('独立场景复跑',['口令','初始盒角','用时 s','采集帧','间距 mm','偏差 mm','结果'],rows.map(x=>[x.order,(x.i<4?0:x.i<8?12:-12)+'°',x.t,x.frames,x.gap==null?'—':fmt(x.gap),x.error==null?'—':fmt(x.error),x.state]))
 }else if(page===4){
  const a=link(+v('baud'),+v('hz'),+v('ms'))
  info('ESP32-S3 + SG2002',[['深度帧传输',fmt(a.tx)+' ms'],['端到端假设',fmt(a.latency)+' ms'],['线速占用',fmt(100*a.load,1)+'%'],['筛查',a.ok?'条件内':'拒绝']],
   'A010 向视觉板提供深度。视觉板只回传 48 字节观测摘要，S3 独立检查授权和联锁。下表为 10 秒调度模型。','不超过 90% 链路占用和 200 ms 帧龄。板端推理耗时为假设，未部署实机。GPIO43/44 与调试串口互斥。')
  table('控制任务期限',data.cpu[0],sets('cpu'))
 }else if(page===5){
  const a=sets('energy').find(x=>x[0]===v('load')&&x[1]==='83'&&x[2]===v('extra')&&x[3]===v('cap')&&x[4]==='0.11')
  info('按 P3 的 96 单负载推演',[['均功率',fmt(a[6])+' W'],['估计覆盖',fmt(a[11],1)+' 分钟'],['能量可覆盖',a[10]+' 整单'],['力矩或电流风险',a[8]+' 个时段']],
   '回路按 0.11 Ω，电池标称 57.72 Wh，残余 20% 或电压联锁先到即停止。下表为头部一阶热模型。',
   '越界时段按整条记录筛查，含礼让制动。续航是能量推演，不能保证完成对应订单。')
  table('头部热敏感性',data.heat[0],sets('heat').filter(x=>x[0]===v('extra')))
 }else if(page===8){
  const h=sets('head').find(r=>r[0]===v('wall')),base=sets('head').find(r=>+r[0]===.65)
  const delta=+h[1]-base[1],headMass=+h[3]+Number(v('moduleMass'))-46
  const full=mass+.150+(headMass-base[3])/1000
  const parts=sets('materials').map(r=>[...r.slice(0,5),fmt(r[0]==='H05'?h[1]:r[5],3),...r.slice(6)])
  info('塑料件与头壳壁厚试算',[['头壳相对原版增减',(delta>0?'+':'')+fmt(delta)+' g'],['头部组余量',fmt(206-headMass)+' g'],['头部组合计',fmt(headMass)+' g'],['带载 150 g',fmt(full,3)+' kg']],
   '三维显示 0.65 mm 基准几何。试算按各壁厚的 CAD 净体积更新 H05 质量。下表 21 件已计入整机，模组重量单独计入头部组。',
   (headMass>206?'超出头部组 206 g 限额，须重新分配或减重。':'头部组重量在估算限额内。')+'薄壳刚度、温升和固定点仍待验证。保留金属车架、承力轴与防坠机构。')
  table('塑料件清单 · 头壳 '+v('wall')+' mm',data.materials[0],parts)
 }else{
  const key=page===6?'channels':'bom'
  info('国内供货与替代条件',[['物料行数',sets('bom').length],['按耗工作值','¥ '+data.cost[2][2]],['较 P3 增加','¥ '+fmt(data.cost[2][2]-data.cost[1][2])],['沿用起订情景','¥ '+data.cost[3][2]]],
   '国产优先，进口件须有境内渠道。电机与减速箱按成套件计价，主板和相机按替换计价。原来的整包、起订差额需重新核算。','页面和目录只代表采购线索。新增感知、配套与加工费用均为预留。没有下单。')
  table(names[page],data[key][0],sets(key))
 }
}
function init(){
 page=Math.max(0,tabs.indexOf(location.hash.slice(1)))
 ;[...$('tabs').children].forEach((b,i)=>b.classList.toggle('on',page===i))
 $('tag').textContent='SIM 25　 /　 0'+(page+1);$('title').textContent=names[page]+'　·　3D'
 controls([[],[['g','载荷 / g',[150,0]],['step','门槛 / mm',[30,25,20,35]],['filter','结果表',[['subset','当前门槛'],['all','全部 384 组']]]],
 [['bus','母线 / V',[10.5,10.2,11.1,12.6]],['eta','卷筒效率',[.55,.65,.75]],['part','结果表',[['w','腕部和夹爪'],['s','肩部独立试算']]]],
 [['mode','视觉情景',[['normal','常规'],['stress','高扰动'],['blind','深度全失']]]],
 [['baud','A010 串口速率',[921600,460800,115200]],['hz','每秒帧数',[8,5,10,15]],['ms','推理和处理 / ms',[45,20,90,140]]],
 [['load','行走阻力',['中阻','低阻','高阻']],['cap','容量剩余比例',[1,.8,.65]],['extra','新增功率 / W',[3,1.5,5]]],[],[],[['wall','ABS 头壳壁厚 / mm',[.65,.6,.7,.8]],['moduleMass','视觉总成预留 / g',[46,40,50,55,60]]]][page])
 view([0,3,4,1,2,0,0,0,5][page]);refresh()
}
names.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>location.hash=tabs[i];$('tabs').append(b)})
$('save').onclick=()=>{
 const csv=sheet.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download='SIM25-'+tabs[page]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
if(new URLSearchParams(location.search).has('cpu'))for(const el of document.querySelectorAll('a[href$=".html"],a[href*="home24.html"]')){
 const u=new URL(el.href);u.searchParams.set('cpu','1');el.href=u
}
window.onhashchange=init;init()