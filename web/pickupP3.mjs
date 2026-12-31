// P3.1 uses the selected pad assumption in the contact engine and a
// progress-bounded jaw timer. Negative P3.0 traces remain reproducible.
// Simulated sensors only. No override of the existing mission timeout.
import {Courier as Original,profileP3 as trial} from './saferPlus24.mjs'
export {parseOrder} from './saferPlus24.mjs'

export const profileP3={...trial,padMu:.50,label:'24D-P3 · 配合检查与行程计时'}
export class JawWatch{
 constructor(){this.clear()}
 clear(){this.step=null;this.time=0;this.dead=0;this.length=0;this.cap=0}
 tick(step,current,target,dt,start){
  if(step!=='close'&&step!=='open'){this.clear();return ''}
  if(!Number.isFinite(start)||![current,target].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||
    !Number.isFinite(dt)||dt<=0||dt>.05)return '指距或时钟读数无效'
  const sign=step==='close'?-1:1
  if(step!==this.step||start!==this.start){
   this.clear()
   this.start=start;this.step=step;this.last=current;this.target=target
   this.cap=Math.min(16,Math.abs(current-target)/profileP3.jawRate+.42)
  }else{
   if(Math.abs(target-this.target)>1e-8)return '夹爪目标跳变'
   const change=sign*(current-this.last)
   if(change< -1e-7||change>profileP3.jawRate*this.lastDt+1e-7)return '夹爪反向或增量异常'
   this.dead=change<1e-7&&Math.abs(target-current)>1e-6?this.dead+dt:0
   if(this.dead>=.30-1e-9)return '夹爪开合停滞'
   this.length+=Math.max(0,change)
  }
  if((target-current)*sign< -1e-7)return '夹爪超过目标'
  this.last=current;this.lastDt=dt;this.time+=dt
  if(this.time>this.cap+1e-8)return '超出行程计时'
  return ''
 }
 get offset(){
  // Charge only observed motion at 60 rpm instead of the previous 80.
  return Math.min(3.875,this.length*(1/profileP3.jawRate-60*31/(80*2)))
 }
}
export function watchJaw(job){
 const watch=job.jawWatch=new JawWatch(), normal=job.update
 job.update=function(r,dt){
  const step=this.step,moving=step==='close'||step==='open'
  const err=watch.tick(step,r.arms[this.arm]?.gap,step==='open'?1:this.grip,dt,this.timeoutStart)
  if(err)return r.stop(err+'，已停车')
  if(!moving)return normal.call(this,r,dt)
  const credit=watch.offset
  this.elapsed-=credit
  try{return normal.call(this,r,dt)}finally{
   if(this.step===step)this.elapsed+=credit
  }
 }
}
export class Courier extends Original{
 constructor(data,layout,canvas,chassis){
   super(data,layout,canvas,chassis)
   if(chassis?.variant==='P3')watchJaw(this.job)
 }
}
