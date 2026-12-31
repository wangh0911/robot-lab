import * as T from './vendor/three.module.min.js'
import {makeSoftware} from './software.mjs'
import data from './table25.mjs'
import {assembly} from './bridge25.mjs'
import {make24} from './model24.mjs'
export function viewer(canvas){
 const scene=new T.Scene(),render=makeSoftware(canvas),model=make24(scene,assembly)
 scene.background=new T.Color(0xe8efed)
 const eye=new T.PerspectiveCamera(34,1.25,.01,6)
 const arm={angle:0,slide:0,gap:.65}
 model.pose({truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[arm,arm],tilt:0,pan:0})
 const plastics=new Set(data.materials.slice(1).flatMap(r=>r[0].split(' ')))
 let angle=.59,pitch=.22,layer=0,pending=false,move=null
 const buttons=[...document.querySelectorAll('#layers button')]
 function paint(){
  pending=false
  const dist=[1.45,.56,.54,1.14,.98,1.45][layer],y=[.322,.535,.535,.112,.266,.322][layer],z=layer===4?.14:0
  eye.position.set(Math.sin(angle)*Math.cos(pitch)*dist,y+Math.sin(pitch)*dist,z+Math.cos(angle)*Math.cos(pitch)*dist)
  eye.lookAt(0,y,z);eye.updateMatrixWorld();scene.updateMatrixWorld(true);render.render(scene,eye)
 }
 function redraw(){if(!pending){pending=true;requestAnimationFrame(paint)}}
 function show(i){
  layer=i;buttons.forEach((b,j)=>b.classList.toggle('on',i===j))
  model.isolate(13,11)
  if(i)assembly.instances.forEach((e,j)=>{
   const ok=i===5?plastics.has(e.id):[null,/^H0[2-8]/,/^H0[478]/,/^(T|P0[12345])/,/^(G|W|A0|L|D|S|B)/][i].test(e.id)
   const m=model.root.children[j];m.visible=m.visible&&ok
  })
  redraw()
 }
 buttons.forEach((b,j)=>b.onclick=()=>show(j))
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move=[e.clientX,e.clientY,angle,pitch]}
 canvas.onpointermove=e=>{if(!move)return;angle=move[2]+(move[0]-e.clientX)*.012;pitch=Math.max(-1.25,Math.min(1.25,move[3]+(e.clientY-move[1])*.012));redraw()}
 canvas.onlostpointercapture=()=>move=null
 show(0);return show
}