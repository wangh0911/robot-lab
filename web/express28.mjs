// Presentation-only signals. No motor, microphone or controller writes.
export const states={
 idle:['待命','柔和呼吸','74f4d0','小砾在等你。缓慢环顾，间歇眨眼。'],
 listen:['聆听','双向脉冲','64daff','稍稍抬头，眼睛睁大，等待清晰指令。'],
 search:['寻找','左右扫描','86cfff','先移视线，再转动头部，模拟搜寻目标。'],
 carry:['搬运','中间常亮','83ecc3','视线下移，保持专注。配送中由视觉任务控制云台。'],
 happy:['完成','三段欢呼','91ffc6','弯起眼睛，轻轻点两次头。'],
 yield:['礼让','左右交替','ffc267','收住动作，让出通路。恢复通行由原导航系统判断。'],
 service:['检修','对称分段','ceb1ff','头部回正，保持检修锁定。完成检查后仍需重新授权。'],
 alert:['警报','红色常亮','ff5e50','暂停拟人动作，保留红灯和交叉眼。不会自行解除停车。']
}
export function stateOf(h,listening=false){
 const r=h.r,j=h.job,u=r.armGuard?.io
 if(r.lock||r.armGuard?.fault||r.sensor25?.fault||h.thermal?.alarm||u?.afterDrop||u?.lockOK===false)return 'alert'
 if(u?.service||u?.witnessOK===false||u?.lockCount!==undefined&&u.lockCount!==16||u?.coverLatched===false||u?.ductOK===false)return 'service'
 if(r.yielding||r.slam?.lost||j.paused)return 'yield'
 if(h.busy)return j.lifted||['carry','park','down','open','raise','back'].includes(j.step)?'carry':'search'
 if(listening)return 'listen'
 return j.success?'happy':j.finished?'yield':'idle'
}
export function expression(mode,t){
 const s=Math.sin,c=Math.cos,p=Math.PI,cycle=t%5.6
 const blink=Math.max(0,1-Math.abs((t+.72)%3.76-2.55)/.132)
 let x=0,y=0,pan=0,tilt=0,eye=1,shape='oval',brow=0
 const lights=Array.from({length:9},(_,i)=>{
  switch(mode){
   case 'alert':return 1
   case 'search':return .12+.88*Math.exp(-((i-4-4*s(1.7*t))**2)/2)
   case 'happy':return .45+.55*(.5+.5*c(5*t-.65*i))
   case 'yield':return i===4?0:((i<4)===(s(4*t)>0)?1:.12)
   case 'service':return i%2===0?1:.03
   case 'carry':return Math.abs(i-4)<3?1:.15
   case 'listen':return .28+.72*(.5+.5*c(5*t-1.3*Math.abs(i-4)))
   default:return .30+.70*(.5+.5*s(t*1.85))
  }
 })
 switch(mode){
  case 'idle':pan=6*s(.82*t);tilt=2+2*s(1.45*t);x=2*s(.82*t+.6);break
  case 'listen':pan=-8+3.8*s(1.55*t);tilt=8+2*s(1.8*t);y=2;eye=1.13;brow=1;break
  case 'search':pan=29*s(1.13*t);tilt=-5+4*c(1.96*t);x=6*s(1.13*t+.48);y=-1;brow=.5;break
  case 'carry':tilt=-10+1*s(1.8*t);y=-3;eye=.72;break
  case 'happy':shape='arc';tilt=5-(cycle<3?12*s(2*p*cycle/3)**2:0);brow=1;break
  case 'yield':shape='line';tilt=-4;break
  case 'service':shape='line';break
  case 'alert':shape='cross';break
 }
 return {mode,x,y,pan,tilt,eye:Math.max(.08,eye*(1-.97*blink)),brow,shape,lights,color:states[mode][2]}
}
export class Gesture{
 constructor(){this.pan=this.tilt=this.vp=this.vt=0}
 advance(mode,t,dt){
  const f=expression(mode,t)
  if(mode==='alert'){this.vp=this.vt=0;return {...f,pan:this.pan,tilt:this.tilt}}
  for(let rem=Math.max(0,Math.min(dt,.1));rem>1e-9;rem-=.01){
   const h=Math.min(rem,.01)
   for(const [k,v]of [['pan','vp'],['tilt','vt']]){
    this[v]=Math.min(43,Math.max(-43,this[v]+Math.min(140,Math.max(-140,70*(f[k]-this[k])-16*this[v]))*h))
    this[k]+=h*this[v]
   }
  }
  return {...f,pan:this.pan,tilt:this.tilt}
 }
}
