import {motors,design,shoulder,envelope,mass} from '../../web/power25.mjs'
import {link} from '../../web/control25.mjs'
import b from '../../web/sim24/balanceP3.mjs'
import {writeFileSync,readFileSync} from 'node:fs'
const out='docs/SIM25/'
function csv(n,h,a){
 writeFileSync(out+n+'.csv','\ufeff'+h+'\n'+a.map(r=>r.map(x=>typeof x==='number'?+x.toFixed(6):x).join(',')).join('\n')+'\n')
}
const travel=[],arm=[],wrist=[],linkage=[],work=[],guard=[]
for(const [i,m] of motors.entries()){
 for(const scale of [.85,1])for(const bus of [10.2,10.5,11.1,12.6])for(const speed of [.15,.20,.24,.27,.32,.40]){
  const max=envelope(i,speed,bus-.6,scale)
  for(const slope of [0,5,10]){
   const a=slope*Math.PI/180,need=12.5*(9.81*(Math.sin(a)+.055*Math.cos(a))+.35)*.370/(4*Math.PI)
   travel.push([m.id,scale,bus,speed,slope,max,need,max-need,+(max>=need)])
  }
 }
 for(const ratio of [45,60,75])for(const friction of [.045,.09,.14])for(const slide of [0,.109,.218])for(const grams of [0,90,150])for(const drag of [.185,.255]){
  const {motor}=design(i,.85)
  const need=Math.max(...Array.from({length:66},(_,a)=>shoulder(a,slide,grams*.001,friction,ratio)))+drag-.185
  const rpm=.35*ratio/6,amps=need/(motor.K*motor.eta)+.35,U=motor.R*amps+motor.K*rpm*Math.PI/30
  arm.push([m.id,ratio,friction,slide,grams,drag,need,rpm,amps,U,+(!slide&&amps<=1.95&&need<=.88&&U<=9.9)])
 }
}
const ref=readFileSync('docs/SIM24/BR/damper/tube-motor.csv','utf8').split(/\r?\n/).map(x=>x.split(',')).find(q=>q[0]==='298'&&q[1]==='60'&&q[3]==='试配')
const jaw=+ref[8]
if(!(jaw>28&&jaw<29))throw Error('grip load')
for(const [ratio,rated,w] of [[210,117,.45],[298,83,.45],[380,64,.44]])
 for(const bus of [10.2,10.5,11.1,12.6])for(const eta of [.55,.65,.75])for(const type of ['卷扬','夹爪']){
  const factor=Math.min(1,(bus-.6)/12),rpm=rated*factor*.90,avail=w*30000/(Math.PI*rated)*factor
  const need=type==='卷扬'?1.5*9.81*(b.wrist+.15)*4/(2*eta):jaw,cmd=type==='卷扬'?80:60
  wrist.push([type,ratio,bus,eta,cmd,rpm,need,avail,avail-need,+(rpm>=cmd&&avail>=need+(type==='卷扬'?0:10))])
 }
for(const hz of [5,8,10,15])for(const baud of [115200,460800,921600])for(const ms of [20,45,90,140]){
 const l=link(baud,hz,ms)
 linkage.push([baud,hz,ms,l.tx,l.latency,l.load,+l.ok])
}
// Nonpreemptive, fixed priority, one RT core. Durations in microseconds are test inputs.
for(const [profile,tasks] of [
 ['单核同队列',[[2000,240],[5000,400],[10000,450],[125000,45000]]],
 ['单核切片',[[2000,240],[5000,400],[10000,450],[2500,900]]],
 ['分离视觉',[[2000,240],[5000,400],[10000,450],[125000,150]]]
])for(const load of [1,1.5,2]){
 let q=[],max=0,miss=0,t=0
 const next=tasks.map(()=>0)
 while(t<10000000||q.length){
  for(let k=0;k<tasks.length;k++)while(next[k]<=t&&next[k]<10000000){
   q.push([k,next[k]]);next[k]+=tasks[k][0]
  }
  if(!q.length){t=Math.min(...next);continue}
  q.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  const [k,start]=q.shift();t+=tasks[k][1]*load
  if(!k){miss+=+(t-start>2000);max=Math.max(max,t-start)}
 }
 work.push([profile,load,tasks.reduce((s,[p,d])=>s+d*load/p,0),5000,miss,max])
}
csv('drive','电机,力矩系数,母线V,带速,坡度,可用Nm,所需Nm,裕量Nm,模型内',travel)
csv('shoulder','电机,蜗轮比,摩擦,行程m,载荷g,预紧Nm,最坏输入Nm,输入rpm,电流A,端电压V,收腕且模型内',arm)
csv('wrist','类型,速比,母线V,卷扬效率,指令rpm,低位rpm,所需mNm,可供mNm,裕量mNm,筛查',wrist)
csv('link','波特率,帧率,计算ms,传输ms,端到端ms,链路负载,筛查',linkage)
csv('cpu','架构,耗时倍率,负载率,控制周期,超时,最慢us',work)
console.log('mass',mass,'arm',arm.filter(a=>a[1]===60&&!a[3]&&a[4]===150&&a[2]===.14&&a[5]===.255))
console.log('W',wrist.filter(a=>a[2]===10.5&&a[3]===.55&&a[9]),'cpu',work)
