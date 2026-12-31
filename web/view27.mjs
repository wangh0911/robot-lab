import * as T from './vendor/three.module.min.js'
import {makeSoftware} from './software.mjs'
import {assembly} from './bridge27.mjs'
import {make24} from './model24.mjs'
export function studio(canvas){
 const scene=new T.Scene(),render=makeSoftware(canvas),model=make24(scene,assembly)
 const eye=new T.PerspectiveCamera(34,canvas.width/canvas.height,.01,8)
 const arm={angle:0,slide:0,gap:.65}
 model.pose({truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[arm,arm],tilt:0,pan:0})
 const orig=model.root.children.map(m=>m.matrix.clone())
 function paint(i,sep,angle,pitch){
  model.isolate(13,11)
  const dist=[1.42,1.52+sep*.003,.75+sep*.001,1.1+sep*.003,.86+sep*.001,1.2,.67][i]
  const y=[.323,.325,.535,.30,.235,.22,.27][i],x=i===6?.157:0
  eye.position.set(x+Math.sin(angle)*Math.cos(pitch)*dist,y+Math.sin(pitch)*dist,Math.cos(angle)*Math.cos(pitch)*dist)
  eye.lookAt(x,y,0)
  assembly.instances.forEach((e,j)=>{
   let m=model.root.children[j],v=e.vec
   if(i===2)m.visible&&=e.family==='头部'
   if(i===3)m.visible&&=['外壳','防脱'].includes(e.family)
   if(i===4)m.visible&&=e.family==='电气仓'||/^E0[2346789]|^E10/.test(e.id)
   if(i===5)m.visible&&=e.family==='骨架'||e.tag==='P05-1'
   if(i===6)m.visible&&=/^(K|F|B)?C03/.test(e.tag)
   m.matrix.copy(orig[j])
   if(i>0&&v){
    let scale=[0,2.2,.58,1.55,1,0,.62][i]
    if(i===1&&e.family==='头部')scale=.5
    if(i===1&&e.tag==='C04-1')v=[-1.55,.33,-.05]
    if(i===1&&e.family==='骨架')scale=.19
    if(i===1&&e.family==='电气仓')scale=.3
    if(i===4&&e.tag==='E27')v=[-.9,1.25,0]
    if(i===2&&e.tag.startsWith('H08-'))v=[0,.78,.45]
    if(i===4&&e.tag==='P05-1')v=[0,-.7,0]
    if(i===4&&e.tag==='E27-F')v=[0,-1,0]
    if(i===6)v=[v[0]-1,0,v[2]]
    if(i===3&&e.tag.startsWith('K'))scale*=1.27
    if(i===6&&e.tag.startsWith('K'))v=[.7,0,0]
    v.forEach((u,d)=>m.matrix.elements[12+d]+=sep*scale*u)
   }
   m.matrixWorldNeedsUpdate=true
  })
  eye.updateMatrixWorld();scene.updateMatrixWorld(true);render.render(scene,eye)
  return (tag,local=[0,0,0])=>{
   const obj=model.root.children[assembly.instances.findIndex(e=>e.tag===tag)]
   if(!obj||!obj.visible)throw Error('图号不可见 '+tag)
   const p=new T.Vector3(...local).applyMatrix4(obj.matrixWorld).project(eye)
   return [(1+p.x)*canvas.width/2,(1-p.y)*canvas.height/2]
  }
 }
 return paint
}
export function viewer(canvas){
 const paint=studio(canvas),slider=document.querySelector('#split')
 let angle=.5,pitch=.25,layer=0,pending=false,move=null
 const buttons=[...document.querySelectorAll('#layers button')]
 function redraw(){if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;paint(layer,+slider.value,angle,pitch)})}}
 function show(i){
  layer=i;buttons.forEach((b,j)=>b.classList.toggle('on',i===j))
  angle=[.65,.77,.51,.77,.35,.59,1.04][i];pitch=[.24,.4,.41,.51,.56,.52,.34][i]
  slider.disabled=i===0||i===5;slider.parentElement.style.visibility=slider.disabled?'hidden':'visible'
  slider.oninput()
 }
 slider.oninput=()=>{document.querySelector('#amount').textContent=slider.value+'%';redraw()}
 buttons.forEach((b,j)=>b.onclick=()=>show(j))
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move=[e.clientX,e.clientY,angle,pitch]}
 canvas.onpointermove=e=>{if(!move)return;angle=move[2]+(move[0]-e.clientX)*.012;pitch=Math.max(-1.25,Math.min(1.25,move[3]+(e.clientY-move[1])*.012));redraw()}
 canvas.onlostpointercapture=()=>move=null
 show(1);return show
}
