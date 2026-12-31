import {tags,txt,rect} from './chart24.mjs'
export function returnControls({opt,toggle,data}){
 const choices=i=>[...new Set(data('loom/return/summary').map(r=>r[i]))]
 return opt('rxGround','接地假设',choices(0))+opt('rxFault','回线状态',choices(1),'A回线断')+
 opt('rxLoad','回灌电流 / A',['11','4'])+toggle('rxData','检查记录',['当前接线','三类接线对比','离线分极测量','读数界限','共模电容复核','基线针脚','接收器候选','门槛端点'])
}
export function showReturn({sel,data,fmt,rows,report,plot}){
 const pick=+sel('rxData'),k=sel('rxGround'),fault=sel('rxFault'),I=sel('rxLoad')
 const base='loom/return/',all=data(base+'test'),q=all.find(r=>r[1]===k&&r[2]===fault&&r[4]===I&&r[3]==='1'&&r[5]==='1')
 const g=data(base+'summary').find(r=>r[0]===k&&r[1]===fault)
 const current=data(base+'screen').find(r=>r[0]===q[0])
 const bad='#a34a19',dark='#163e44',good='#056859',gray='#688483'
 const v=(a,b)=>+(a===0?q[9+b]:q[17+b]),aPeak=Math.max(v(0,1),v(1,1))
 const water=(x,y,w,color,style=false)=>'<path stroke="'+color+'" fill="none" stroke-width="4" d="M'+x+' '+y+'h'+w+'"'+(style?' stroke-dasharray="7 6"':'')+'/>'
 let s=txt(28,42,k+'　/　'+fault,21,dark,'start',700)+txt(690,42,I+' A  ·  5 ms  /  一般线参',15,gray,'end')
 for(let i=0;i<2;i++){
  const y=66+i*151,name=i?'B':'A',bond=k==='双端并地'||k==='A侧误跨接'&&i===0
  const broken=fault==='双负线断'||fault===name+'回线断',res=fault===name+'回线增阻',c=broken||res?bad:good
  const ink=bond?bad:gray
  s+=rect(28,y,96,120,'#e3eae9',9)+txt(76,y+41,name+' 路',17,dark,'middle',700)
  s+=txt(76,y+78,'PG '+(v(i,7)?'高':'低'),16,v(i,7)&&+q[26]?bad:dark,'middle',700)
  s+=txt(148,y+24,(i?'J18':'J08')+' 主负回线',14,c,'start',650)
  s+=water(124,y+38,218,c)+water(384,y+38,184,c)
  if(broken)s+='<path d="M342 '+(y+38)+' l36 -23" fill="none" stroke="'+bad+'" stroke-width="4"/>'
  else s+=water(342,y+38,42,c,res)
  s+=txt(544,y+24,fmt(v(i,0),3)+' A',16,c,'end',650)
  s+=txt(148,y+85,(i?'J20':'J19')+' 诊断参考',14,ink,'start',650)
  s+=water(124,y+99,220,ink)+water(344,y+99,224,ink,!bond)
  s+=txt(544,y+85,fmt(v(i,1),4)+' A',16,ink,'end',650)
  s+=rect(568,y,124,120,bond?'#f7e2ce':'#dcece7',9)
  s+=txt(630,y+44,'主回路',14,dark,'middle',650)+txt(630,y+89,bond?'另接全局地':'隔离输入侧',15,bond?bad:good,'middle',700)
 }
 s+=txt(28,384,'各路径按绝对峰值标注，发生时刻可能不同。虚线表示隔离或增阻。',15,gray)
 plot('XR24 回线故障','T7 + L20  /  144 组','图示为 1 µs 步长、一般线参下的假设路径。PG 只表示供电判断。分侧隔离仍不能识别所有接触电阻变化。',tags(s))
 report('诊断线是否分担回流',[['诊断地峰值',fmt(aPeak,4),'A'],['母线最高',fmt(q[6],3),'V'],['双 PG 持续高',+q[25]?'是':'否'],['同组故障仍高',g[9]+' / '+g[2]]],
  +q[26]?'故障下仍显示双路供电，锁停复核':+q[6]>=14.8?'达到锁停电压，禁止动作':k==='分侧隔离'&&fault==='完整'?'仅作正常对照，实物待测':'存在异常或接线风险',
  '离线分极读数筛查 · '+current[11]+'。离线测量用假定值，不能发现运行中新故障。实际监测器尚未装板，任何结果均无执行许可。',true)
 const items=['test','summary','screen','window','variation','pins','market','threshold'],id=pick===6?'loom/market':base+items[pick]
 const tab=data(id).filter(r=>pick===0||pick===2?r[1]===k&&r[2]===fault:pick===1?r[1]===fault:pick===6?r[0].startsWith('RX'):true)
 rows(['同一布局与故障 · 8 组','同一故障 · 对比布局','四极独立检查 · 线束断开假设','静态读数窗口 · 研究假设','20 / 40 / 1000 pF · 11 A','16 针 · 两路分开','未计入主表的接收端试配','16 组分压偏差与附加误差'][pick],id,tab,pick===0?[0,4,5,6,10,18,25,26,3,9,17,12,20,13,21,8,27]:pick===6?[0,3,4,5,7,6]:null)
}
