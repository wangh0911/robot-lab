import * as T from './vendor/three.module.min.js'
import cartridge from './sim24/cartridge.mjs'
import cad from './sim24/cad.mjs'
const colors=['','314d5d','e5b770','8295a0','6f8490','98acb8','688292','d66b32','fde8b5','ffe2b2','147d78','52b1a6','fed27a','fff','bf8560']
const steps={C01:-7,C02:-15,C03:7,C04:1,C05:13,C06:17,C07:7,C08:6,C09:21,C10:0,C11:-3,C12:3,C14:-5,'W38-C':-19}
function prepare(pos,idx,color){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setIndex(idx)
 g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshStandardMaterial({color:'#'+color,side:T.DoubleSide}))
}
let content
export function buildCartridge(withWheel=false){
 content??=cartridge.map(p=>{
  const c=colors[Number(p.code.slice(1))]||'f5822e'
  const full=prepare(p.xyz,p.idx,c)
  return {full,cut:p.half?prepare(p.half.pos,p.half.idx,c):full}
 })
 const root=new T.Group()
 const nodes=content.map(({full})=>full.clone())
 root.add(...nodes)
 let wheel
 if(withWheel){
  const w=cad.parts.W33
  wheel=prepare(w.pos,w.idx,'6a8695')
  wheel.position.set(5,0,-12)
  wheel.rotation.y=-Math.PI/2
  root.add(wheel)
 }
 return {root,pose(stroke,explode=0,display=0){
  if(wheel){wheel.visible=display===2;wheel.position.z=-12-explode*23}
  cartridge.forEach(({group,code},i)=>{
   const m=nodes[i],offset=steps[code]*explode
   m.geometry=(display===0?content[i].full:content[i].cut).geometry
   m.position.z=offset+(group===1?stroke:group===2?16.8*stroke/11.08:0)
   m.scale.z=group===2?1-stroke/11.08:1
   m.position.x=({C02:5,'W38-C':6,C09:-4,C07:-9,C03:10,C12:-5}[code]||0)*explode
  })
 }}
}
