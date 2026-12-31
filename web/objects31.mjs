import * as T from './vendor/three.module.min.js'
import {objects} from './hand30.mjs'
import {cargo} from './loads.mjs'
// The catalogue describes one user-created physical proxy, never the remote vocabulary.
export function proxy(name,family='box',w=80,h=64,g=80,hex=0xdeb430){
 if(!Object.hasOwn(objects,family)||!name?.trim()||name.length>48||![w,h,g,hex].every(Number.isFinite)||w<55||w>150||h<36||h>155||g<10||g>800)throw RangeError('样品尺寸、名称或质量超界')
 const d=family==='oval'?w*.85:w
 if(family==='ball')h=w
 return {custom:true,name:name.trim(),family,w:w/1000,h:h/1000,d:d/1000,hex,mass:g/1000,round:!['box','soft','oval'].includes(family)}
}
export function mesh31(s,o){
 const {w,h,d,hex,family:k}=o,m=new T.Group()
 s.add(m)
 const add=(geo,y=0,c=hex)=>{
  const a=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:.78,side:T.DoubleSide}))
  a.position.y=y;m.add(a);return a
 }
 if(k==='ball')add(new T.SphereGeometry(w/2,32,20))
 else if(k==='box'||k==='soft'){
  add(new T.BoxGeometry(w,h,d))
  add(new T.BoxGeometry(w*.24,h+.0005,d+.0005),0,0xfff2bf)
 }else if(k==='bottle'){
  add(new T.CylinderGeometry(w/2,w/2,.76*h,32),-.12*h)
  add(new T.CylinderGeometry(w/4,w/2,.12*h,32),.32*h)
  add(new T.CylinderGeometry(w/4,w/4,.12*h,32),.44*h,0xffffff)
 }else{
  const a=k==='taper'?1.05:1
  add(new T.CylinderGeometry(w*a/2,w*(2-a)/2,h,44)).scale.z=d/w
  add(new T.CylinderGeometry(w*a*.44,w*a*.44,.0005,44),h/2,k==='oval'?0xe3ddd4:0x53352a).scale.z=d/w
 }
 return m
}
// Independent depth foreground. Quantize virtual range at 2 mm, no body poses or world labels.
// The local proxy envelope is matched to optically measured spans before any actuation.
export function addCandidates(r,hits){
 const {w,h,f,pose:p,depth}=r.raw31,C=Math.cos(p.tilt),S=Math.sin(p.tilt),u=Math.cos(p.yaw),v=Math.sin(p.yaw)
 const a=new Uint8Array(w*h),cloud=new Float32Array(w*h*3)
 if(!r.sensor25.valid)return
 for(let y=0;y<h;y++){
  const b=(h/2-y-.5)/f,dy=S+C*b
  if(dy>=0)continue
  for(let x=0;x<w;x++){
   const i=y*w+x,z=Math.round(depth[i]*500)/500
   if(z<.18||z>2.5)continue
   const height=p.height+dy*z
   if(height<.009||height>.165)continue
   const fw=z*(C-S*b),side=z*(x+.5-w/2)/f
   a[i]=1;cloud[i*3]=p.x+fw*u+side*v;cloud[i*3+1]=p.y+fw*v-side*u;cloud[i*3+2]=height
  }
 }
 const q=new Int32Array(w*h)
 for(let i=0;i<a.length;i++){
  if(!a[i])continue
  let n=1,top=0,x0=w,x1=0,y0=h,y1=0
  q[0]=i;a[i]=0
  for(let j=0;j<n;j++){
   const k=q[j],x=k%w,y=Math.floor(k/w)
   top=Math.max(top,cloud[3*k+2])
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   for(const t of [k-1,k+1,k-w,k+w])if(a[t]&&Math.abs(depth[t]-depth[k])<.045){a[t]=0;q[n++]=t}
  }
  if(n<60||x0<2||x1>w-3||y0<2||y1>h-3||x1-x0<7||top<.03||top>.16)continue
  // Propose any isolated low foreground, independent of the closed-set classifier.
  // Even an unsupported profile may be identified, but it cannot be picked up.
  if(r.freeVision31&&n<50000){
   const k=q[Math.floor(n/2)],z=depth[k]
   if((x1-x0)*z/f<.38&&(y1-y0)*z/f<.36)r.proposals31.push({key:null,rect:[x0,y0,x1-x0+1,y1-y0+1],x:cloud[k*3],y:cloud[k*3+1],score:1})
  }
  const shape=r.catalog31?cargo.样:null
  if(!shape||Math.abs(shape.h-top)>.006)continue
  let lo=Infinity,hi=-Infinity,bottom=Infinity,end=-Infinity,count=0
  const curved=['ball','bottle'].includes(shape.family)
  for(let j=0;j<n;j++){
   const k=q[j]*3
   if(cloud[k+2]<top-(curved?.003:.002))continue
   lo=Math.min(lo,cloud[k]);hi=Math.max(hi,cloud[k])
   bottom=Math.min(bottom,cloud[k+1]);end=Math.max(end,cloud[k+1]);count++
  }
  if(count<3)continue
  let dx=hi-lo,dy=end-bottom
  if(curved){
   const span=(x1-x0+1)*depth[q[Math.floor(n/2)]]/f
   if(Math.abs(span-shape.w)>.018)continue
   dx=dy=span
  }
  if(Math.abs(dx-shape.w)>.015||Math.abs(dy-shape.d)>.015)continue
  const x=(lo+hi)/2,y=(bottom+end)/2
  if(hits.some(t=>['杯','盒'].includes(t.key)&&Math.hypot(x-t.x,y-t.y)<.045&&Math.abs(t.peak-top)<.008&&
   Math.abs(top-cargo[t.key].h)<.008&&Math.abs(cargo[t.key].w-shape.w)<.008))continue
  hits.push({key:'样',kind:'轮廓',color:'',x,y,dx,dy,peak:top,score:.96,rangeVotes:count,rect:[x0,y0,x1-x0+1,y1-y0+1]})
 }
}
