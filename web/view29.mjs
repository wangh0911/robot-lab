import * as T from './vendor/three.module.min.js'
import {make29} from './bridge29.mjs'
import {Rasterizer,buffer} from './software.mjs'
import {expression} from './express28.mjs'
const box=new T.BoxGeometry(),rim=new T.CylinderGeometry(1,1,1,28)
const mat=color=>new T.MeshStandardMaterial({color,roughness:.86})
function shape(parent,c,x,y,z,w,h,d,geo=box){
 const mesh=new T.Mesh(geo,mat(c))
 mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh)
 return mesh
}
const tones={wood:0xe7b987,tile:0xb3cacc,hard:0xc3cec7,rug:0xaec0a2,short:0x9fb5a1,long:0x9baec0,wet:0x85b4cd}
const plane=new T.PlaneGeometry(1,1)
function surface(root,u,o){
 const cv=document.createElement('canvas'),c=cv.getContext('2d'),kind=u.p.floor
 const carpet=['rug','short','long'].includes(kind)
 const scale=512
 cv.width=1024;cv.height=Math.round(o.l*scale)
 c.fillStyle='#'+tones[kind].toString(16);c.fillRect(0,0,cv.width,cv.height)
 let seed=271
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 if(carpet){
  for(let i=0;i<cv.height*112;i++){
   c.fillStyle=rand()>.45?'#fff7ce25':'#003c331d'
   c.fillRect(rand()*cv.width,rand()*cv.height,1.4,kind==='long'?7:3)
  }
 }else if(kind==='wood'){
  for(let j=0;j<11;j++){
   c.fillStyle=j%2?'#a2552b21':'#fff2c321';c.fillRect(100*j,0,99,cv.height)
   for(let k=0;k<230;k++){c.fillStyle='#86572e16';c.fillRect(j*100+rand()*100,rand()*cv.height,.8,20+rand()*200)}
   c.fillStyle='#9b5d3e88';c.fillRect(100*j,0,1,cv.height)
   for(let h=j%2*205;h<cv.height;h+=410)c.fillRect(j*100,h,100,1)
  }
 }else{
  c.fillStyle='#42646436'
  for(let n=0;n<15;n++){c.fillRect(0,n*200,1024,2);c.fillRect(112+n*200,0,2,cv.height)}
 }
 for(const s of [-1,1]){
  const x=512+s*211
  c.fillStyle='#fffff4';c.fillRect(x-2,0,4,cv.height)
  for(let j=0;j<cv.height;j+=51){
   c.fillStyle='#547068';c.fillRect(x+4*s,j,s*(j%255?10:23),2)
  }
 }
 if(o.tag==='step'){
  c.fillStyle='#f4ead137';c.fillRect(0,0,1024,cv.height)
  c.translate(0,cv.height);c.scale(1,-1)
  c.fillStyle='#f6ad4f';c.fillRect(0,cv.height-22,1024,22)
  c.fillStyle='#fff2bf'
  for(let j=-10;j<1024;j+=31){
   c.beginPath();c.moveTo(j,cv.height);c.lineTo(j+12,cv.height-22);c.lineTo(j+27,cv.height-22);c.lineTo(j+15,cv.height);c.fill()
  }
 }
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace
 const m=new T.Mesh(plane,new T.MeshBasicMaterial({map:tex}))
 m.rotation.x=-Math.PI/2;m.position.set(0,o.y+o.h/2+.00018,o.z);m.scale.set(2,o.l,1);root.add(m)
}
function floor(root,u){
 for(const o of u.shapes){
  const {x,y,z,w,h,l,tag}=o
  const c=tag==='base'?tones[u.p.floor]:tag==='rail'?0x52636a:tag==='dip'?0x647b79:tag==='step'?0xeab063:0xe68354
  if(tag==='shoe'){
   shape(root,0xc56545,x,y-.025,z,w,.02,l)
   shape(root,0xff9560,x,y+.008,z+.046,w,.054,l*.44)
   shape(root,0x763d34,x,y+.006,z-.012,w*.8,.035,.004)
   continue
  }
  if(tag==='cable'){
   shape(root,0x263942,x,y,z,h/2,w,h/2,rim).rotation.z=Math.PI/2
   continue
  }
  shape(root,c,x,y,z,w,h,l)
  if(tag==='base'||tag==='step')surface(root,u,o)
 }
 const end=u.p.kind==='step'?u.p.height/1000:0
 if(u.p.kind==='split')shape(root,0x4e95ac,.19,.001,.545,.13,.0006,.53)
 for(const s of [-1,1]){
  shape(root,0x046857,.36*s,.0016+end,1.25,.1,.002,.019)
  shape(root,0x046857,.36*s,.06+end,1.25,.017,.12,.017)
 }
}
function contour(){
 const points=[]
 for(let i=0;i<=360;i++){
  const angle=i*Math.PI/180,s=Math.sin(angle),c=-Math.cos(angle)
  const [z,y,r]=[[-165,65,65],[105,30,30],[209,71,42]].sort(([a,b,d],[e,f,g])=>e*s+f*c+g-a*s-b*c-d)[0]
  points.push(new T.Vector3(0,y+r*c,z+r*s))
 }
 const path=new T.CurvePath()
 for(let i=1;i<points.length;i++)path.add(new T.LineCurve3(points[i-1],points[i]))
 return path
}
export function viewer(el){
 const scene=new T.Scene(),road=new T.Group(),env=new T.Group()
 scene.add(road);road.add(env)
 const camera=new T.PerspectiveCamera(31,1,.02,12),model=make29(road)
 const key=new T.DirectionalLight(0xfff9ea,1.78)
 key.position.set(-3,5,2);scene.add(key,new T.HemisphereLight(0xffffff,0xfff3de,2.2))
 let gpu,ctx,frame,raster
 const context=!new URLSearchParams(location.search).has('cpu')&&el.getContext('webgl2',{antialias:true,alpha:true})
 if(context)gpu=new T.WebGLRenderer({canvas:el,context,alpha:true,antialias:true})
 else{ctx=el.getContext('2d');raster=new Rasterizer()}
 const path=contour(),len=path.getLength()
 const marks=[],heat=[]
 for(const n of [1,-1]){
  for(let i=0;i<16;i++)marks.push(shape(model.root,i%4===0?0xf69b42:0x91afa7,215.7*n,0,0,1.4,3.2,i%4===0?12:5))
  for(const z of [-45,50,105]){
   const m=shape(model.root,0x4ac1ae,224*n,30,z,10,2,10,rim)
   m.rotation.z=Math.PI/2;heat.push(m)
  }
 }
 const arm={angle:0,slide:0,gap:0},r={truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[arm,arm],tilt:0,pan:0}
 // At zero stroke, the G02 pads span x=185..251 and z=320..380 mm.
 const load=shape(model.root,0xfda453,218,247,350,66,58,54)
 shape(load,0xffe5a7,0,.51,0,.23,.02,1)
 shape(load,0xffe5a7,0,0,.51,.23,1,.02)
 const presets=[[-.92,.24,1.91,.305],[-1.33,.17,.95,.116],[-.58,1.21,2.05,.12],[-1.45,.23,2.48,.26]]
 let selected=0,[a,h,d,y]=presets[0],grab,u,row
 function draw(){
  if(!u||!row||!el.clientWidth)return
  const W=el.clientWidth,H=el.clientHeight,k=gpu?Math.min(1.5,devicePixelRatio):Math.min(1.25,900/W)
  const w=Math.round(k*W),b=Math.round(k*H)
  if(el.width!==w||el.height!==b||!gpu&&!frame){
   if(gpu)gpu.setSize(w,b,false)
   else{el.width=w;el.height=b;frame=buffer(w,b)}
   camera.aspect=w/b;camera.updateProjectionMatrix()
  }
  const {x,y:rise,z,qx,qy,qz,qw,sides,t}=row
  r.physics.roll=sides.map(v=>v.roll)
  const q=row===u.traces.at(-1)?u.status==='locked'?'alert':u.status==='pass'?'happy':'yield':u.p.grams?'carry':'idle'
  const f=expression(q,t)
  model.pose(r,{...f,pan:0,tilt:q==='carry'?-7:0})
  model.root.position.set(x,rise,z);model.root.quaternion.set(qx,qy,qz,qw)
  load.visible=!!u.p.grams
  marks.forEach((m,i)=>{
   const l=((i%16)/16-sides[i>>4].roll*65/len+100)%1
   const p=path.getPoint(l),g=path.getTangent(l)
   m.position.y=p.y*.98+1.2;m.position.z=p.z*.994;m.rotation.x=-Math.atan2(g.y,g.z)
  })
  heat.forEach((m,j)=>{
   const force=sides[Math.floor(j/3)].forces[1+j%3]
   m.material.color.set(force>60?0xe64d34:force>32?0xf69236:0x2baca5)
   m.scale.x=m.scale.z=6+Math.min(9,force/7)
  })
  const target=new T.Vector3(0,y,selected===3?.57:z+.035).applyQuaternion(road.quaternion)
  const dist=d*Math.max(1,(selected===3?1.56:1.19)/camera.aspect)
  camera.position.set(Math.sin(a)*Math.cos(h)*dist,Math.sin(h)*dist,Math.cos(a)*Math.cos(h)*dist).add(target)
  camera.lookAt(target)
  if(gpu)gpu.render(scene,camera)
  else{
   raster.draw(scene,camera,frame,null)
   for(let i=0;i<frame.pixels.length;i++)if(frame.depth[i]<=1/camera.far+1e-6)frame.pixels[i]=0
   ctx.putImageData(frame.image,0,0)
  }
 }
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);grab=[a,h,e.clientX,e.clientY]}
 el.onpointermove=e=>{if(!grab)return;a=grab[0]-(e.clientX-grab[2])*.008;h=Math.min(1.5,Math.max(.05,grab[1]+(e.clientY-grab[3])*.008));draw()}
 el.onpointerup=el.onlostpointercapture=()=>grab=null
 el.onwheel=e=>{e.preventDefault();d=Math.max(.53,Math.min(3,d*Math.exp(e.deltaY*.001)));draw()}
 new ResizeObserver(draw).observe(el)
 return {backend:gpu?'WebGL 2':'CPU 三维',camera(i){selected=i;[a,h,d,y]=presets[i];draw()},set(test){
  u=test
  env.traverse(o=>{o.material?.map?.dispose();o.material?.dispose()});env.clear();floor(env,u)
  road.rotation.x=-u.p.grade*Math.PI/180
 },paint(row0){row=row0;draw()}}
}
