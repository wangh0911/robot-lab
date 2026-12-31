import * as T from './vendor/three.module.min.js'
import {assembly,make29} from './bridge29.mjs'
import {transform} from './model24.mjs'
import {profile30} from './profile30.mjs'
const unit=new T.BoxGeometry()
export function make30(scene){
 const m=make29(scene),pose=m.pose.bind(m),pads=[]
 assembly.instances.forEach((e,k)=>{
  if(e.id!=='G02')return
  const old=m.root.children[k],i=e.mat[3]<0?1:0,sign=Number(e.joint.slice(6))
  const base=new T.Group()
  old.visible=false;m.root.add(base);base.matrixAutoUpdate=false
  const add=(x,z,w,l,color)=>{
   const s=new T.Mesh(unit,new T.MeshStandardMaterial({color,roughness:.84}))
   s.position.set(x,0,z);s.scale.set(w,28,l);base.add(s);return s
  }
  add(1.3*sign,0,.4,60,0x293946)
  const ribs=[-1,0,1].map(j=>add(-.2*sign,j*19.9,2.6,19.2,0x17a899))
  pads.push(r=>{
   old.visible=false
   const a=r.arms[i],u=r.grip30?.[i],zones=u?.zones?.[sign>0?1:0]||[0,0,0]
   const pivot={joint:e.joint,mat:[1,0,0,e.mat[3],0,1,0,247,0,0,1,350]}
   transform(base.matrix,pivot,a.angle,a.slide*1000,66+62*a.gap,0,0);base.matrixWorldNeedsUpdate=true
   ribs.forEach((s,j)=>{
    const f=zones[j],loss=u?.compression?.[sign>0?1:0]?.[j]||0
    s.scale.x=2.6-loss;s.position.x=sign*(-.2+loss/2)
    s.material.color.set(f>.001?f>1.9?0xf57535:0xffc356:0x209e91)
   })
  })
 })
 if(pads.length!==4)throw Error('指垫数量错误')
 m.pose=(r,f)=>{pose(r,f);for(const p of pads)p(r)}
 return m
}
export function selectProfile(){
 const el=document.getElementById('mechanical')
 el.textContent='SIM 30 · '+profile30.mass.toFixed(3)+' kg　/　返回灵巧手实验室 ↗'
 if(new URLSearchParams(location.search).has('cpu'))el.href='lab30.html?cpu=1'
 return {...profile30,geometry:{make22:make30}}
}
