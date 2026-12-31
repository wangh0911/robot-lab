import fields from './sim24/fields.mjs'
const ramps=['102e50','1d5979','148996','29ab93','80ca90','eacf65','ef9347','d84f36','a81d42']
function tint(v){
 const n=Math.max(0,Math.min(1,v))*(ramps.length-1)
 const i=Math.min(ramps.length-2,Math.floor(n)),f=n-i
 return '#'+[0,2,4].map(j=>Math.round((1-f)*parseInt(ramps[i].slice(j,j+2),16)+f*parseInt(ramps[i+1].slice(j,j+2),16)).toString(16).padStart(2,'0')).join('')
}
const palette=Array.from({length:128},(_,i)=>tint(i/127))
function print(a,txt,x,y,size,bold=false,align='left',color='#18394a'){
 a.fillStyle=color;a.textAlign=align
 a.font=`${bold?700:500} ${size}px "Microsoft YaHei",sans-serif`;a.fillText(txt,x,y)
}
export function displayField(el,which,mesh,zoom,showPeak){
 const {xy,tri,level,peak,upper,code,unit}=fields[which]
 const a=el.getContext('2d'),f=100000
 const n=xy.length/2;let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
 for(let i=0;i<n;i++){
  x0=Math.min(x0,xy[2*i]/f);x1=Math.max(x1,xy[2*i]/f)
  y0=Math.min(y0,xy[2*i+1]/f);y1=Math.max(y1,xy[2*i+1]/f)
 }
 const cx=zoom?peak[0]:(x0+x1)/2,cy=zoom?peak[1]:(y0+y1)/2
 const R=Math.min(529/(x1-x0),365/(y1-y0))*(zoom?(which===2?14:3.5):1)
 const X=v=>302+(v-cx)*R,Y=v=>226-(v-cy)*R
 const d=level.map((_,i)=>i).reduce((i,j)=>level[j]>level[i]?j:i,0)
 const bins=Array.from({length:128},()=>new Path2D()),cache=Array.from({length:40*32},()=>[])
 const cellX=x=>Math.max(0,Math.min(39,Math.floor(x/15))),cellY=y=>Math.max(0,Math.min(31,Math.floor(y/15)))
 const x=[],y=[]
 for(let i=0;i<n;i++){x.push(X(xy[i*2]/f));y.push(Y(xy[i*2+1]/f))}
 a.scale(2,2);a.fillStyle='#f4f7f6';a.fillRect(0,0,760,470)
 a.save();a.beginPath();a.rect(6,20,588,406);a.clip()
 for(let i=0;i<level.length;i++){
  let j=tri[3*i],k=tri[3*i+1],l=tri[3*i+2]
  const left=Math.min(x[j],x[k],x[l]),right=Math.max(x[j],x[k],x[l]),top=Math.min(y[j],y[k],y[l]),bottom=Math.max(y[j],y[k],y[l])
  if(left>594||right<6||top>426||bottom<20)continue
  const b=bins[Math.min(127,Math.round(level[i]*127/(upper*f)))]
  b.moveTo(x[j],y[j]);b.lineTo(x[k],y[k]);b.lineTo(x[l],y[l]);b.closePath()
  for(let v=cellX(left);v<=cellX(right);v++)for(let w=cellY(top);w<=cellY(bottom);w++)cache[40*w+v].push(i)
 }
 a.lineWidth=mesh?.37:.62
 bins.forEach((g,i)=>{a.fillStyle=palette[i];a.strokeStyle=mesh?'rgba(255,255,255,.58)':palette[i];a.fill(g);a.stroke(g)})
 if(showPeak){
  const u=X(peak[0]),v=Y(peak[1])
  a.beginPath();a.arc(u,v,6,0,Math.PI*2);a.strokeStyle='#fff';a.lineWidth=4;a.stroke()
  a.strokeStyle='#231f26';a.lineWidth=1.4;a.stroke()
  const w=u>400?u-75:u+75,t=v>85?v-39:v+38
  a.beginPath();a.moveTo(u+Math.sign(w-u)*5,v+Math.sign(t-v)*4);a.lineTo(w,t);a.stroke()
  a.fillStyle='#fff';a.fillRect(w-53,t-14,106,27)
  print(a,(level[d]/f).toFixed(3)+' '+unit,w,t+5,14,true,'center')
 }
 a.restore()
 print(a,unit==='T'?'磁通密度':'等效应力',613,61,17,true)
 print(a,unit,613,83,16)
 for(let i=0;i<128;i++){a.fillStyle=palette[i];a.fillRect(615,355-252*i/127,20,2.3)}
 for(let i=0;i<=4;i++)print(a,Number((upper*i/4).toFixed(3)),650,361-252*i/4,15)
 const bar=[.01,.02,.05,.1,.2,.5,1,2,5,10,20,50].filter(v=>v*R<114).at(-1)||.01
 a.fillStyle='#172f40';a.fillRect(24,437,bar*R,2);print(a,bar+' mm',34+bar*R,444,14,true)
 print(a,code+'   /   '+(mesh?'三角网格':'单元场')+(zoom?'   ·   近看峰值':''),572,444,14,true,'right')
 const tip=document.getElementById('localPoint')
 const initial=`峰值位置　${peak[0].toFixed(3)}，${peak[1].toFixed(3)} mm`
 tip.textContent=initial
 const select=e=>{
  const rect=el.getBoundingClientRect(),u=(e.clientX-rect.left)*760/rect.width,v=(e.clientY-rect.top)*470/rect.height
  if(u>=594||u<6||v>426||v<20){tip.textContent=initial;return}
  for(const i of cache[40*cellY(v)+cellX(u)]){
   const [j,k,l]=tri.slice(i*3,i*3+3)
   const c=(m,n)=>(x[n]-x[m])*(v-y[m])-(y[n]-y[m])*(u-x[m])
   const p=c(j,k),q=c(k,l),r=c(l,j)
   if((p>=0&&q>=0&&r>=0)||(p<=0&&q<=0&&r<=0)){
    tip.textContent=`单元 ${i+1}　·　${(level[i]/f).toFixed(3)} ${unit}　·　${(cx+(u-302)/R).toFixed(2)}，${(cy-(v-226)/R).toFixed(2)} mm`
    return
   }
  }
  tip.textContent=initial
 }
 el.onpointermove=el.onpointerdown=select
 el.onpointerleave=()=>tip.textContent=initial
}
