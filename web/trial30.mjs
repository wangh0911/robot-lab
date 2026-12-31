import {road} from './road30.mjs'
import {Hand,article,objects,clamp} from './hand30.mjs'
import {GuardP9,profile30} from './profile30.mjs'
export const faults={none:'正常',wet:'指面摩擦骤降',lost:'力传感器断线',one:'单指失压',bias:'单指漂移',power:'控制失电',pulse:'额外垂向冲击'}
export const scenes={step:'垂直门槛',rail:'双道滑轨',bumpy:'交错凸块',dip:'地面凹陷',flat:'平地',slope:'坡道'}
export const configurations={left:'左臂',right:'右臂',pair:'双臂分时取物'}
export const defaults={mode:'left',key:'cup',second:'ball',speed:.15,kind:'step',floor:'rug',height:30,offset:2,center:0,active:true,fault:'none',soc:30}
const stroke=.042
const modeName=i=>i?'右臂':'左臂'
const sign=i=>i?-1:1
const empty={x:0,y:0,z:0,qx:0,qy:0,qz:0,qw:1,speed:0,bank:0,pitch:0,sides:[{roll:0},{roll:0}]}
function rotate(q,x,y,z,inverse=false){
 const w=q.w*(inverse?-1:1)
 const a=2*(q.y*z-q.z*y),b=2*(q.z*x-q.x*z),c=2*(q.x*y-q.y*x)
 return [x+w*a+q.y*c-q.z*b,y+w*b+q.z*a-q.x*c,z+w*c+q.x*b-q.y*a]
}
function inertial(i){
 let last=null,a=[0,0,0]
 return ({body,dt,q,pos,n,grade})=>{
  const [x,y,z]=rotate(q,sign(i)*.218,.247,.350)
  const v=body.velocityAtPoint({x:x+pos.x,y:y+pos.y,z:z+pos.z}),values=[v.x,v.y,v.z]
  if(last)a=a.map((value,j)=>value+(dt/(.025+dt))*((values[j]-last[j])/dt-value))
  last=values
  const local=rotate(q,a[0],n+a[1],grade+a[2],true)
  return {acc:Math.hypot(local[1],local[2]),side:local[0]}
 }
}
export function simulate(options={}){
 const p={...defaults,...options},guard=new GuardP9()
 if(!Object.hasOwn(configurations,p.mode)||!Object.hasOwn(faults,p.fault)||!Object.hasOwn(scenes,p.kind)||typeof p.active!=='boolean')throw RangeError('试验配置无效')
 const ids=p.mode==='pair'?[0,1]:[p.mode==='left'?0:1],primary=ids[0]
 const initial=objects[p.key]
 if(!initial)throw RangeError('未知物品')
 const stuff=[null,null]
 stuff[primary]=article(p.key,{offset:p.offset,center:p.center,g:p.grams??initial.g,mu:p.mu??initial.mu,bias:p.bias??0})
 if(ids.length===2)stuff[1]=article(p.second,{offset:-p.offset,center:-p.center})
 const weights=stuff.map(o=>o?.g||0),total=weights[0]+weights[1]
 const hands=stuff.map(o=>o&&new Hand(o)),arms=[0,1].map(i=>({angle:0,target:0,slide:0,extension:0,gap:hands[i]?.aperture??1,open:1}))
 const trace=[],events=[],held=[false,false],placed=[false,false],motion=[inertial(0),inertial(1)]
 let time=0,reason='',phase='',peakAcc=0,least=Infinity,peakRatio=0,maxSlip=0,roadResult=null,boost=0,passed=false,started=false
 let last=empty,actor=primary,contactTime=0
 const fail=f=>{if(!reason)reason=f}
 function change(s){if(phase!==s){phase=s;events.push([time,s])}}
 function snapshot(){
  const hs=hands.map((h,i)=>h?{...h.sample(),slide:arms[i].slide,held:held[i],placed:placed[i],acc:h.acc??9.81}:null)
  return hs
 }
 function addRow(r=last){
  trace.push({...r,t:time,hands:snapshot(),phase:reason||phase,actor})
 }
 function check(){
  for(const i of ids){
   const h=hands[i]
   if(h.fault)fail(modeName(i)+' · '+h.fault)
   if(held[i]){
    peakAcc=Math.max(peakAcc,h.acc??9.81)
    least=Math.min(least,h.margin??Infinity)
    maxSlip=Math.max(maxSlip,h.slip)
   }
   peakRatio=Math.max(peakRatio,h.peak/h.o.max)
   arms[i].gap=h.aperture
  }
 }
 function bench(i,action){
  actor=i;change(modeName(i)+' · '+action)
  const dt=.01,a=arms[i],hand=hands[i]
  if(action==='下降'||action==='放下')a.extension=stroke
  if(action==='起升'||action==='收腕')a.extension=0
  if(action==='松开'){
   if(Math.abs(a.slide-stroke)>1e-7)return fail('支承未确认')
   held[i]=false;placed[i]=true
  }
  for(let n=0;n<1400&&!reason;n++){
   const permit=guard.step(arms,dt)
   if(guard.fault){fail(guard.fault);break}
   if(permit[i]===2){
    const rate=a.extension<a.slide?.006:profile30.wristSpeed
    a.slide+=clamp(a.extension-a.slide,-rate*dt,rate*dt)
   }
   for(const j of ids)if(held[j]){hands[j].acc=9.81;hands[j].tick(dt,{held:true,active:p.active})}
   if(action==='夹紧')hand.tick(dt)
   if(action==='松开'){
    hand.measure(Math.min(128,hand.position+4*dt))
    hand.target=0;hand.raise=false;hand.stable=0;hand.margin=0
   }
   check();time+=dt
   if(n%5===0)addRow()
   if(action==='夹紧'){
    if(hand.settled){held[i]=true;contactTime=time;return}
    if(n>=549)fail('稳定夹持超时')
   }else if(action==='松开'){
    if(hand.position>=Math.min(hand.o.w+4,128))return
   }else if(Math.abs(a.slide-a.extension)<1e-8&&guard.stages[i]===0)return
  }
  if(!reason)fail('腕部动作超时')
 }
 if(total>150)fail('总载荷超过 150 g，不启动')
 if(p.routeCheck===true&&((p.kind==='bumpy'&&p.height>=8)||(p.kind==='step'&&(p.height>30||p.floor==='wet'))))fail('路线预检拦截 · 请绕行')
 if(p.permit===false)fail('未授权，不启动')
 check();change('取物准备');addRow()
 for(const i of ids){
  if(reason)break
  for(const step of ['下降','夹紧','起升'])if(!reason)bench(i,step)
 }
 if(!reason){
  started=true
  actor=primary
  const start=time,sample=[]
  const {mu,...driveOptions}=p
  roadResult=road({...driveOptions,grams:total,assist:true,grade:p.grade??8},weights,s=>{
   const {dt,t,pos}=s
   time=start+t
   const preview=['step','bumpy','rail','dip'].includes(p.kind)&&pos.z>=.18&&pos.z<1.04
   const inject=t>=1.65?p.fault:'none'
   for(const i of ids){
    const h=hands[i],imu=motion[i](s),f=i===primary?inject:'none'
    h.acc=imu.acc+(f==='pulse'&&t<1.7?14:0)
    h.tick(dt,{held:true,active:p.active,preview,acc:h.acc,side:imu.side,friction:f==='wet'?.19:h.o.mu,
     power:f!=='power',inject:f})
   }
   check()
   const boosted=hands.some(h=>h?.raise)
   if(boosted)boost+=dt
   const label=pos.z>=1.25?'制动':boosted?(preview?'越障预紧':'动态增力'):'稳力搬运'
   change(label)
   if(Math.round(t/dt)%5===0||s.status||reason)sample.push({hands:snapshot(),phase:reason||label})
   return reason
  })
  if(roadResult.traces.length!==sample.length)throw Error('夹力与底盘轨迹未同步')
  roadResult.traces.forEach((row,i)=>trace.push({...row,...sample[i],t:start+row.t,actor}))
  last=roadResult.traces.at(-1)
  if(roadResult.status!=='pass')fail(roadResult.reason)
  passed=!reason
 }
 if(passed)for(const i of ids)for(const step of ['放下','松开','收腕'])if(!reason)bench(i,step)
 const success=passed&&!reason&&ids.every(i=>placed[i])
 change(reason||'双指释放 · 完成');addRow()
 return {p,ids,primary,stuff,total,events,trace,time,contactTime,arms,started,passed,success,reason:reason||'送达并释放',
  force:hands.map(h=>h?.peak??0),peakAcc,peakRatio,least:Number.isFinite(least)?least:null,maxSlip,boost,road:roadResult,
  axisStress:roadResult?roadResult.rawAxle*28*3.5/(Math.PI*(7**4-4**4)/64):null}
}
