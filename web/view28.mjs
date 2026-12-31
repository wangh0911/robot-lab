import * as T from './vendor/three.module.min.js'
import {assembly,make28} from './bridge28.mjs'
import {Rasterizer,buffer} from './software.mjs'
import {Gesture} from './express28.mjs'

export function stage(el,signal){
 const scene=new T.Scene(),model=make28(scene),cam=new T.PerspectiveCamera(32,1,.01,9)
 const sun=new T.DirectionalLight(0xfff8e7,2)
 sun.position.set(-2,4,3)
 scene.add(new T.HemisphereLight(0xffffff,0xffe9d2,2.08),sun)
 let gl=null,ctx,raster,frame
 if(!new URLSearchParams(location.search).has('cpu')){
  const context=el.getContext('webgl2',{alpha:true,antialias:true})
  if(context)gl=new T.WebGLRenderer({canvas:el,context,alpha:true,antialias:true})
 }
 if(!gl){ctx=el.getContext('2d');raster=new Rasterizer()}
 const presets=[[.37,.17,1.47,.322],[.09,.04,.43,.532],[3.55,.29,1.51,.315],[.72,.3,1.92,.344]]
 let [yaw,pitch,d,y]=presets[0],dirty=true,last=0,drag=null,view=0
 const arm={angle:0,slide:0,gap:.6}
 const r={truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[arm,arm],tilt:0,pan:0}
 const g=new Gesture()
 let mode='idle',playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,t=0,opening=0,target=0
 const offset=new T.Matrix4()
 const ctl={
  renderer:gl?'WebGL 2':'CPU 三维',
  get playing(){return playing},
  toggle(){playing=!playing;dirty=true},
  show(m){mode=m;t=0;dirty=true},
  set(v,split=0){
   view=v;[yaw,pitch,d,y]=presets[v];target=v===3?1:split;dirty=true
   el.parentNode.dataset.face=v===1?'1':'0'
  }
 }
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
 el.onpointermove=e=>{
  if(!drag)return
  yaw=drag[2]-(e.clientX-drag[0])*.009;pitch=Math.min(1.42,Math.max(-1.28,drag[3]+(e.clientY-drag[1])*.009));dirty=true
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>drag=null
 el.onwheel=e=>{e.preventDefault();d=Math.max(.39,Math.min(3,d*Math.exp(e.deltaY*.001)));dirty=true}
 new ResizeObserver(()=>dirty=true).observe(el)
 function render(now){
  requestAnimationFrame(render)
  if(document.hidden||(!dirty&&(!playing||now-last<(gl?32:65)))||!el.clientWidth)return
  const dt=Math.min(.1,(now-last)*.001);last=now;dirty=false
  const w=el.clientWidth,h=el.clientHeight,scale=gl?Math.min(devicePixelRatio,1.65):Math.min(1.3,900/w)
  const W=Math.round(w*scale),H=Math.round(h*scale)
  if(el.width!==W||el.height!==H||(!gl&&!frame)){
   if(gl)gl.setSize(W,H,false)
   else {el.width=W;el.height=H;frame=buffer(W,H)}
   cam.aspect=W/H;cam.updateProjectionMatrix()
  }
  if(playing)t+=dt
  const f=g.advance(mode,t,playing?dt:0)
  model.pose(r,f)
  opening=playing?opening+Math.sign(target-opening)*Math.min(dt*2.6,Math.abs(target-opening)):target
  const all=view===3
  model.face.visor.visible=model.face.chest.visible=!all
  if(opening>0)assembly.instances.forEach((e,j)=>{
   const obj=model.root.children[j]
   if(!obj.visible)return
   const tag=e.tag||e.id,b=tag.startsWith('B28'),duct=/^[DS]28/.test(tag)
   if(!all&&!duct&&!/^C02|^B28.*-1$|^C05|^[BF]C02/.test(tag))return
   const v=e.vec||[0,0,0]
   let [x,y,z]=v.map(n=>n*108)
   if(duct){z=tag==='S28'?-171:-84;if(!all)x=tag==='S28'?133:32}
   if(/^(C02|[BF]C02)/.test(tag)){z=-230;x=all?0:198}
   if(b){z=v[2]*265;if(!all)x=198}
   if(/^C05/.test(tag)){z=-125;x=all?0:82}
   if(/^H28/.test(tag))x=v[0]*155
   obj.matrix.premultiply(offset.makeTranslation(x*opening,y*opening,z*opening))
   obj.matrixWorldNeedsUpdate=true
  })
  const dist=d*Math.max(1,(view===1?1.32:view===0?1.25:1.19)/cam.aspect)
  cam.position.set(dist*Math.sin(yaw)*Math.cos(pitch),y+dist*Math.sin(pitch),dist*Math.cos(yaw)*Math.cos(pitch))
  cam.lookAt(0,y,0)
  if(gl)gl.render(scene,cam)
  else{
   raster.draw(scene,cam,frame,null)
   for(let i=0;i<frame.pixels.length;i++)if(frame.depth[i]<=1/cam.far+1e-6)frame.pixels[i]=0
   ctx.putImageData(frame.image,0,0)
  }
  signal(f,t)
 }
 requestAnimationFrame(render)
 return ctl
}
