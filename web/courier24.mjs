import { Courier as Original } from './courier14.mjs'
import { mech as M } from './spec15.mjs'
import { clearance, dist, plan, clamp } from './sim.mjs'
import { REST, REACH, SIDE } from './physics.mjs'
import { cargo } from './loads.mjs'
import { rectangle24, validBox24, agree24 } from './box24.mjs'
import { profile24 } from './profile24.mjs'
export { pads, layouts, parseOrder } from './courier14.mjs'

const deg=Math.PI/180
// Applied only to SIM 24 and only to the box. The old Courier remains replayable.
export function verifyBox() {
  const r=this.r,base=this.pick.pose.a
  const err=Math.atan2(Math.sin(base-r.p.a),Math.cos(base-r.p.a))
  if(Math.abs(err)>.002){
    r.right=clamp(err*.55,-.18,.18)
    r.left=-r.right
    this.alignedAt=null
    this.frame24=null
    return
  }
  this.brake()
  this.alignedAt??=r.time
  const sight=this.frame24?.hit??this.measure
  const bearing=Math.atan2(sight.y-r.p.y,sight.x-r.p.x)-r.p.a
  r.pan=clamp(Math.atan2(Math.sin(bearing),Math.cos(bearing))/deg+(this.frame24?2:0),-95,95)
  r.tilt=-41
  if(r.time-this.alignedAt<.35||this.frame24&&r.time-this.frame24.t<.20)return
  const hits=this.capture().filter(h=>dist(h,this.measure)<.06)
  if(!this.busy)return
  const hit=hits[0],ref=cargo.盒
  if(hits.length!==1||!validBox24(hit,ref)) {
    this.rejected24=hit
    return this.finish('盒子近距尺寸、倾角或可见面不足，已停止抓取')
  }
  if(!this.frame24) {
    this.frame24={hit,t:r.time}
    return
  }
  if(!agree24(this.frame24.hit,hit,ref))return this.finish('两次测量不一致，已停止抓取')
  const b=hit.measured,first=this.frame24.hit.measured
  const skew=(first.angle+b.angle)/2
  const angle=base+(Math.abs(skew)>.75*deg?skew:0)
  const u=Math.cos(angle),v=Math.sin(angle),s=this.arm?-SIDE:SIDE
  const x=(b.x+first.x)/2,y=(b.y+first.y)/2
  const pose={x:x-REACH*u+s*v,y:y-REACH*v-s*u,a:angle}
  const pre={x:pose.x-.24*u,y:pose.y-.24*v}
  const free=this.free
  this.frame24=null
  if([pose,pre,{x:(pose.x+pre.x)/2,y:(pose.y+pre.y)/2}].some(p=>!(clearance(p,free)>.52)))
    return this.retryDock('转角后抓取净空不足')
  const result=plan(r.p,pose,free)
  if(result.path.length!==2)return this.retryDock('精确靠近路线已受阻')
  const width=(Math.abs(Math.cos(base))>.5)!==b.turned?ref.d:ref.w
  this.grip=(width/2-M.halfClosed+M.finger-.001)/M.opening
  this.stroke=REST-Math.max(.029,ref.h/2)
  if(!(this.stroke>=0&&this.stroke<=M.stroke+1e-9&&this.grip>=0&&this.grip<=1))
    return this.finish('夹爪行程超限')
  this.measure={...hit,x,y}
  this.pick={arm:this.arm,pose,pre}
  this.fit23={turned:b.turned,dx:hit.dx,dy:hit.dy,width,skew:skew/deg,comp:(angle-base)/deg,
    major:b.major,minor:b.minor,fill:b.fill}
  r.pan=0
  r.log('盒子两帧复核通过 · 偏转 '+(skew/deg).toFixed(2)+'° · 夹宽 '+Math.round(width*1000)+' mm')
  this.navigate('dock',result)
}
export class Courier extends Original {
  constructor(data,layout='日常',canvas,chassis=profile24){
    super(data,layout,canvas,{...chassis,rectangle24})
    const job=this.job, verify=job.verify, start=job.start
    job.start=function(...args){
      this.frame24=null;this.fit23=null;this.rejected24=null
      return start.apply(this,args)
    }
    job.verify=function(){return this.key==='盒'?verifyBox.call(this):verify.call(this)}
  }
}
