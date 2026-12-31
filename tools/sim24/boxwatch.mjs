// Read-only observer. No value from a simulated body goes to motion control.
import {Courier} from '../../web/saferPlus24.mjs'
import {gripper} from '../../web/physics.mjs'
import {writeFileSync,appendFileSync} from 'node:fs'
const file=process.env.SIM24_R6+'-grasp.csv'
writeFileSync(file,'\ufeff单号,该单时刻s,动作,动作末,手侧,视觉偏角,名义夹宽mm,开度mm,行程mm,接触,夹持,承托,物体X,物体Y,高度mm,物体朝向度,物体倾角度,距目标mm,指中距目标mm,物体沿指偏位mm,物体横偏mm,杆端垂向偏位mm,机身位置差mm,落点偏差mm,完成标记\n')
let serial=0,frame=0,stages=[]
const previous=Courier.prototype.step,command=Courier.prototype.command
Courier.prototype.command=function(...args){serial++;frame=0;stages=[];return command.apply(this,args)}
Courier.prototype.step=function(...args){
 const a=this.job,s=a.step,b=this.busy
 const v=previous.apply(this,args)
 if(!b)return v
 frame++
 const target=a.target,o=target?.body,r=this.r
 if(o&&a.zone&&Number.isInteger(a.arm)){
  if(s!==a.step||frame%15===0||!this.busy){
   const p=o.translation(),rot=o.rotation()
   const angle=Math.atan2(2*(rot.w*rot.y+rot.x*rot.z),1-2*(rot.y**2+rot.z**2))
   const tilt=Math.acos(Math.min(1,1-2*(rot.x**2+rot.z**2)))
   const arm=r.arms[a.arm],mid=gripper(r.truth,a.arm,arm.angle,0,arm.slide).pos
   const dx=p.x-mid.x,dy=mid.z-p.z
   const c=Math.cos(r.truth.a),g=Math.sin(r.truth.a)
   const d=q=>1000*Math.hypot(q.x-a.zone.x,q.z+a.zone.y)
   const entry=[serial,frame*.02,s,a.step||'停',a.arm,a.fit23?.skew,a.fit23?.width*1000,
    66+62*arm.gap,arm.slide*1000,target.contacts,+target.held,+target.supported,p.x,-p.z,p.y*1000,angle*180/Math.PI,tilt*180/Math.PI,
    d(p),d(mid),1000*(c*dx+g*dy),1000*(c*dy-g*dx),1000*(p.y-mid.y),1000*Math.hypot(r.p.x-r.truth.x,r.p.y-r.truth.y),
    a.error,s===a.step?'采样':!this.busy?a.phase:'切换']
   stages.push(entry.map(x=>Number.isFinite(x)?+x.toFixed(7):typeof x==='number'?'':x).join(','))
  }
 }
 if(!this.busy)appendFileSync(file,stages.join('\n')+'\n')
 return v
}
