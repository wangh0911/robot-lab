// SIM 30. Millimetres, seconds and newtons. Force values are per finger.
// Six independent pressure channels on a single opposing screw, not six independent actuators.
export const objects={
 cup:{name:'圆杯',w:76,d:76,h:116,g:75,form:'round',mu:.54,max:4.8,color:0xe66e45},
 box:{name:'纸盒',w:68,d:104,h:48,g:90,form:'flat',mu:.51,max:4.1,color:0x418cac,stiffness:.00112},
 bottle:{name:'圆瓶',w:72,d:72,h:140,g:110,form:'round',mu:.48,max:4.7,color:0x29938b},
 oval:{name:'椭圆罐',w:86,d:62,h:88,g:85,form:'oval',mu:.52,max:4.5,color:0xd6a041},
 ball:{name:'球体',w:80,d:80,h:80,g:62,form:'sphere',mu:.56,max:4.3,color:0x92a63e},
 taper:{name:'锥形杯',w:79,d:79,h:102,g:68,form:'cone',mu:.52,max:3.9,color:0xae7399,taper:.046},
 soft:{name:'软包装',w:84,d:59,h:61,g:55,form:'flat',mu:.55,max:1.85,color:0xf09952,stiffness:.0036}
}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const cache=new Map()
export function article(key,changes={}){
 if(!Object.hasOwn(objects,key))throw new Error('未知物品')
 const o={key,stiffness:.0115,taper:0,offset:0,bias:0,center:0,...objects[key],...changes}
 if(![o.w,o.h,o.d,o.g,o.mu,o.max,o.offset,o.bias,o.center,o.stiffness,o.taper].every(Number.isFinite)||
  o.w<1||o.d<1||o.h<1||o.g<=0||o.mu<0||o.mu>1||o.max<=0||o.max>5||o.stiffness<=0||Math.abs(o.center)>45)throw RangeError('物品参数无效')
 return Object.freeze(o)
}
// Contact integration on a 3 × 16 × 14 elastic foundation. The pad centre line is y=0.
// Radius loss = local height difference between the object surface and its widest section.
export function depthLoss(o,y,z){
 const a=o.w/2+o.taper*y,b=o.d/2+o.taper*y
 if(Math.abs(y)>o.h/2||Math.abs(z)>=b)return Infinity
 if(o.form==='flat')return 0
 const q=1-(z/b)**2-(o.form==='sphere'?(2*y/o.h)**2:0)
 return q<=0?Infinity:o.w/2-a*Math.sqrt(q)
}
function table(o){
 const key=[o.form,o.w,o.h,o.d,o.taper,o.stiffness].join('/')
 if(cache.has(key))return cache.get(key)
 const cells=[]
 for(let j=0;j<3;j++)for(let iy=0;iy<14;iy++)for(let iz=0;iz<16;iz++){
  const y=(iy-6.5)*2,z=(j-1)*19.9+(iz-7.5)*1.2
  const loss=depthLoss(o,y,z)
  if(loss<=2)cells.push([j,loss])
 }
 const lut=[]
 for(let i=-85;i<=260;i++){
  const zone=[0,0,0];let area=0,peak=0
  for(const [j,loss]of cells){
   const dx=i*.01-loss
   if(dx<=0)continue
   const p=o.stiffness*dx*(1+.16*dx*dx)
   zone[j]+=p*2.4;peak=Math.max(peak,p);area+=2.4
  }
  lut.push([...zone,zone[0]+zone[1]+zone[2],area,peak*1000])
 }
 if(cache.size>=32)cache.delete(cache.keys().next().value)
 cache.set(key,lut)
 return lut
}
export function contact(o,dx){
 const a=table(o),i=clamp(dx*100+85,0,344.9999),n=Math.floor(i)
 if(dx<-.85)return [0,0,0,0,0,0]
 return a[n].map((x,k)=>x+(a[n+1][k]-x)*(i-n))
}
export function penetration(o,force){
 let lo=-.85,hi=1.76
 for(let i=0;i<22;i++){
  const mid=(lo+hi)/2
  if(contact(o,mid)[3]>force)hi=mid;else lo=mid
 }
 return hi
}
const norm=(o,acc)=>o.g*.001*acc*(1+2*Math.abs(o.center)/o.w)
export class Hand{
 constructor(o){
  this.o=o;this.time=0;this.fault='';this.offset=o.offset;this.integral=0;this.stable=0
  this.limit=Math.min(o.max-.17,4.73)
  this.rest=Math.max(1.05,norm(o,9.81)*1.52/(2*Math.max(.01,o.mu-o.taper))+.16)
  this.dx=penetration(o,this.rest)
  this.gap=clamp(o.w-2*this.dx,66,128)
  this.position=Math.min(128,o.w+2*Math.abs(o.offset)+3)
  this.target=this.rest;this.slip=0;this.v=0;this.low=0;this.raise=false;this.peak=0;this.weak=0
  this.measure(this.position)
  if(o.g>150||o.h<30||o.h>220)this.trip('质量或高度超界')
  else if(o.w+2*Math.abs(o.offset)+1>128||o.w<66||this.gap>127.95||o.w-2*this.dx<66)this.trip('开度或压缩行程不足')
  else if(Math.abs(o.offset)>4||Math.abs(o.center)>o.w*.28)this.trip('偏心超界，需重新对准')
  else if(Math.abs(o.bias)>.18||this.rest>this.limit||this.dx>=1.75||o.mu<=o.taper)this.trip('安全夹力不足，拒绝起升')
 }
 trip(s){if(!this.fault)this.fault=s;return this.fault}
 measure(gap){
  this.position=gap
  const dx=(this.o.w-gap)/2
  this.zones=[contact(this.o,dx-this.offset),contact(this.o,dx+this.offset)]
  this.forces=this.zones.map(z=>z[3])
  this.sensed=this.forces.map(f=>Math.max(0,f+this.o.bias))
  this.peak=Math.max(this.peak??0,...this.forces)
 }
 get settled(){return this.stable>=.12-1e-8&&!this.fault}
 get aperture(){return clamp((this.position-66)/62,0,1)}
 tick(dt,{acc=9.81,side=0,active=true,preview=false,friction=this.o.mu,held=false,reading=true,external=null,inject='',power=true}={}){
  if(this.fault)return
  if(![dt,acc,side,friction].every(Number.isFinite)||dt<=0||dt>.03||acc<0||friction<0||friction>1||reading!==true||inject==='lost')return this.trip('测力反馈丢失')
  if(!power)return this.trip('失电锁止，需支承物品')
  if(external!=null&&(!Number.isFinite(external)||external<66||external>128))return this.trip('指距反馈无效')
  this.time+=dt
  if(external!=null)this.measure(external)
  const o=this.o
  // Quasi-static lateral self-centring on a supported pickup. No re-centring in free space.
  if(!held){
   const diff=this.forces[1]-this.forces[0]
   this.offset-=Math.sign(this.offset)*Math.min(Math.abs(this.offset),Math.abs(diff)*dt*11,dt*8)
   this.measure(this.position)
  }
  if(inject==='one')this.sensed[0]=0
  if(inject==='bias')this.sensed[1]+=1.1
  if(this.sensed.some(s=>!Number.isFinite(s)||s>o.max||s>5)||this.forces.some(v=>v>o.max||v>5))return this.trip('夹力超限')
  if((o.w-this.position)/2+Math.abs(this.offset)>1.80)return this.trip('指垫压缩超限')
  const lower=Math.min(...this.sensed),avg=(this.sensed[0]+this.sensed[1])/2
  this.weak=held&&(lower<.25||Math.abs(this.sensed[0]-this.sensed[1])>.72)?this.weak+dt:0
  if(this.weak>=.04-1e-9)return this.trip('双指受力失衡')
  const load=norm(o,acc),mu=Math.max(0,friction-o.taper)
  const lateral=o.g*.001*Math.abs(side)*.5
  const capacity=2*mu*Math.max(0,Math.min(...this.forces)-lateral)
  this.margin=capacity-load
  if(held){
   const tangential=(load-capacity)/(o.g*.001)
   const next=Math.max(0,this.v+tangential*dt)
   const span=tangential<0&&next===0?Math.min(dt,this.v/-tangential):dt
   this.slip+=500*(this.v+next)*span;this.v=next
   if(this.slip>=12)return this.trip('滑移超 12 mm，判失持')
   if(active&&this.slip>=2)return this.trip('滑移超 2 mm，停车保压')
  }
  // Feed-forward comes from the mapped obstacle zone. IMU and slip terms are causal.
  const dynamic=norm(o,preview?Math.max(18,acc):acc)*1.28/(2*Math.max(.02,o.mu-o.taper))+.15+lateral
  this.target=held&&active?Math.min(this.limit,Math.max(this.rest,dynamic+Math.min(this.slip*4+this.v*40,3.6))):this.rest
  this.raise=this.target>this.rest+.02
  this.low=held&&active&&capacity<norm(o,9.81)*1.08?this.low+dt:0
  if(this.low>.09)return this.trip('静态防滑余量不足')
  const err=this.target-avg
  if(Math.abs(err)<.8)this.integral=clamp(this.integral+err*dt,-.16,.16)
  const dx=(o.w-this.position)/2
  const stiffness=Math.max(.9,(contact(o,dx+.01)[3]-contact(o,dx-.01)[3])/.02)
  const rate=clamp((err*31+this.integral*40)/stiffness,-4,4)
  this.command=clamp(this.position-rate*dt,66,128)
  if(external==null)this.measure(this.command)
  this.stable=lower>.4&&Math.abs(err)<.105&&Math.abs(this.sensed[0]-this.sensed[1])<.22?this.stable+dt:0
 }
 sample(){
  const compression=this.zones.map((z,i)=>z.slice(0,3).map((f,j)=>f?clamp((this.o.w-this.position)/2+(i?1:-1)*this.offset-depthLoss(this.o,this.o.taper?13:0,j===1?0:10.9),0,1.8):0))
  return {compression,gap:this.position,offset:this.offset,forces:[...this.sensed],zones:this.zones.map(z=>z.slice(0,3)),area:this.zones.reduce((s,z)=>s+z[4],0),target:this.target,slip:this.slip,margin:this.margin??0,boost:this.raise,ready:this.settled,fault:this.fault}
 }
}
