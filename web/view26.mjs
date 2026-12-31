import * as T from './vendor/three.module.min.js'
import {makeSoftware} from './software.mjs'

import {assembly} from './bridge26.mjs'
import {make24} from './model24.mjs'
export function viewer(canvas){
 const scene=new T.Scene(),render=makeSoftware(canvas),model=make24(scene,assembly)
 scene.background=new T.Color(0xe8efed)
 const eye=new T.PerspectiveCamera(34,1.25,.01,6)
 const arm={angle:0,slide:0,gap:.65}
 model.pose({truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[arm,arm],tilt:0,pan:0})
 const orig=model.root.children.map(m=>m.matrix.clone())
 const slider=document.querySelector('#split')
 let angle=.59,pitch=.22,layer=0,pending=false,move=null
 const buttons=[...document.querySelectorAll('#layers button')]
 const edges=new Map(),ctx=canvas.getContext('2d')
 function detail(){
  ctx.save();ctx.lineWidth=1.6;ctx.strokeStyle='rgba(10,44,51,.64)'
  for(const obj of model.root.children){
   if(!obj.visible||!obj.isMesh)continue
   if(!edges.has(obj))edges.set(obj,new T.EdgesGeometry(obj.geometry,20).attributes.position)
   const e=edges.get(obj),p=new T.Vector3()
   ctx.beginPath()
   for(let i=0;i<e.count;i++){
    p.fromBufferAttribute(e,i).applyMatrix4(obj.matrixWorld).project(eye)
    const x=(1+p.x)*canvas.width/2,y=(1-p.y)*canvas.height/2
    if(i%2)ctx.lineTo(x,y);else ctx.moveTo(x,y)
   }
   ctx.stroke()
  }
  ctx.restore()
 }
 function paint(){
  pending=false
  const dist=[1.45,1.52,.56,.56,.56,1.14][layer],y=[.322,.322,.266,.266,.266,.112][layer]
  const x=[0,0,.157,.157,-.157,0][layer]
  eye.position.set(x+Math.sin(angle)*Math.cos(pitch)*dist,y+Math.sin(pitch)*dist,Math.cos(angle)*Math.cos(pitch)*dist)
  eye.lookAt(x,y,0);eye.updateMatrixWorld();scene.updateMatrixWorld(true);render.render(scene,eye)
  if((layer===3&&Math.sin(angle)<-.2)||(layer===4&&Math.sin(angle)>.2))detail()
 }
 function redraw(){if(!pending){pending=true;requestAnimationFrame(paint)}}
 function position(){
  model.isolate(13,11)
  const i=layer,sep=+slider.value
  document.querySelector('#amount').textContent=sep+' mm'
  assembly.instances.forEach((e,j)=>{
   const panel=/^C0[38]-[AB]$/.test(e.tag),m=model.root.children[j]
   if(i===5)m.visible&&=/^(T|P0[12345])/.test(e.id)
   else if(i>=2)m.visible&&=panel&&e.id===(i===4?'C08':'C03')
   if(panel){
    m.matrix.copy(orig[j])
    m.matrix.elements[12]+=(i===1?sep*2.35:0)*Math.sign(e.mat[3])
    m.matrix.elements[14]+=(i>0&&i<5?sep/2:0)*(e.tag.endsWith('A')?-1:1)
    m.matrixWorldNeedsUpdate=true
   }
  })
  redraw()
 }
 function show(i){
  layer=i;buttons.forEach((b,j)=>b.classList.toggle('on',i===j))
  angle=[.65,.54,1.53,-1.3,1.3,.66][i];pitch=[.24,.32,.05,.22,.22,.4][i]
  slider.disabled=i===0||i===5;slider.parentElement.style.visibility=slider.disabled?'hidden':'visible'
  position()
 }
 slider.oninput=position
 buttons.forEach((b,j)=>b.onclick=()=>show(j))
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move=[e.clientX,e.clientY,angle,pitch]}
 canvas.onpointermove=e=>{if(!move)return;angle=move[2]+(move[0]-e.clientX)*.012;pitch=Math.max(-1.25,Math.min(1.25,move[3]+(e.clientY-move[1])*.012));redraw()}
 canvas.onlostpointercapture=()=>move=null
 show(0);return show
}