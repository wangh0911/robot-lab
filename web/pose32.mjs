import {SIDE,REACH,REST} from './physics.mjs'
import {clearance,dist,plan,clamp} from './sim.mjs'
import {fuse} from './scan32.mjs'
const rad=Math.PI/180
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export function station(p,arm,a){
 const u=Math.cos(a),v=Math.sin(a),s=arm?-SIDE:SIDE
 const pose={x:p.x-REACH*u+s*v,y:p.y-REACH*v-s*u,a}
 const pre={x:pose.x-.24*u,y:pose.y-.24*v}
 return {arm,pose,pre}
}
const gap=(pose,pre,free)=>Math.min(...[pose,pre,{x:(pose.x+pre.x)/2,y:(pose.y+pre.y)/2}].map(q=>clearance(q,free)))
export function options(j){
 const m=j.measure,r=j.r,free=j.free,choices=[]
 for(const arm of [0,1])for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const d=station(m,arm,a),width=Math.abs(Math.cos(a))>.5?m.dy:m.dx
  const space=gap(d.pose,d.pre,free)
  let reason=''
  if(j.rejectedDocks.some(old=>old.arm===arm&&old.pose.a===a))reason='已尝试'
  else if(space<=.52)reason='净空不足'
  else if(!(width>.060&&width<.134))reason='超行程'
  const route=!reason&&plan(r.p,d.pre,r.boxes)
  if(!reason&&!route.path.length)reason='接近路阻'
  if(!reason&&![0,Math.PI/2,Math.PI,-Math.PI/2].some(b=>{
   const drop=station(j.zone,arm,b)
   return gap(drop.pose,drop.pre,free)>.52&&plan(d.pose,drop.pose,free).path.length
  }))reason='无交付路径'
  const cost=dist(d.pre,r.p)+Math.max(0,.56-space)*.45+Math.abs(width-.085)*.5
  choices.push({...d,width,space,cost,reason,route})
 }
 return choices.sort((a,b)=>a.cost-b.cost)
}
export function installPose(h){
 const j=h.job,r=h.r,approach=j.approach,verify=j.verify
 j.approach=function(){
  if(this.key!=='样'||this.zoneBusy(this.zone))return approach.call(this)
  const picks=options(this),best=picks.find(t=>!t.reason)
  h.pick32.poses=picks.map(({arm,pose,width,space,cost,reason})=>({arm,a:Math.round(pose.a/rad),width,space,cost,reason}))
  if(!best)return this.finish('无可行抓取及交付姿态')
  this.arm=r.focusArm=best.arm
  this.pick={arm:best.arm,pose:best.pose,pre:best.pre}
  r.pan=0
  this.navigate('pick',best.route)
 }
 j.verify=function(){
  if(this.key!=='样')return verify.call(this)
  const m=h.pick32,base=this.pick.pose.a,err=wrap(base-r.p.a)
  if(Math.abs(err)>.002){
   r.right=clamp(err*.55,-.18,.18);r.left=-r.right;this.alignedAt=null;return
  }
  this.brake()
  if(this.alignedAt==null){this.alignedAt=r.time;m.samples=[];m.next=r.time+.22}
  const bearing=Math.atan2(this.measure.y-r.p.y,this.measure.x-r.p.x)
  r.pan=clamp(wrap(bearing-r.p.a)/rad+[0,5,-5][m.samples.length],-95,95)
  r.tilt=-41
  if(r.time<m.next)return
  const hits=this.capture().filter(o=>dist(o,this.measure)<.048)
  if(!this.busy)return
  const reject=msg=>{
   m.samples=[]
   if(!m.reviews++&&!r.lock&&!r.slam.lost&&r.sensor25.valid>=100)return this.retryDock(msg)
   this.finish(msg)
  }
  if(hits.length!==1)return reject('深度轮廓不唯一或目标移位')
  m.samples.push(hits[0]);m.next=r.time+.16
  if(m.samples.length<3)return
  const hit=fuse(m.samples)
  if(!hit)return reject('三帧尺寸或位置不一致')
  m.fit=hit
  const width=1000*(Math.abs(Math.cos(base))>.5?hit.dy:hit.dx)
  m.width=width
  if(!(width>=70&&width<=124))return reject('测得夹宽超出 70～124 mm')
  if(Math.abs(hit.angle)>.25)return reject('偏转较大，无法可靠对指')
  const pose=station(hit,this.arm,base+hit.angle)
  const field=r.slam.field(hit)
  if(gap(pose.pose,pose.pre,field)<=.52)return reject('修正位姿后净空不足')
  const result=plan(r.p,pose.pose,field)
  if(result.path.length!==2)return reject('对准路径受阻')
  this.stroke=REST-Math.max(.029,hit.peak/2)
  if(!(this.stroke>=0&&this.stroke<=.218001))return this.finish('腕部行程不足')
  this.grip=(width-68)/62
  this.measure=hit;this.pick=pose
  r.pan=0
  r.log('三帧通过 · '+(this.arm?'右':'左')+'臂 · 修正 '+(hit.angle/rad).toFixed(1)+'°')
  this.navigate('dock',result)
 }
}
