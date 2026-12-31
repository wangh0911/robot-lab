// P9 isolated fork of terrain29: retain the P8 drive, add wrist IMU and asymmetric payloads.
// P8 road coordinates in metres. Positive Z is forward, positive X is the left track.
import R from './vendor/rapier.mjs'
import './physics.mjs'
import {G,rad,clamp,plan,balance,drive,electrical,energy,grasp,edges,surfaces} from './power16.mjs'
import {design} from './profile29.mjs'
import mass30 from './mass30.mjs'
export const floors={...surfaces,wood:{name:'木地板',rolling:.034,mu:.58},tile:{name:'瓷砖',rolling:.027,mu:.49},
 short:{name:'短毛地毯',rolling:.105,mu:.53},long:{name:'长毛地毯',rolling:.17,mu:.49}}
export const modes={
 step:'垂直门槛',rail:'双道滑轨',dip:'局部凹陷',bumpy:'交错凸块',slope:'坡道',split:'单侧低附着',
 snare:'短时卡滞',jam:'持续卡死',cable:'横跨电线',shoe:'拖鞋',clutter:'散落杂物',flat:'平路'
}
export const defaults={kind:'step',floor:'rug',height:30,speed:.2,soc:30,grams:150,ratio:1.35,scale:.85,grade:8,permit:true,rearClear:true,assist:true}
export function terrain(p){
 const shapes=[],add=(x,y,z,w,h,l,tag='base')=>shapes.push({x,y,z,w,h,l,tag})
 const h=p.height/1000,k=p.kind
 if(k==='dip'){
  add(0,-.08,-.66,2,.16,2.68);add(0,-.08-h,.76,2,.16,.16,'dip');add(0,-.08,2.18,2,.16,2.68)
 }else add(0,-.08,0,2,.16,6)
 if(k==='step'&&h)add(0,h/2,1.84,2,h,2.32,'step')
 if(k==='split')add(0,.005,.69,1.6,.01,.041,'rail')
 if(k==='rail'&&h)for(const z of [.68,.76])add(0,h/2,z,1.6,h,.021,'rail')
 if(k==='bumpy'&&h)for(let j=0;j<4;j++)add((j%2?1:-1)*.19,h/2,.58+j*.15,.16,h,.087,'bumpy')
 if(k==='cable')add(0,.005,.68,1.3,.01,.011,k)
 if(k==='shoe')add(-.16,.035,.7,.122,.07,.255,k)
 if(k==='clutter')for(let j=0;j<5;j++)add((j-2)*.115,.025,.66+.07*(j%3),.069,.05,.075,k)
 return shapes
}
const dt=.005,r=.19
export const materials={
 P7:{width:36,web:1.845,depth:3.1},P8:{width:46,web:2.445,depth:2.5}
}
// Track resultants on the support plane, resolved between adjacent wheel centres.
const supports=[-.165,-.045,.05,.105,.209]
function contact(world,belt,ground){
 let force=0,moment=0,touch=false
 for(const g of ground)world.contactPair(belt,g,(m,flip)=>{
  for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<.001)touch=true
  for(let i=0;i<m.numContacts();i++){
   const f=Math.abs(m.normal().y*m.contactImpulse(i))/dt
   const z=(flip?m.localContactPoint2(i):m.localContactPoint1(i)).z
   force+=f;moment+=z*f
  }
 })
 return {force,moment,touch}
}
// Unilateral local bushing response. No feedback of sub-millimetre travel to the Rapier hull.
export function absorber(k=340,c=.42){
 let x=0,v=0
 return input=>{
  let peak=0,out=0,crest=0
  const h=dt/40
  for(let i=0;i<40;i++){
   out=Math.max(0,k*x+c*v+Math.max(0,x-.62)*1200)
   v+=h*1000*(input-out)/.47
   x+=v*h
   if(x<0){x=0;v=Math.max(0,v)}
   peak=Math.max(peak,x);crest=Math.max(crest,out)
  }
  return {x,peak,out:crest}
 }
}
function makeMeter(kg,k,c){
 const damper=[absorber(k,c),absorber(k,c),absorber(k,c)]
 let load=kg*G/2,centre=.019
 return (m,tilt)=>{
  const f=Math.min(1,dt/.035)
  load+=f*(m.force-load)
  if(m.force>1)centre+=f*(m.moment/m.force-centre)
  // A finite patch spans neighbouring rollers; normalise to the measured resultant.
  const length=clamp(.19-.96*Math.abs(tilt*rad),.06,.19)
  const weights=supports.map(z=>Math.exp(-.5*((z-centre)/(.032+length*.28))**2))
  const sum=weights.reduce((a,b)=>a+b,0)
  const forces=weights.map(w=>load*w/sum)
  const travel=damper.map((fn,i)=>fn(m.force*weights[i+1]/sum))
  return {N:load,raw:m.force,pressure:load/(.52*length*.046)/1000,centre,forces,
   axle:Math.max(...forces.slice(1,4)),compression:travel.map(b=>b.x),
   peak:Math.max(...travel.map(b=>b.peak)),transmitted:Math.max(...travel.map(b=>b.out))}
 }
}
function prepare(options){
 const p={...defaults,...options}
 if(!Object.hasOwn(floors,p.floor)||!Object.hasOwn(modes,p.kind))throw RangeError('未知场景')
 for(const [name,lo,hi]of [['height',0,40],['speed',.1,.24],['soc',20,100],['grams',0,800],['grade',-12,12],['stiffness',75,350],['damping',.1,.6],['splitMu',.08,.24],['kp',0,5],['mu',.08,.8],['rolling',.02,.22]]){
  if(!(name in p))continue
  if(!Number.isFinite(p[name])||p[name]<lo||p[name]>hi)throw RangeError(name)
 }
 for(const k of ['permit','rearClear','assist'])if(typeof p[k]!=='boolean')throw RangeError(k)
 const d=design(p.scale,p.ratio)
 d.fixed+=mass30.change+.196;d.sy+=mass30.sy+.196*.218;d.sz+=mass30.sz+.196*.328
 const u=plan('step',{d20:true,arm:d.arm,grams:p.grams,force:4.4,friction:.5,soc:p.soc,step:p.height,speed:p.speed,base:12,grade:p.kind==='slope'?p.grade:0})
 return {...p,...u,design:d,kind:p.kind}
}
export function road(options,weights,observer){
 const p=prepare(options),d=p.design,b=balance(p),kg=b.mass,bat=electrical(p),floor=floors[p.floor]
 if(!Array.isArray(weights)||weights.length!==2||!weights.every(g=>Number.isFinite(g)&&g>=0)||Math.abs(weights[0]+weights[1]-p.grams)>1e-8)throw Error('载荷分配错误')
 b.x=(mass30.cg[0]*mass30.mass/1000+.218*(weights[0]-weights[1])/1000)/kg
 const grade=G*Math.sin(p.grade*rad),n=G*Math.cos(p.grade*rad)
 const world=new R.World({x:0,y:-n,z:-grade})
 try{
 world.timestep=dt;world.numSolverIterations=12;world.integrationParameters.normalizedAllowedLinearError=.00008
 const shapes=terrain(p),ground=shapes.map(o=>world.createCollider(R.ColliderDesc.cuboid(o.w/2,o.h/2,o.l/2).setTranslation(o.x,o.y,o.z).setFriction(0)))
 const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.00001,0).setCanSleep(false).setCcdEnabled(true).setAdditionalMassProperties(kg,{x:b.x,y:b.y,z:b.z},{x:kg*.052,y:kg*.041,z:kg*.054},{x:0,y:0,z:0,w:1}))
 const attach=c=>world.createCollider(c.setDensity(0).setFriction(0),body)
 const belts=[1,-1].map(sign=>attach(R.ColliderDesc.convexHull(d.hull).setTranslation(sign*r,0,0)))
 for(const sign of [-1,1])attach(R.ColliderDesc.convexHull(d.plateHull).setTranslation(sign*d.mount.x,d.mount.y,d.mount.z))
 attach(R.ColliderDesc.cuboid(.134,.134,.164).setTranslation(0,.175,0))
 attach(R.ColliderDesc.cuboid(.162,.122,.156).setTranslation(0,.304,0))
 attach(R.ColliderDesc.cuboid(.13,.06,.062).setTranslation(0,.535,0))
 const drivePlan={...p,design:{...d,limit:d.wheelLimit}}
 const traces=[],roll=[0,0],excess=[0,0],meters=[makeMeter(kg,p.stiffness,p.damping),makeMeter(kg,p.stiffness,p.damping)]
 let phase='接近',reason='',status='',stuck=0,time=0,peakSlip=0,peakAmp=0,maxCompression=0,peakAxle=0,rawAxle=0
 let maxPitch=0,maxBank=0,tripAt=null,anchor=0,attempts=0,recovered=false,lastV=0,acc=0,least=Infinity
 let slipDistance=0,travel=0,held=0,maxDrift=0
 const obstacle=['shoe','cable','clutter'].includes(p.kind)
 const stopZ=obstacle?Math.min(...shapes.slice(1).map(o=>o.z-o.l/2))-.251-.16:1.25
 const finish=(s,msg)=>{status=s;reason=msg}
 const until=Math.ceil((1.65/p.speed+6)/dt)
 for(let i=0;i<=until;i++){
  const t=i*dt,pos=body.translation(),q=body.rotation(),v=body.linvel(),spin=body.angvel().y
  const yaw=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y)),sn=Math.sin(yaw),cs=Math.cos(yaw)
  const speed=v.z*cs+v.x*sn,lateralSpeed=v.x*cs-v.z*sn
  const pitch=Math.asin(clamp(2*(q.y*q.z-q.w*q.x),-1,1))/rad
  const bank=Math.asin(clamp(2*(q.x*q.y+q.w*q.z),-1,1))/rad
  const pin=['snare','jam'].includes(p.kind)&&t>=1.4&&(p.kind==='jam'||t<1.97)
  if(pin&&body.isDynamic()){
   body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true)
   body.setBodyType(R.RigidBodyType.Fixed,true)
  }else if(!pin&&!body.isDynamic())body.setBodyType(R.RigidBodyType.Dynamic,true)
  if(!p.permit)finish('locked','未授权')
  if(obstacle&&pos.z>=stopZ)phase='识别停车'
  if(phase==='退让'&&(!p.rearClear||!p.permit))finish('locked','后方未确认')
  if(phase==='退让'&&anchor-pos.z>=.078)phase='退让制动'
  if(phase==='退让制动'&&Math.abs(speed)<.012){
   if(p.kind==='snare'){phase='低速再试';recovered=true;stuck=0}
   else finish('retreat','已退出，等待改道授权')
  }
  if(phase==='卸力'&&t-tripAt>.24){
   if(pin||!p.rearClear||!p.assist||attempts>0)finish('locked',pin?'持续卡死锁止':'停止，需人工确认')
   else {phase='退让';anchor=pos.z;attempts++}
  }
  if(phase==='退让'&&t-tripAt>2.2)finish('locked','退让超时')
  const forward=phase==='接近'||phase==='低速再试'
  const target=status||pos.z>=1.25?0:phase==='退让'?-.085:!forward?0:phase==='低速再试'?.125:p.speed
  const demand=clamp((target-speed)*(t>.4?48:18),-2.7,t>.4?2.35:1.2)
  const line=p.kind==='bumpy'
  const err=line?yaw+clamp(pos.x*3,-.25,.25):yaw
  const cap=line?5.5:3
  const yawForce=clamp((-spin-(p.assist?err*(line?5:3):0))*kg*.041*(line?24:10),-cap,cap)
  const rr=Math.tanh(speed/.018)*(p.rolling??floor.rolling)*n*kg
  const req=(kg*(demand+grade*cs)+rr)/2
  const lateral=kg*(speed*spin-grade*sn-lateralSpeed*18)/2
  const currents=[],sides=[]
  const split=p.kind==='split'&&pos.z>.28&&pos.z<.81
  const mu=p.mu??floor.mu
  for(let j=0;j<2;j++){
   const sign=j?-1:1,local=contact(world,belts[j],ground)
   const side=meters[j](local,pitch)
   const active=i<2||local.touch||pin
   const u=speed-sign*spin*r
   const friction=n*kg/2*(split&&!j?(p.splitMu??.14):mu)
   let request=req-sign*yawForce/(2*r)
   // Estimate the saturated left traction using the split-surface test input.
   if(p.assist&&split&&j===0&&Math.abs(excess[0])>.006)request=clamp(request,-(p.splitMu??.14)*n*kg/2,(p.splitMu??.14)*n*kg/2)
   const m=drive(pin?0:u+excess[j],(pin&&forward?Math.sign(target)*20:request)*d.radius,bat.voltage,drivePlan)
   currents.push(m)
   const push=m.torque/d.radius,frac=active?Math.min(1,friction/Math.max(.0001,Math.hypot(push,lateral))):0
   const f=push*frac-(active?rr/2:0),l=lateral*frac
   if(!pin)body.applyImpulseAtPoint({x:(sn*f+cs*l)*dt,y:0,z:(cs*f-sn*l)*dt},{x:pos.x+sign*cs*r,y:pos.y,z:pos.z-sign*sn*r},true)
   // Reflected belt inertia and relaxation. Estimate only; no encoder is read.
   excess[j]=pin?0:clamp(excess[j]+dt*((push*(1-frac))/.85-excess[j]/.045),-.26,.26)
   const belt=pin?0:u+excess[j]
   const slip=clamp(Math.abs(excess[j])/Math.max(.05,Math.abs(belt),Math.abs(u)),0,1)
   slipDistance+=Math.abs(excess[j])*dt/2
   roll[j]+=belt*dt/.065
   sides.push({...side,slip,amp:m.current,roll:roll[j],belt,mu:split&&!j?(p.splitMu??.14):mu})
   peakSlip=Math.max(peakSlip,slip);peakAmp=Math.max(peakAmp,m.current)
   peakAxle=Math.max(peakAxle,side.axle);rawAxle=Math.max(rawAxle,side.transmitted)
   maxCompression=Math.max(maxCompression,side.peak)
  }
  const e=energy(p,bat,currents,dt,1.5)
  travel+=Math.abs(speed)*dt
  acc+=.08*((speed-lastV)/dt-acc);lastV=speed
  const a=edges(p,b,acc,speed*spin,yaw),load=grasp({...p,grams:Math.max(...weights)+98},b,acc,0,speed*spin)
  least=Math.min(least,a.front,a.rear,a.side)
  maxPitch=Math.max(maxPitch,Math.abs(pitch));maxBank=Math.max(maxBank,Math.abs(bank));maxDrift=Math.max(maxDrift,Math.abs(pos.x))
  if(!status){
   if(e.cut)finish('locked',e.cut)
   else if(least<0||maxPitch>32||maxBank>32||maxDrift>.17||Math.abs(yaw)>.65)finish('locked','姿态或偏航越限')
   else if(load.torque>d.limit)finish('locked','载荷保护')
   else if(forward&&speed<-.045)finish('locked','反向滑移')
   else if(speed>p.speed*1.25+.02)finish('locked','超速中止')
   else if(obstacle&&phase==='识别停车'){
    held=Math.abs(speed)<.008?held+dt:0
    if(held>.18)finish(pos.z<stopZ+.1?'avoid':'locked',pos.z<stopZ+.1?'危险物前停车':'停车余量不足')
   }else if(pos.z>=1.25&&forward&&Math.abs(speed)<.006)finish('pass',recovered?'脱困后抵达':'抵达终点')
   else if(forward){
    stuck=Math.abs(speed)<.013?stuck+dt:0
    if(stuck>(pin?.40:.65)){
     if(!p.assist||attempts)finish('locked','受阻锁止')
     else{phase='卸力';tripAt=t}
    }
   }
   if(!status&&i===until)finish('timeout','未完成')
  }
  const stop=observer({body,dt,t,pos,q,grade,n,speed,status})
  if(stop)finish('locked',stop)
  if(i%5===0||status)traces.push({t,...pos,qx:q.x,qy:q.y,qz:q.z,qw:q.w,speed,pitch,bank,yaw:yaw/rad,sides,phase:reason||(pin?'卡滞':phase==='接近'&&pos.z>.41?'通行':phase),soc:e.soc,voltage:e.voltage})
  time=t
  if(status)break
  world.step()
 }
 return {p,shapes,traces,status,reason,time,maxPitch,maxBank,peakAmp,peakSlip,maxCompression,peakAxle,rawAxle,least,maxDrift,attempts,slipDistance,travel,kg,stopZ}
 }finally{world.free()}
}
