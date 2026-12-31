import {fresh,loadCell,tactile} from './probe32.mjs'
import {Courier as P8,profile29} from './profile29.mjs'
import {mass as P7mass,p7screen} from './profile28.mjs'
import {GuardR6} from './safer24.mjs'
import {referenceP3} from './saferPlus24.mjs'
import {Hand,article,clamp} from './hand30.mjs'
import q from './mass30.mjs'
export {parseOrder} from './profile29.mjs'
export const mass=q.mass
export class GuardP9 extends GuardR6{
 constructor(){
  super()
  Object.assign(this.io,referenceP3,{bodyMass:mass,hotspot:39.64,lockCount:16,lockOK:true,afterDrop:false,thermalAlarm:'',ductOK:true,coverLatched:true,witnessOK:true,service:false,rollersOK:true,treadOK:true,tractionOK:true,padsOK:true,forceOK:true})
 }
 safe(){
  const u=this.io
  if(!Number.isFinite(u.bodyMass)||Math.abs(u.bodyMass-mass)>1e-6)return 'P9 质量不匹配'
  if(u.rollersOK!==true||u.treadOK!==true||u.tractionOK!==true)return 'P9 履带待复核'
  if(u.padsOK!==true||u.forceOK!==true)return 'P9 指垫或力反馈缺失'
  // The P7 inspection record checks installed capacity. Live contact limits are checked separately.
  return super.safe()||p7screen({...u,bodyMass:P7mass}).replace('P7','P9')
 }
}
export const profile30={...profile29,guard:GuardP9,mass,label:'SIM 30 · P9 柔性夹持',torque:(a,s,m)=>profile29.torque(a,s,m+q.wrist)}
export class Base32 extends P8{
 constructor(data,layout,canvas,chassis=profile30){
  super(data,layout,canvas,chassis)
  const h=this,j=this.job,r=this.r,start=j.start,set=j.set,update=j.update
  const reset=()=>{h.pick32=fresh();h.hand=null;h.inject='';h.gripLog=[];h.gripStatus='等待近距测量';h.blocked='';h.best=Infinity;h.validated=false;h.released=false;h.lastVelocity=0;h.wait=0;h.retried=false}
  reset()
  j.start=function(...args){reset();return start.apply(this,args)}
  const trip=msg=>{
   h.blocked=h.gripStatus=msg
   r.armGuard.trip(msg);r.lock=true;r.stop('夹爪联锁 · '+msg)
  }
  // A completely occluded cup can be re-observed once from a different reachable dock.
  // Partial or contradictory detections still fail the existing three-frame gate.
  const finish=j.finish
  j.finish=function(msg,...args){
   const last=h.cupChecks.at(-1)
   if(msg==='杯口三帧复核不一致，已停止抓取'&&!h.retried&&this.busy&&this.step==='check'&&
    !this.carrying&&!r.lock&&!r.slam?.lost&&!r.sensor25.fault&&r.sensor25.valid>=100&&
    this.pick&&this.rejectedDocks.length<3&&last?.samples.length===3&&last.samples.every(s=>s.hit===null)){
    h.retried=true
    return this.retryDock('未取得唯一杯口观测')
   }
   return finish.call(this,msg,...args)
  }
  const phase=(step,label)=>{
   j.step=step;j.phase=label;j.elapsed=0;h.pick32.step=label;r.log(label)
  }
  const supportedStop=reason=>{
   if(j.carrying||!j.target?.supported)return trip(reason)
   h.pick32.stop=reason
   phase('unseat','支承卸力 · '+reason)
  }
  j.set=function(step){
   const m=h.pick32
   if(step==='close'&&this.key==='样'&&!m.contact){
    if(!m.fit||!this.target?.supported)return trip('缺少稳定支承或尺寸')
    m.tries=1
    return phase('gauge','低速探触 · 第 1 次')
   }
   if(step==='close'){
    const custom=this.key==='样'?m.fit:null
    const key=custom?.family||(this.key==='杯'?'cup':'box')
    const w=custom?m.contact:68+62*this.grip
    if(!Number.isFinite(w)||!this.target)return trip('物品测量缺失')
    const o=custom?article(key,{w,d:custom.dy*1000,h:custom.peak*1000,mu:chassis.padMu,g:93,max:1.85}):
     article(key,{w,d:key==='box'?(w>90?68:104):76,mu:chassis.padMu,g:this.target.body.mass()*1000})
    if(custom)m.read=loadCell(this.target.body)
    const hand=h.hand=new Hand(o)
    if(hand.fault)return trip(hand.fault)
    this.grip=clamp((hand.gap-66)/62,0,1)
    h.gripStatus='接近 · '+o.name
   }
   if(step==='open')h.gripStatus='到达放置高度，卸力'
   if(step==='raise'){h.released=true;h.gripStatus='已释放'}
   return set.call(this,step)
  }
  j.update=function(robot,dt){
   const hand=h.hand,a=r.arms[this.arm],close=this.step==='close',held=this.carrying
   const m=h.pick32,blind=this.key==='样',step=this.step,t=this.target
   if(blind&&['gauge','retry','unseat'].includes(step)){
    this.elapsed+=dt;this.brake()
    if(this.elapsed>17)return trip('探触超时')
    if(r.armGuard.io.forceOK!==true||h.inject==='lost')return trip('测力反馈丢失')
    const span=66+62*a.gap
    if(step==='unseat'){
     a.open=1
     if(a.gap===1){h.hand=null;h.gripStatus=m.stop;this.finish(m.stop)}
     return
    }
    if(step==='retry'){
     a.open=(Math.min(128,m.width+6)-66)/62
     if(a.gap===a.open)phase('gauge','低速探触 · 第 2 次')
     return
    }
    const simulatedMiss=h.fault32==='miss'&&m.tries===1||h.fault32==='double'
    const goal=clamp(m.width+(simulatedMiss?2:m.tries===1?-3.6:-4.2),66,128)
    a.open=(goal-66)/62
    m.gap=span
    if(t.contacts===2&&t.supported){
     if(Math.abs(span-m.width)>4.2)return supportedStop('接触与视觉宽度不一致')
     m.contact=tactile(r.physics,this.arm,t,span)
     if(!m.contact||Math.abs(m.contact-m.width)>4.2)return supportedStop('指尖距离与光学测宽不一致')
     a.open=a.gap
     this.set('close')
    }else if(a.gap===a.open){
     if(!t.supported||t.held||m.tries>=2||t.contacts!==0)return supportedStop('未取得可靠双指接触，退出')
     m.tries++;phase('retry','空夹 · 重开后减小目标指距')
    }
    return
   }
   if(hand&&(close||held)){
    const v=r.physics.velocity
    const acc=clamp((v-h.lastVelocity)/dt,-3,3)
    h.lastVelocity=v
    const gap=66+62*a.gap
    hand.tick(dt,{external:gap,held,acc:Math.hypot(9.81,acc),side:v*r.physics.base.angvel().y,inject:h.inject,
      preview:held&&(blind||hand.o.key==='soft'||Math.abs(acc)>.55||r.yielding),reading:r.armGuard.io.forceOK})
    if(hand.fault)return trip(hand.fault)
    if(close&&a.gap===this.grip){
     if(!this.target?.held||this.target.contacts!==2)return trip('未取得双指物理接触')
     if(!hand.settled){
      h.gripStatus='双指稳力复核'
      if((h.wait=(h.wait||0)+dt)>.34)return trip('稳力超时')
      return
     }
     if(blind&&!m.verified){
      if(!t.supported)return trip('估重阶段支承丢失')
      const scale=m.scale
      this.phase=h.gripStatus=scale.zero.length<8?'腕部调零':'弹性预加载 · 估重'
      scale.tick(m.read(scale.mm,scale.ramp.length+scale.zero.length,h.fault32==='cell'))
      if(!scale.done)return
      if(scale.reason)return supportedStop(scale.reason)
      const next=new Hand(article(hand.o.key,{...hand.o,g:scale.upper}))
      if(next.fault)return supportedStop('保守限力不足，拒绝搬运')
      // Keep the verified preload; raise the target only if the upper mass estimate requires it.
      hand.o=next.o;hand.rest=Math.max(hand.rest,next.rest)
      m.verified=true;m.startY=t.body.translation().y
      r.log('估重 '+scale.estimate.toFixed(1)+' g · 上界 '+scale.upper.toFixed(1)+' g')
     }
     h.validated=true;h.wait=0
    }
    if(held){
     if(!h.validated||!this.target?.held||this.target.contacts!==2)return trip('配送中失去双指接触')
     h.best=Math.min(h.best,hand.margin)
     h.gripStatus=hand.raise?'加减速增力':'双指保压'
     a.open=clamp((hand.command-66)/62,0,1)
    }
    if(close||held)h.gripLog.push([r.time,this.step,this.arm,gap,...hand.sensed,hand.target,hand.margin,hand.slip,+hand.raise,this.target?.contacts||0])
   }
   const result=update.call(this,robot,dt)
   if(blind&&this.step==='lift'&&m.verified&&!m.proved&&!r.lock){
    a.extension=this.stroke-.003
    this.phase='试抬 3 mm · 检查支承与滑移'
    if(a.slide<=a.extension+.00001){
     const delta=t.body.translation().y-m.startY
     m.delta=delta
     if(t.supported||!(delta>.0015&&delta<.005)||t.contacts!==2)return trip('试抬高度或接触异常')
     m.proved=true;m.delta=delta;this.phase='提起物品'
     r.log('试抬通过 · '+(delta*1000).toFixed(2)+' mm')
    }
   }
   return result
  }
 }
 command(text,walker=true){
  if(this.blocked&&text.includes('授权'))return this.r.log('夹爪故障，需复检并重置场景')
  return super.command(text,walker)
 }
 csv(){
  const base=super.csv().split('\r\n')
  const map=new Map(this.gripLog.map(row=>[row[0].toFixed(5),row.slice(2,10)]))
  return base.map((line,i)=>line+','+(i?(map.get(Number(line.split(',')[0]).toFixed(5))||Array(8).fill('')).join(','):'arm,gap_mm,finger1_N,finger2_N,goal_N,margin_N,slip_mm,boost')).join('\r\n')
 }
}
