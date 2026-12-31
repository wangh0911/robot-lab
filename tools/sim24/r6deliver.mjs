// Full software replay for a direction-dependent wrist. Use via r6routes.py.
import assert from 'node:assert/strict'
import {writeFileSync,appendFileSync} from 'node:fs'
import {Courier,profileR6} from '../../web/safer24.mjs'
import sample from '../../web/example13.mjs'
import {auditPose} from '../../web/design15.mjs'
const [mode,count,angle]=process.argv.slice(2).map(Number)
const target=process.env.SIM24_R6
assert.ok(target&&Number.isInteger(count)&&count>0&&count<=96)
const route=[
 ['杯子送到书房','盒子送到客厅','杯子送到厨房','盒子送到卧室'],
 ['杯子送到卧室','杯子送到厨房'],['盒子送到客厅','盒子送到书房'],['杯子送到书房','杯子送到客厅']
][mode]
const h=new Courier(sample,'日常',undefined,{...profileR6,id:'D24'}),r=h.r,j=h.job
const legacy=process.env.SIM24_NEGATIVE==='fixed260'
if(legacy){
 assert.ok(mode===0&&count===3&&!angle)
 const budget=j.r6Clock,tick=budget.tick.bind(budget)
 budget.tick=(job,r,dt)=>{const why=tick(job,r,dt);budget.credit=0;return why}
}
const log=target+'-duty.csv',orders=target+'-orders.csv'
writeFileSync(log,'\ufefft,order,dt,m,rad,armDeg,wristMm,gapMm,holdingSec,yieldSec,phase,x,y,leftM,rightM,kineticLostJ,releaseS,peakW,peakBeltMps,captureKg,gapMinMm,tilt,pan,returnMm,lowerMm,events,peakReturn,peakLower\n')
writeFileSync(orders,'\ufeff单号,授权,累计s,用时s,行程m,图像帧,礼让,接触,落点mm,最小代理间距mm,结果,最大收腕,最大放腕,释放次数,最长连通s,腕程mm,收腕mm,放腕mm,最大体重kg,实际补时s\n')
if(angle){
 const o=j.items.find(t=>t.key==='盒'),a=angle*Math.PI/360
 o.body.setRotation({x:0,y:Math.sin(a),z:0,w:Math.cos(a)},true)
}
const {min,max,abs}=Math
const snap=()=>[r.truth.x,r.truth.y,r.truth.a,...r.arms.flatMap(a=>[a.angle,1000*a.slide,62*a.gap])]
const rounds=q=>q.map(t=>typeof t==='number'?+t.toFixed(7):t).join(',')
let t=0,roll=[...r.physics.roll],ke=0
try {
 for(let n=1;n<=count;n++){
  const order='授权把'+route[(n-1)%route.length],start=t
  j.fit23=null;h.command(order,mode===0||mode===3)
  assert.ok(h.busy,order)
  let prev=snap(),lines=[],gap=Infinity,total=0,raising=0,lowering=0,pr=0,pl=0,held=0,
      onSec=0,longest=0,starts=0
  let acc=Array(8).fill(0),q=[0,0,0,0,0,0,0,Infinity],w=Array(5).fill(0)
  for(let i=1;h.busy&&i<=15500;i++){
   h.step();t+=.02
   const a=snap(),diff=a.map((x,k)=>abs(x-prev[k]))
   const ang=abs(Math.atan2(Math.sin(diff[2]),Math.cos(diff[2])))
   const d=Math.hypot(diff[0],diff[1]);total+=d
   const up=max(0,prev[4]-a[4])+max(0,prev[7]-a[7])
   const down=max(0,a[4]-prev[4])+max(0,a[7]-prev[7])
   raising+=up;lowering+=down
   pr=max(pr,up/.02);pl=max(pl,down/.02)
   w[0]+=up;w[1]+=down;w[3]=max(w[3],up/.02);w[4]=max(w[4],down/.02)
   const inc=[.02,d,ang,diff[3]+diff[6],up+down,diff[5]+diff[8],j.target?.held?.02:0,r.yielding?.02:0]
   for(let k=0;k<8;k++)acc[k]+=inc[k]
   prev=a
   const margin=min(auditPose(r,h.actor),auditPose({truth:r.truth,chassis:{id:'D23',halfWidth:.258,halfLength:.319},arms:r.arms,base:r.base,jobs:r.jobs},h.actor))
   gap=min(gap,margin)
   const mass=r.chassis.mass+(j.target?.held?j.target.shape.mass:0)
   held=max(held,mass)
   const next=.5*mass*((d/.02)**2+(.52**2+.514**2)/12*(ang/.02)**2),loss=max(0,ke-next)
   ke=next
   for(let l=0;l<2;l++){
    const dist=.065*abs(r.physics.roll[l]-roll[l])
    roll[l]=r.physics.roll[l];q[l]+=dist;q[5]=max(q[5],dist/.02)
   }
   q[2]+=loss
   const on=r.armGuard.stages.some(v=>v===7||v===5)
   if(on){
    if(!onSec){starts++;w[2]++}
    onSec+=.02;longest=max(longest,onSec);q[3]+=.02
   }else onSec=0
   q[4]=max(q[4],loss/.02)
   if(j.target?.held)q[6]=j.target.shape.mass
   q[7]=min(q[7],margin*1000)
   if(!(pr<=6.000001&&pl<=16.75601&&margin>0&&q.every(Number.isFinite)&&!r.armGuard.fault))
     throw Error(JSON.stringify([pr,pl,margin,r.armGuard.fault]))
   if(i%50===0||!h.busy){
    lines.push(rounds([t,n,...acc,j.step,a[0],a[1],...q,r.tilt,r.pan,...w]))
    acc.fill(0);w.fill(0);q.fill(0);q[7]=Infinity
   }
  }
  appendFileSync(log,lines.join('\n')+'\n')
  const a=rounds([n,order,t,t-start,total,j.frames,h.tracker.count,h.contacts+r.physics.collisions,
   j.success?j.error:'',gap*1000,j.phase,pr,pl,starts,longest,raising+lowering,raising,lowering,held,j.r6Clock.credit])
  console.log(a);appendFileSync(orders,a+'\n')
  if(legacy&&n===3){
   assert.ok(!j.success&&j.paused&&!h.busy&&t-start>260&&t-start<260.021&&j.r6Clock.credit===0)
   assert.ok(raising>0&&raising<lowering&&longest<=40)
   continue
  }
  assert.equal(j.success,angle!==21)
  assert.ok(!j.paused&&!h.busy&&h.contacts+r.physics.collisions===0&&gap>0&&t>start)
  if(j.success)assert.ok(j.error<=20&&j.target.supported&&!j.target.held&&starts===4&&abs(pr-6)<1e-5)
 }
}finally{h.dispose()}
