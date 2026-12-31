import {cooling} from '../../web/cooling28.mjs'
import {states,expression,Gesture} from '../../web/express28.mjs'
import {nominal,Service} from '../../web/service28.mjs'
import {Courier,GuardP7,p7screen} from '../../web/profile28.mjs'
import sample from '../../web/example13.mjs'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
function save(k,h,a){writeFileSync('docs/SIM28/'+k+'.csv','\ufeff'+h+'\n'+a.map(r=>r.join(',')).join('\n')+'\n')}
let heat=[],trace=[]
for(const env of [25,35,40])for(const power of [14.5,19.1])for(const level of [0,.5,.85,.97,1])for(const duct of [false,true]){
 const t=cooling({ambient:env,watts:power,block:level,fan:level!==1,duct})
 const series=[]
 let at=null
 // Continue forcing heat after interlock for a counterfactual open-loop bound.
 for(let i=1;i<=28800;i++){
  t.advance(1)
  if(t.alarm&&!at)at=i
  if(i===1||i%60===0)series.push([i,+t.hot.toFixed(2)])
 }
 const r=[env,power,level*100,duct?'导流':'对照',t.cfm.toFixed(2),t.air.toFixed(2),t.hot.toFixed(2),t.energy.toFixed(2),at??'',t.alarm||'未触发']
 trace.push(series);heat.push(r)
}
save('thermal','环境℃,热源W,堵塞%,结构,稳态CFM,舱温℃,热点℃,风扇Wh,首报s,联锁',heat)
writeFileSync('web/trace28.mjs','export default '+JSON.stringify(trace))
const pose=[]
for(const key of Object.keys(states)){
 const g=new Gesture()
 let pan=0,tilt=0,speed=0,acc=0,b=0
 for(let i=0;i<2400;i++){
  const vp=g.vp,vt=g.vt
  const p=g.advance(key,i*.01,.01)
  pan=Math.max(pan,Math.abs(p.pan));tilt=Math.max(tilt,Math.abs(p.tilt))
  speed=Math.max(speed,Math.abs(g.vp),Math.abs(g.vt))
  acc=Math.max(acc,Math.abs(g.vp-vp)*100,Math.abs(g.vt-vt)*100)
  assert.ok(p.lights.every(x=>x>=0&&x<=1))
  b+=p.shape==="oval"&&p.eye<.18?1:0
 }
 pose.push([states[key][0],states[key][1],pan.toFixed(2),tilt.toFixed(2),speed.toFixed(2),acc.toFixed(2),b])
}
save('motion','状态,灯语,最大偏航度,最大俯仰度,最大度每秒,最大度每秒²,闭眼采样',pose)
const fault=[]
for(const [key,bad]of Object.entries({fan:'风扇',block:'堵塞',coverLatched:'后盖',lockCount:'固定数',witnessOK:'防松标记',afterDrop:'跌落',service:'检修',ductOK:'风道'})){
 const h=new Courier(sample,'日常')
 h.command('授权把杯子送到书房',true);h.step()
 assert.ok(h.busy)
 if(key==='fan')h.thermal.fan=false
 else if(key==='block')h.thermal.block=.99
 else h.r.armGuard.io[key]=({afterDrop:true,service:true,lockCount:15})[key]??false
 let n=0
 while(h.busy&&n<300){h.step();n++}
 fault.push([bad,n/50,+!h.busy,h.thermal.alarm||h.r.armGuard.fault])
 assert.ok(!h.busy&&h.r.armGuard.fault)
}
save('fault','模拟故障,拦停秒,任务中止,原因',fault)
const repair=[]
for(const [key,bad]of Object.entries({stopped:false,supported:false,permit:true,isolated:false,discharged:false,tether:false,fanStopped:false,captive:3,unplugged:false,seal:false,plug:false,duct:false,latched:false,witness:false,locks:15,cfm:.4,temp:60})){
 const s=new Service()
 while(!s.complete&&s.advance({...nominal,[key]:bad})){}
 assert.ok(!s.complete&&s.fault)
 repair.push([key,s.index+1,s.fault])
}
save('service','异常项,阻断步骤,检查',repair)
