import {assembly as prior} from './bridge27.mjs'
import * as T from './vendor/three.module.min.js'
import data from './parts28.mjs'
import {profile29} from './profile29.mjs'
import {make24,transform} from './model24.mjs'
import {expression,Gesture} from './express28.mjs'
const {tread,...parts}=data
const p7={parts:{...prior.parts,...parts,tread28:tread},instances:[
 ...prior.instances.filter(e=>!['C07','H07'].includes(e.id)).map(e=>e.id==='T14'?{...e,geo:'tread28'}:e),
 ...Object.entries(parts).map(([tag,p])=>({id:'V28'+tag,tag,geo:tag,family:p.family,vec:p.vec,side:0,joint:p.joint,mat:[1,0,0,0,0,1,0,0,0,0,1,0]}))
]}
import delta from './parts29.mjs'
const changed=['T03','T09','T14']
export const assembly={parts:{...p7.parts,...delta.parts},instances:[
 ...p7.instances.filter(e=>!changed.includes(e.id)),
 ...delta.layout.map(([tag,id,x,y,z])=>({tag,id,side:0,joint:'fixed',mat:id==='T09'&&x<0?[0,0,1,x,0,-1,0,y,1,0,0,z]:[0,0,-1,x,0,1,0,y,1,0,0,z]}))
]}
const unit=new T.BoxGeometry(1,1,1),disk=new T.CircleGeometry(1,28)
function piece(holder,geo,color,x,y,z,w,h,a=0){
 const obj=new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide}))
 obj.scale.set(w,h,.13);obj.rotation.z=a;obj.position.set(x,y,z);holder.add(obj);return obj
}
function rounded(w,h,r){
 const x=-w/2,y=-h/2,s=new T.Shape()
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r)
 s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
 s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y)
 return new T.ShapeGeometry(s,7)
}
function face(root){
 const visor=new T.Group(),chest=new T.Group();root.add(visor,chest)
 visor.matrixAutoUpdate=false
 const pivot={mat:[1,0,0,0,0,1,0,535,0,0,1,0],joint:'head'}
 const eyes=[]
 // Paired river-stone eyes leave the two measured optical cones clear.
 for(const sign of [-1,1]){
  const X=68*sign,g=new T.Group();g.position.set(X,1,61);visor.add(g)
  const oval=piece(g,disk,0x90ffdb,0,0,0,10,13)
  const pupil=piece(g,disk,0x123337,0,-.4,.15,5.3,7.3)
  const light=piece(g,disk,0xffffff,-2.5,4,.32,2.9,3.35)
  const bar=piece(g,rounded(24,5,2.5),0xffffff,0,0,.1,1,1)
  const bar2=piece(g,rounded(24,5,2.5),0xffffff,0,0,.1,1,1)
  const curve=new T.Shape()
  curve.moveTo(-14,-2);curve.bezierCurveTo(-11,14,11,14,14,-2);curve.bezierCurveTo(14,-6,11,-6,9,-3)
  curve.bezierCurveTo(5,6,-5,6,-9,-3);curve.bezierCurveTo(-11,-6,-14,-6,-14,-2)
  const arc=piece(g,new T.ShapeGeometry(curve,18),0x92ffdd,0,-1,0,1,1)
  const brow=piece(visor,rounded(19,2,1),0x699795,X,24,59.4,1,1,-sign*.08)
  for(let j=0;j<3;j++)piece(visor,rounded(2.6,7,1.25),0xffa469,sign*(92+4.5*j),-12,59.1,1,1,-.29)
  piece(visor,rounded(22,3,1.5),0x458079,sign*89,-28,58.4,1,1)
  eyes.push({oval,pupil,light,bar,bar2,arc,brow,g,sign})
 }
 for(const [x,z,r]of [[0,71.15,5.95],[29,69.15,7.4]]){
  piece(visor,disk,0x587573,x,0,z,r,r);piece(visor,disk,0x08191f,x,0,z+.1,r*.78,r*.78)
  piece(visor,disk,0xa1dad7,x-1,1.8,z+.21,r*.22,r*.22)
 }
 const leds=[]
 for(let i=-4;i<=4;i++)leds.push(piece(chest,rounded(7.6,6,2),0x99ffcc,i*9,201,161.15,1,1))
 // Sun over two pebbles, a printed emblem. Markings have no physical collision geometry.
 piece(chest,disk,0xf18a44,0,290,157.25,6.2,6.2)
 piece(chest,rounded(21,8,4),0x145657,-6,281,157.26,1,1,.06)
 piece(chest,rounded(14,6,3),0x32887d,11,280,157.26,1,1,-.13)
 for(const n of [-1,1]){
  piece(chest,rounded(53,3,1.5),0xd3c4ab,68*n,320,157.1,1,1)
  for(let j=0;j<3;j++)piece(chest,rounded(5,15,2.5),0x365d58,(65+j*9)*n,377,157.15,1,1,-.42)
 }
 return {visor,chest,apply(a,yaw,tilt){
  transform(visor.matrix,pivot,0,0,0,yaw,tilt);visor.matrixWorldNeedsUpdate=true
  for(const e of eyes){
   const {oval,pupil,light,arc,bar,bar2,brow,sign}=e
   e.g.position.x=sign*68+a.x;e.g.position.y=1+a.y
   oval.visible=a.shape==='oval'
   pupil.visible=light.visible=oval.visible&&a.eye>.32
   oval.scale.y=a.eye*13;pupil.scale.y=a.eye*7.4;light.position.y=a.eye*4
   bar.visible=['line','cross'].includes(a.shape);bar2.visible=a.shape==='cross';arc.visible=a.shape==='arc'
   bar.rotation.z=bar2.visible?.78:0;bar2.rotation.z=-.78
   brow.position.y=24+2*a.brow;brow.rotation.z=-sign*(.06+.17*a.brow)
   for(const m of [bar,bar2,oval,arc])m.material.color.set('#'+a.color)
  }
  leds.forEach((m,i)=>m.material.color.set('#'+a.color).multiplyScalar(.025+.975*a.lights[i]))
 }}
}
export function make29(scene){
 const model=make24(scene,assembly),f=face(model.root),gesture=new Gesture()
 const time=()=>performance.now()/1000
 let active,epoch=0
 let last=time()
 assembly.instances.forEach((e,j)=>{
  const o=model.root.children[j]
  if(!o.isMesh)return
  const k=e.tag||e.id
  const paint=k.startsWith('H06-W')?'112c34':/^(H05-R|C0[12]-1|C04-1)/.test(k)?'f7e7c8':
   /^(C0[38]-A|H05-L|T03-|A01-|P07-)/.test(k)?'258780':
   /^(C0[38]-B|T02-|H03-)/.test(k)?'e4d0a8':
   /^(T08-|T14-)/.test(k)?'27373a':
   /^(S01-|S02-|W0|B0|T01-|P09-|H0[129]-|H10-)/.test(k)?'34555a':null
  if(paint){o.material=o.material.clone();o.material.color.set('#'+paint)}
 })
 const pose=model.pose.bind(model)
 model.pose=(r,preview)=>{
  const now=time(),q=r.ui28||{},mode=q.state||'idle'
  if(mode!==active){epoch=now;active=mode}
  const frame=preview||gesture.advance(mode,now-epoch,now-last);last=now
  // Mission camera is authoritative. Never move the sensor/physics state to animate the face.
  const animate=!!preview||q.free&&mode!=='alert'
  const pan=animate?frame.pan:r.pan,tilt=animate?frame.tilt:r.tilt
  if(!animate){gesture.pan=pan;gesture.tilt=tilt;gesture.vp=gesture.vt=0}
  pose({...r,pan,tilt});f.apply(frame,pan,tilt)
 }
 model.isolate(13,11)
 model.face=f
 return model
}
export function selectProfile(){
 const el=document.getElementById('mechanical')
 el.textContent='SIM 29 · '+profile29.mass.toFixed(3)+' kg　/　返回砾行试验场 ↗'
 if(new URLSearchParams(location.search).has('cpu'))el.href='lab29.html?cpu=1'
 return {...profile29,geometry:{make22:make29}}
}
