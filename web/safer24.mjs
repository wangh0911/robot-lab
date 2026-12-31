// 24D-R6 is a software-only upgrade. No I/O. R6 is the 6 mm/s return profile.
import {profileD24} from './profileD24.mjs'
import {FixtureD} from './proofD24.mjs'
import {Courier as Base} from './courier24.mjs'
export {parseOrder} from './courier24.mjs'

export const referenceR6=Object.freeze({
 slack:.121,absorberK:8000,absorberD:18,entryEarliestMs:.61,entryLatestMs:10.42,gearSlackMm:.051,
  lostProof:true,shockProof:true,earlyProof:true,brakeProof:true,returnQualified:true,
  // No benefit from an active latch is used to estimate the drop.
})
export class GuardR6 extends FixtureD{
 constructor(){super();Object.assign(this.io,referenceR6)}
 safe(){
  const e=super.safe();if(e)return e
  const t=this.io
  if(['lostProof','shockProof','earlyProof','brakeProof','returnQualified'].some(k=>t[k]!==true))return 'R6 失电复核凭据缺失'
  if(t.wristMmSec< -6.00000001)return 'R6 收腕速度超界'
  if(t.slack>.14)return 'R6 放绳空程过大'
  const w={absorberK:[7000,9000],absorberD:[12,24],entryEarliestMs:[.55,10.613],entryLatestMs:[.55,10.613],
   gearSlackMm:[.025,.060]}
  for(const [k,[lo,hi]] of Object.entries(w))
   if(!Number.isFinite(t[k])||t[k]<lo||t[k]>hi)return 'R6 缓冲、齿隙或回位越界'
  if(t.entryEarliestMs>t.entryLatestMs)return 'R6 回位区间颠倒'
  return ''
 }
 step(arms,dt){
  if(!this.fault&&this.lastPose&&Array.isArray(arms)&&arms.length===2){
    if(arms.some((a,i)=>a&&this.lastPose[i].slide-a.slide>.006000001*this.lastPose[i].dt))return this.trip('R6 实际收腕超速')
  }
  return super.step(arms,dt)
 }
}
export const profileR6={...profileD24,variant:'R6',label:'24D-R6 · 收腕限速与锚端缓冲',guard:GuardR6,returnSpeed:.006}
// Only measured progress along the two slower strokes may extend an
// authorised time budget. Stopping or waiting never earns extra time.
export class R6Clock{
 constructor(){this.reset(null)}
 reset(start){
   this.start=start;this.credit=0;this.length=0;this.last=null;this.still=0
 }
 tick(job,r,dt){
   const {timeoutStart:start,step,arm}=job
   if(this.start!==start)this.reset(start)
   if(!Number.isFinite(start)||!Number.isFinite(r.time)||r.time<start||
     !Number.isFinite(dt)||dt<=0||dt>.05)return 'R6 计时异常，已停车'
   const motion=step==='lift'||step==='raise',a=r.arms[arm]
   if(motion&&!job.paused){
    if(!a||!Number.isFinite(a.slide)||a.slide<0||a.slide>.218001)return 'R6 收腕反馈异常，已停车'
    if(this.last&&step===this.last.step&&arm===this.last.arm){
      const delta=this.last.slide-a.slide
      if(delta>profileR6.returnSpeed*dt+1e-8||delta< -1e-8)return 'R6 收腕增量异常，已停车'
      this.still=delta<1e-7&&a.slide>1e-6?this.still+dt:0
      if(this.still>=1)return 'R6 收腕停滞，已停车'
      this.length=Math.min(.436,this.length+Math.max(0,delta))
      this.credit=Math.min(47,this.length*(1/profileR6.returnSpeed-1/profileR6.wristSpeed))
    }else this.still=0
    this.last={step,arm,slide:a.slide}
   }else{this.last=null;this.still=0}
   if(!job.paused&&r.time-start>Math.min(307,260+this.credit))return '配送超时，已停车'
   return ''
 }
}
export function configureR6(robot,job){
 const original=robot.control
 // Each room owns its profile. The rate follows measured direction, including a manual retraction.
 robot.chassis={...robot.chassis}
 robot.control=function(dt){
  const raising=this.arms.some(a=>a.slide>a.extension)
  this.chassis.wristSpeed=raising?profileR6.returnSpeed:profileR6.wristSpeed
  return original.call(this,dt)
 }
 if(!job)return
 const normal=job.update,clock=job.r6Clock=new R6Clock()
 job.update=function(r,dt){
  const e=clock.tick(this,r,dt)
  if(e)return r.stop(e)
  if(this.step!=='lift'&&this.step!=='raise'){
    const start=this.timeoutStart
    this.timeoutStart=start+clock.credit
    try{return normal.call(this,r,dt)}finally{this.timeoutStart=start}
  }
  const t=this.target,a=r.arms[this.arm]
  if(!a||!t)return r.stop('收腕反馈缺失，已停车')
  this.height=Math.max(this.height,t.body.translation().y)
  this.elapsed+=dt
  if(this.carrying&&!t.held)return this.finish('夹持丢失，已停止配送')
  if(this.elapsed>40)return this.finish('R6 收腕超时，已停止配送')
  if(r.run)return
  a.extension=0
  if(a.slide!==0)return
  if(this.step==='raise')return this.set('back')
  if(t.body.translation().y<.19)return this.finish('提起失败，任务结束')
  return this.transport()
 }
}
export class Courier extends Base{
 constructor(data,layout,canvas,chassis){
  super(data,layout,canvas,chassis)
  if(chassis?.variant==='R6')configureR6(this.r,this.job)
 }
}
