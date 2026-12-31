import {mass as p4,design as prior} from './power25.mjs'
import change from './mass26.mjs'
import {Courier as Base,profile25} from './courier25.mjs'
export {parseOrder} from './courier25.mjs'
export const mass=p4+change.delta
export function design(i,k){
 const q=prior(i,k)
 return {...q,fixed:q.fixed+change.delta,sy:q.sy+change.sy,sz:q.sz+change.sz}
}
export const profile26={...profile25,mass,label:'SIM 26 · P5 拼接侧盖'}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function confirmCup(views){
 if(!Array.isArray(views)||views.length!==3||Array.from(views).some(v=>!v||v.key!=='杯'||v.color!==views[0].color||
  !Number.isFinite(v.score)||!(v.score>=.92&&v.score<=1)||!(v.dx>0&&v.dy>0&&v.peak>0)||
  ![v.x,v.y,v.dx,v.dy,v.peak].every(Number.isFinite)||v.rangeVotes<6||!Number.isInteger(v.rangeVotes)))return null
 const median=key=>views.map(v=>v[key]).sort((a,b)=>a-b)[1]
 const fit={...views[2],score:Math.min(...views.map(v=>v.score))}
 for(const k of ['x','y','dx','dy','peak'])fit[k]=median(k)
 if(views.some(v=>distance(v,fit)>.008||Math.abs(v.dx-fit.dx)>.006||Math.abs(v.dy-fit.dy)>.006||Math.abs(v.peak-fit.peak)>.009))return null
 return fit
}
export class Courier extends Base{
 constructor(data,layout,canvas,chassis=profile26){
  super(data,layout,canvas,chassis)
  const j=this.job,r=this.r,verify=j.verify,capture=j.capture
  this.cupChecks=[]
  let samples=[],start=null
  const read=()=>capture.call(j).filter(h=>distance(h,j.measure)<.06)
  j.verify=()=>{
   if(j.key!=='杯'||j.alignedAt==null||Math.abs(Math.atan2(Math.sin(j.pick.pose.a-r.p.a),Math.cos(j.pick.pose.a-r.p.a)))>.002){
    samples=[];start=null;return verify.call(j)
   }
   if(start!==j.alignedAt){start=j.alignedAt;samples=[]}
   j.brake()
   if(samples.length<2){
    if(r.time-start>=.20+.14*samples.length){
     const frame=read()
     samples.push({t:r.time,hit:frame.length===1?frame[0]:null})
    }
    return
   }
   if(r.time-samples[1].t<.13)return
   const frame=read()
   samples.push({t:r.time,hit:frame.length===1?frame[0]:null})
   const fit=confirmCup(samples.map(s=>s.hit))
   this.cupChecks.push({samples,fit})
   samples=[];start=null
   if(!j.busy)return
   if(!fit)return j.finish('杯口三帧复核不一致，已停止抓取')
   // Feed only the fused observation into the unchanged SIM 25 sizing, pose and collision gates.
   j.capture=()=>[fit]
   try{return verify.call(j)}finally{j.capture=capture}
  }
 }
}
