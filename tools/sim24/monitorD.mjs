// Pure observation in a separate node process during the repeat run.
// This layer never writes a pose, accepts a command, or changes planning costs.
import {Courier} from '../../web/courier24.mjs'
import {appendFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {abs,cos,sin,hypot,min,max}=Math
const original=Courier.prototype.step
const command=Courier.prototype.command
const dst=process.env.SIM24_MONITOR
assert.ok(dst&&process.env.SIM24_DAMPER==='1')
writeFileSync(dst,'\ufeff序号,口令,帧数,载物帧,行人帧,肩角峰,手爪开度峰,本体mm,左手mm,右手mm,随行物mm,对行人mm,另一物体投影mm,静帧下界mm,插值下界mm,帧间扣除峰mm,最窄时刻s,部件,相邻,前进里程m,两腕程mm,最大单侧程mm,左腕程mm,右腕程mm,肩部状态,行人跳变,持物跳变\n')
// Distances are separating-axis lower bounds to each fixed rectangle.
// Overlap with another loose object is reported separately ignoring height.
// Planar XY in room axes. Body local X is left and Z is forward.
const boxes=[[0,.044,.258,.275,'本体'],[.218,.3215,.095,.0635,'左手'],[-.218,.3215,.095,.0635,'右手']]
const snap=t=>t?{x:t.x,y:t.y}:null
function capture(h){
 const r=h.r,j=h.job,t=r.truth
 const item=k=>{
  const q=k.body.translation(),s=k.shape
  return {x:q.x,y:-q.z,d:.5*hypot(s.w,s.d,s.h)}
 }
 const carried=j.items.find(t=>t.held)
 const other=j.items.find(t=>t.key!==h.aud.key)
 return {x:t.x,y:t.y,a:t.a,person:snap(h.actor),load:carried?item(carried):null,other:other?item(other):null,w:r.arms.map(v=>v.slide)}
}
const shift=(p,q)=>hypot(p.x-q.x,p.y-q.y)
function sample(h,p){
 const u=h.aud,prev=u.last,C=cos(p.a),S=sin(p.a),A=abs(C),B=abs(S)
 const b=h.r.base
 let low=Infinity,who='',where=''
 function apply(d,l,r){if(d<low){low=d;who=l;where=r}}
 let fog=Infinity
 const poss=p.person
 for(let j=0;j<3;j++){
  const [side,z,w,l,name]=boxes[j]
  const x=p.x+z*C-side*S,y=p.y+z*S+side*C,dx=l*A+w*B,dy=l*B+w*A
  let best=min(x-dx,8-x-dx,y-dy,5.4-y-dy),ref='边界'
  for(const a of b){
   const xx=x-a.x-a.w*.5,yy=y-a.y-a.h*.5
   const gap=max(abs(xx)-dx-a.w*.5,abs(yy)-dy-a.h*.5,
     abs(xx*C+yy*S)-l-.5*(A*a.w+B*a.h),abs(yy*C-xx*S)-w-.5*(B*a.w+A*a.h))
   if(gap<best){best=gap;ref=a.name||'固定件'}
  }
  apply(best,name,ref)
  const ball=k=>{
   const xx=k.x-x,yy=k.y-y
   return hypot(max(0,abs(xx*C+yy*S)-l),max(0,abs(yy*C-xx*S)-w))
  }
  if(poss){
    const d=ball(poss)-.21
    u.person=min(u.person,d)
    apply(d,name,'行人')
    best=min(best,d)
  }
  if(p.other)fog=min(fog,ball(p.other)-p.other.d)
  u.fixed[j]=min(u.fixed[j],best)
 }
 const v=p.load
 if(v){
   const {x,y,d}=v
   let best=min(x,8-x,y,5.4-y)-d,ref='边界'
   for(const m of b){
    const gap=hypot(max(0,abs(x-m.x-m.w*.5)-m.w*.5),max(0,abs(y-m.y-m.h*.5)-m.h*.5))-d
    if(gap<best){best=gap;ref=m.name||'固定件'}
   }
   if(poss){
    const g=shift(poss,v)-.21-d
    u.person=min(u.person,g)
    if(g<best){best=g;ref='行人'}
   }
   if(p.other)fog=min(fog,shift(v,p.other)-p.other.d-d)
   apply(best,'随行物',ref);u.object=min(u.object,best)
 }
 u.loose=min(fog,u.loose)
 u.angle=max(u.angle,...h.r.arms.map(q=>abs(q.angle)))
 u.open=max(u.open,...h.r.arms.map(q=>q.gap))
 if(prev){
   const dist=shift(p,prev)
   u.dist+=dist
   for(let i=0;i<2;i++)u.wrist[i]+=abs(p.w[i]-prev.w[i])
   const phi=abs(Math.atan2(sin(p.a-prev.a),cos(p.a-prev.a)))
   // Interpolate shortest angle and linear centres over a tick. Each point
   // is within half a tick of one end. Bound from the nearer endpoint.
   const dActor=prev.person&&poss?shift(poss,prev.person):0
   const dItem=prev.load&&v?shift(v,prev.load):0
   if(dActor>.06)u.aJump++
   if(dItem>.06)u.vJump++
   const margin=.5*(max(dist+.497*phi,dItem)+dActor)
   u.cost=max(u.cost,margin)
   const bound=min(low,u.lower)-margin
   if(bound<u.swept){
     u.swept=bound;u.time=u.n*.02
     u.pair=low<u.lower?[who,where]:u.lastPair
   }
 }
 u.last=p;u.lower=low;u.lastPair=[who,where];u.frame=min(low,u.frame)
}
let serial=0
Courier.prototype.command=function(text,...rest){
 const v=command.call(this,text,...rest)
 this.aud={text,key:text.includes('盒')?'盒':'杯',n:0,angle:0,open:0,person:Infinity,fixed:[Infinity,Infinity,Infinity],
  object:Infinity,loose:Infinity,frame:Infinity,swept:Infinity,walker:0,hold:0,cost:0,dist:0,wrist:[0,0],aJump:0,vJump:0}
 sample(this,capture(this))
 return v
}
Courier.prototype.step=function(...args){
 const running=this.busy
 const result=original.apply(this,args)
 if(!running||!this.aud)return result
 const t=this.aud,p=capture(this)
 t.n++;if(p.person)t.walker++;if(p.load)t.hold++
 sample(this,p)
 if(!this.busy){
  const mm=z=>isFinite(z)?+(1000*z).toFixed(7):''
  assert.ok(t.angle<.0001&&t.open<=1.000001)
  appendFileSync(dst,[[++serial,t.text,t.n,t.hold,t.walker,t.angle,t.open,
    ...[...t.fixed,t.object,t.person,t.loose,t.frame,t.swept,t.cost].map(mm),
    t.time.toFixed(2),...t.pair,t.dist.toFixed(7),mm(t.wrist[0]+t.wrist[1]),mm(max(...t.wrist)),...t.wrist.map(mm),
    '双肩零位',t.aJump,t.vJump].join(','), ''].join('\n'))
  this.aud=null
 }
 return result
}
