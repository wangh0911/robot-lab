// Only sampled optical returns enter reconstruction. Common optical centre is a test assumption.
export function sensor(over={}){return {unit:10,bias:0,noise:2,drop:.02,seed:25,frames:0,valid:0,fault:'',...over}}
function chroma(rgb,i){
 const r=rgb[4*i],g=rgb[4*i+1],b=rgb[4*i+2]
 return r>g*1.55&&r>b*1.5?1:b>r*1.4&&b>g*1.2?2:g>r*1.35&&g>b*1.15?3:r>b*1.5&&g>b*1.35?4:0
}
export function fuse(rgb,raw,w,h,f,pose,s){
 const out=new Float32Array(w*h),centres=new Float32Array(10000),classes=new Uint8Array(10000)
 const sx=2*f*Math.tan(Math.PI*35/180)/100,sy=2*f*Math.tan(Math.PI/6)/100
 const sin=Math.sin(pose.tilt),cos=Math.cos(pose.tilt)
 const random=()=>((s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0)/4294967296)
 s.frames++;s.valid=0
 for(let i=0;i<10000;i++){
  const x=Math.floor(w/2+(i%100-49.5)*sx),y=Math.floor(h/2+(Math.floor(i/100)-49.5)*sy)
  if(x<0||y<0||x>=w||y>=h||random()<s.drop)continue
  const p=y*w+x,ray=Math.hypot(1,(x+.5-w/2)/f,(y+.5-h/2)/f)
  const dist=raw[p]*ray
  if(!(dist>=.2&&dist<=2.5))continue
  const code=Math.round((dist*1000+s.bias+(2*random()-1)*s.noise)/s.unit)
  if(!(code>0&&code<=255))continue
  s.valid++
  const z=code*s.unit/1000/ray
  const height=pose.height+z*(sin+cos*(h/2-y-.5)/f)
  if(height<.003||height>.16)continue
  centres[i]=height;classes[i]=chroma(rgb,p)
 }
 if(!s.valid)return out
 s.heights=centres
 // Edge-aware reconstruction on saturated foreground only. Heights in a local
 // neighbourhood are projected back onto the RGB rays. No scene labels.
 for(let y=0;y<h;y++){
  const k=sin+cos*(h/2-y-.5)/f
  if(k>=0)continue
  for(let x=0;x<w;x++){
   const p=y*w+x,key=chroma(rgb,p)
   if(!key)continue
   const u=(x+.5-w/2)/sx+49.5,v=(y+.5-h/2)/sy+49.5
   let best=5,ht=0
   for(let a=Math.round(v)-2;a<=Math.round(v)+2;a++)for(let b=Math.round(u)-2;b<=Math.round(u)+2;b++){
    const i=a*100+b,d=(u-b)**2+(v-a)**2
    if(classes[i]===key&&d<best){ht=centres[i];best=d}
   }
   if(ht)out[p]=(ht-pose.height)/k
  }
 }
 return out
}
export function refine(hit,rgb,z,w,h,f,pose,rectangle,s){
 if(pose.tilt>-.68||!['杯','盒'].includes(hit.kind))return
 const box=hit.kind==='盒'
 // Require direct returns on the illuminated top. Do not use interpolated pixels as independent range votes.
 delete hit.measured
 const [left,top,width,height]=hit.rect,light=[],cloud=[],rays=[],votes=[]
 const sy=2*f*Math.tan(Math.PI/6)/100,sx=2*f*Math.tan(Math.PI*35/180)/100
 const c=Math.cos(pose.tilt),sn=Math.sin(pose.tilt),u=Math.cos(pose.yaw),v=Math.sin(pose.yaw)
 const channel=box?2:0
 const samples=new Set()
 for(let y=top;y<top+height;y++)for(let x=left;x<left+width;x++){
  const i=y*w+x
  if(!z[i]||chroma(rgb,i)!==(box?2:1))continue
  const l=rgb[4*i+channel]
  light.push(l);rays.push([x,y,l])
 }
 if(light.length<120){hit.peak=NaN;return}
 const cut=light.sort((a,b)=>b-a)[Math.floor(light.length*.08)]*.975
 for(const [x,y,l] of rays)if(l>=cut){
  const a=Math.round((x+.5-w/2)/sx+49.5),b=Math.round((y+.5-h/2)/sy+49.5)
  const idx=b*100+a
  const cx=Math.floor(w/2+(a-49.5)*sx),cy=Math.floor(h/2+(b-49.5)*sy)
  const p=cy*w+cx
  if(rgb[4*p+channel]>=cut&&chroma(rgb,p)===(box?2:1)&&s.heights[idx]&&!samples.has(idx)){
   samples.add(idx);votes.push(s.heights[idx])
  }
 }
 votes.sort((a,b)=>a-b)
 if(votes.length<6){hit.peak=NaN;return}
 const plane=votes[Math.floor(votes.length*.5)]
 if(votes.filter(a=>Math.abs(a-plane)<.007).length<votes.length*.70){hit.peak=NaN;return}
 const project=(x,y)=>{
  const k=(h/2-y-.5)/f,d=(plane-pose.height)/(sn+c*k)
  const right=(x+.5-w/2)*d/f,front=d*(c-sn*k)
  cloud.push([pose.x+front*u+right*v,pose.y+front*v-right*u])
 }
 if(box){
  for(const [x,y,l] of rays)if(l>=cut)project(x,y)
 }else{
  // Fit a round mouth from the transverse silhouette at the bright opening.
  // Its horizontal span and the upper silhouette are independent of the cargo catalogue.
  const count=new Map()
  for(const [,y,l] of rays)if(l>=cut)count.set(y,(count.get(y)||0)+1)
  const band=[...count.keys()].filter(y=>count.get(y)>width*.45)
  if(band.length<4){hit.peak=NaN;return}
  const mid=band.reduce((t,y)=>t+y,0)/band.length
  const strip=rays.filter(([,y])=>Math.abs(y-mid)<height*.12)
  const xs=strip.map(p=>p[0])
  if(!xs.length){hit.peak=NaN;return}
  const x0=Math.min(...xs),x1=Math.max(...xs),cx=(x0+x1)/2
  const planeZ=(plane-pose.height)/(sn+c*(h/2-mid-.5)/f)
  const diam=(x1-x0+1)*planeZ/f
  project(cx,mid)
  hit.x=cloud[0][0];hit.y=cloud[0][1]
  hit.dx=hit.dy=diam;hit.peak=votes[Math.floor(votes.length*.9)]
  hit.rangeVotes=votes.length
  return
 }
 if(box){
  // White portions of the printed label are accepted only with supporting local ToF returns.
  for(let y=top;y<top+height;y++)for(let x=left;x<left+width;x++){
   const p=4*(y*w+x)
   if(rgb[p]>205&&rgb[p+2]>rgb[p]&&rgb[p+1]>215){
    const idx=Math.round((y+.5-h/2)/sy+49.5)*100+Math.round((x+.5-w/2)/sx+49.5)
    if(Math.abs(s.heights[idx]-plane)<.008)project(x,y)
   }
  }
  hit.measured=rectangle?.(cloud)
 }
 const xs=cloud.map(p=>p[0]),ys=cloud.map(p=>p[1])
 const span=a=>[a.reduce((p,x)=>Math.min(p,x),Infinity),a.reduce((p,x)=>Math.max(p,x),-Infinity)]
 const [x0,x1]=span(xs),[y0,y1]=span(ys)
 hit.x=(x0+x1)/2;hit.y=(y0+y1)/2;hit.dx=x1-x0;hit.dy=y1-y0;hit.peak=box?plane:votes[Math.floor(votes.length*.9)]
 hit.rangeVotes=votes.length
}
