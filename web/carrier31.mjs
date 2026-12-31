import {road} from './road31.mjs'
import {clamp} from './hand30.mjs'
// Standalone P10 concept rig. Payload includes the handled carrier. No change to P9 authorizations.
export function run(opt={}){
 const p={mode:'both',grams:600,offset:20,speed:.15,kind:'step',height:30,floor:'rug',soc:80,support:true,fault:'',...opt}
 const {mode,grams,offset,support}=p
 const both=mode==='both',x=both?offset:0,parts=both?[.5+x/436,.5-x/436]:mode==='left'?[1,0]:[0,1]
 if(!['left','right','both'].includes(mode)||!Number.isFinite(grams)||grams<50||grams>(both?800:500)||!Number.isFinite(offset)||Math.abs(offset)>80||typeof support!=='boolean')throw Error('试验参数越界')
 const loads=parts.map(s=>s*grams)
 let stop='',time=0,lift=[0,0],heightDiff=0,stress=0,torque=0,peak=0,wear=0
 const trace=[],abort=m=>{if(!stop)stop=m}
 let phase='',supportMm=0,force=0
 const snap=()=>({time,phase,lift:[...lift],force,supportMm})
 function move(name,seconds,action){
  phase=name
  for(let i=0;i<seconds*100&&!stop;i++){
   time+=.01;action(i/(seconds*100-1))
   if(i%5===0)trace.push(snap())
  }
 }
 if(Math.max(...loads)>500)abort('偏载超过单侧 500 g')
 move('手柄定位与夹紧',1,u=>{force=u*3.5})
 if(support)move('伸出托舌',.8,u=>{supportMm=24*u})
 if(p.fault==='jam')abort('托舌未确认')
 function raise(up){
  let t=0
  phase=up?'同步起升':'同步放下'
  while(!stop&&++t<1200){
   const target=up?42:0
   const err=lift[0]-lift[1]
   for(let i=0;i<2;i++){
    if(!loads[i]||i===1&&p.fault==='lag')continue
    const vel=clamp((target-lift[i])*10,-5.7,5.7)*(1-loads[i]/12000)+(both?(i?1:-1)*err*4:0)
    lift[i]=clamp(lift[i]+clamp(vel,-6,6)*.01,0,42)
   }
   time+=.01
   heightDiff=Math.max(heightDiff,both?Math.abs(err):0)
   if(heightDiff>1.2)abort('两腕高差越限')
   if(t%5===0)trace.push(snap())
   if(lift.every((a,i)=>!loads[i]||Math.abs(a-target)<.01))return
  }
  if(!stop)abort('同步升降超时')
 }
 const measure=(g,ay,along)=>{
  const reaction=g*.001*ay
  // One support carries all vertical load on that side, 22 × 2 mm, 24 mm projection.
  const loadN=support?Math.max(0,reaction):0
  const total=Math.hypot(reaction,g*.001*along)
  stress=Math.max(stress,6*loadN*24/(22*2**2))
  torque=Math.max(torque,Math.abs((g*.001+.098)*(.35*ay+.135*along))+.79*.22*Math.abs(ay))
  peak=Math.max(peak,total)
  if(!support&&total>2*force*.4)abort('纯摩擦不足')
  if(support&&Math.abs(g*.001*along)>2*force*.4)abort('水平防滑余量不足')
  if(stress>75||torque>8)abort('托舌或肩部超限')
 }
 if(!stop)for(const g of loads)if(g)measure(g,9.81,0)
 if(!stop)raise(true)
 let path=null,prev=null,ay=0,az=0
 if(!stop){
  phase='搬运'
  const origin=time,frames=[]
  path=road({...p,permit:true},loads,({body,dt,t,pos,q,grade,n,status})=>{
   time=origin+t
   const v=body.velocityAtPoint({x:pos.x+x/1000,y:pos.y+.247,z:pos.z+.35})
   if(prev){
    ay+=(clamp((v.y-prev.y)/dt,-150,150)-ay)*dt/(.025+dt)
    az+=(clamp((v.z-prev.z)/dt,-150,150)-az)*dt/(.025+dt)
   }
   prev=v
   const sy=Math.max(0,ay+n),sz=grade+az
   const a=sy*(1-2*(q.x*q.x+q.z*q.z))+sz*2*(q.y*q.z+q.w*q.x)
   const b=sz*(1-2*(q.x*q.x+q.y*q.y))+sy*2*(q.y*q.z-q.w*q.x)
   const extra=pos.z>.18&&pos.z<1.08
   phase=extra?'托底预紧':'平稳运输'
   force+=clamp((extra?4.4:3.5)-force,-dt*5,dt*5)
   for(const g of loads)if(g)measure(g,a,b)
   wear+=dt*force
   if(Math.round(t/dt)%5===0||stop||status)frames.push(snap())
   return stop
  })
  if(path.status!=='pass')abort(path.reason)
  trace.push(...path.traces.map((z,i)=>({...frames[i],z:z.z,x:z.x,y:z.y,pitch:z.pitch,bank:z.bank,yaw:z.yaw})))
 }
 if(!stop){
  raise(false)
  move('支承确认与退托',1,u=>{supportMm=support?24*(1-u):0})
  move('松开手柄',1,u=>{force=3.5*(1-u)})
 }
 const axis=path?path.rawAxle*19*3.5/(Math.PI*(7**4-4**4)/64):0
 const drift=path?.maxDrift||0
 return {p,trace,path,time,ok:!stop&&axis<=180&&drift<=.05,delivered:!stop,reason:stop||(axis>180?'到达 · 轴应力待复核':drift>.05?'到达 · 横偏待复核':'完成送达'),axis,drift,torque,stress,heightDiff,peak,wear,loads}
}
