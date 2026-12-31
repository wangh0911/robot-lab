// Depth, RGB and estimated optical pose only. World coordinates in metres.
const pi=Math.PI
const bounds=(pts,a=0)=>{
 const c=Math.cos(a),s=Math.sin(a)
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
 for(const [x,y] of pts){
  const u=c*x+s*y,v=c*y-s*x
  l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v)
 }
 const w=r-l,d=b-t
 return {x:((r+l)*c-(t+b)*s)/2,y:((r+l)*s+(t+b)*c)/2,w,d,angle:a,area:w*d}
}
function fitted(pts){
 let best=bounds(pts)
 for(let n=-45;n<45;n++){
  const trial=bounds(pts,n*pi/180)
  if(trial.area<best.area*.999)best=trial
 }
 const {x,y,w,d,angle}=best,c=Math.cos(angle),s=Math.sin(angle)
 let corners=0
 for(const [i,j] of pts){
  const u=((i-x)*c+(j-y)*s)*2/w,v=((j-y)*c-(i-x)*s)*2/d
  if(u*u+v*v>1.13)corners++
 }
 return {...best,ratio:corners/pts.length}
}
export const median=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)]
export function reconstruct(pts,rect,pixel){
 if(pts.length<36||!(pixel>0&&pixel<.006))return null
 const heights=pts.map(p=>p[2]).sort((a,b)=>b-a)
 const peak=heights[Math.floor(heights.length*.006)]
 const top=pts.filter(a=>a[2]>=peak-.0021)
 if(top.length<4||!(peak>.03&&peak<.161))return null
 const core=pts.filter(a=>a[2]>peak*.20&&a[2]<peak*.85)
 let fit=fitted(top),{x,y,w,d,ratio,angle}=fit
 const span=rect[2]*pixel,small=Math.max(w,d)<span*.70
 let kind='平面',family='box'
 if(small&&core.length>10){
  // A cap and a curved crown differ in how fast the cross-section grows near the top.
  const crown=bounds(pts.filter(a=>a[2]>peak*.88))
  const ball=Math.abs(peak-span)<.013&&Math.max(w,d)<.54*peak&&Math.max(crown.w,crown.d)>.53*peak
  kind=ball?'球面':'窄颈';family=ball?'ball':'bottle'
  if(ball){
   const radius=peak/2
   // Least squares centre with the vertical centre constrained by the support plane.
   let xx=0,yy=0,xy=0,xb=0,yb=0
   for(const [X,Y,H] of pts){
    const i=X-x,j=Y-y,k=(i*i+j*j+(H-radius)**2-radius**2)/2
    xx+=i*i;yy+=j*j;xy+=i*j;xb+=i*k;yb+=j*k
   }
   const det=xx*yy-xy*xy
   if(det<=1e-12)return null
   x+=(xb*yy-yb*xy)/det;y+=(yb*xx-xb*xy)/det
   w=d=peak
  }else{
   const radii=core.filter(p=>p[2]<peak*.72).map(a=>Math.hypot(a[0]-x,a[1]-y))
   if(!radii.length)return null
   w=d=2*median(radii)
  }
  angle=0
 }else if(ratio<.06&&top.length>20){
  const b=bounds(top)
  w=b.w+.48*pixel;d=b.d+.48*pixel;x=b.x;y=b.y;angle=0
  if(Math.abs(w-d)<.006){
   kind='圆截面';family='cup'
   const radii=core.map(a=>Math.hypot(a[0]-x,a[1]-y))
   w=d=radii.length?2*median(radii):(w+d)/2
  }else{kind='椭圆';family='oval'}
 }else{w+=.32*pixel;d+=.32*pixel}
 if(![x,y,w,d,peak].every(Number.isFinite)||Math.min(w,d)<.028||Math.max(w,d)>.25)return null
 return {key:'样',kind,family,x,y,dx:w,dy:d,peak,angle,score:top.length>20?.97:.86,rect,count:pts.length,top:top.length,
  cloud:pts.filter((_,i)=>i%Math.max(1,Math.ceil(pts.length/620))===0).map(a=>a.map((v,i)=>Math.round((v-(i===0?x:i===1?y:0))*1000)))}
}
export function scan(frame){
 const {w,h,f,pose:p,depth,rgba}=frame,C=Math.cos(p.tilt),S=Math.sin(p.tilt),u=Math.cos(p.yaw),v=Math.sin(p.yaw)
 const mask=new Uint8Array(w*h),q=new Int32Array(w*h),heights=new Float32Array(w*h),out=[]
 for(let y=0;y<h;y++){
  const dy=S+C*(h/2-y-.5)/f
  if(dy>=0)continue
  for(let x=0;x<w;x++){
   const i=y*w+x,z=Math.round(depth[i]*1000)/1000,ht=p.height+dy*z
   if(z>.18&&z<=2.5&&ht>.007&&ht<.168){mask[i]=1;heights[i]=ht}
  }
 }
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue
  let n=1,x0=w,x1=0,y0=h,y1=0
  q[0]=i;mask[i]=0
  for(let j=0;j<n;j++){
   const k=q[j],x=k%w,y=Math.floor(k/w)
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   for(const t of [k-1,k+1,k-w,k+w])if(mask[t]&&Math.abs(depth[t]-depth[k])<.047){mask[t]=0;q[n++]=t}
  }
  if(n<60||n>72000||x0<2||x1>w-3||y0<2||y1>h-3||x1-x0<7)continue
  const pts=[],hue=[0,0,0];let sum=0
  for(let j=0;j<n;j++){
   const k=q[j],z=Math.round(depth[k]*1000)/1000,dy=(h/2-Math.floor(k/w)-.5)/f
   const fw=z*(C-S*dy),side=z*(k%w+.5-w/2)/f
   pts.push([p.x+fw*u+side*v,p.y+fw*v-side*u,heights[k]])
   sum+=z
   for(let c=0;c<3;c++)hue[c]+=rgba[k*4+c]
  }
  const g=reconstruct(pts,[x0,y0,x1-x0+1,y1-y0+1],sum/n/f)
  if(g)out.push({...g,rgb:hue.map(a=>Math.round(a/n))})
 }
 return out
}
export function fuse(samples){
 if(samples.length!==3)return null
 const g={...samples[1]}
 let spread=0
 for(const k of ['x','y','dx','dy','peak','angle']){
  const list=samples.map(a=>a[k])
  if(!list.every(Number.isFinite))return null
  g[k]=median(list)
  const span=Math.max(...list)-Math.min(...list)
  if(k!=='angle')spread=Math.max(spread,span)
  if(span>(k==='angle'?.085:k==='peak'?.004:.006))return null
 }
 if(samples.some(a=>a.family!==g.family||a.top<16))return null
 return {...g,spread}
}
