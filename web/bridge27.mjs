import {assembly as p5} from './bridge26.mjs'
import parts from './parts27.mjs'
import {profile27} from './profile27.mjs'
import {make24} from './model24.mjs'
const replaced=new Set('P01 P02 P04 P05 P12 P07 P13 H13 H05 H06 H08 C01 C02 C03 C04 C08'.split(' '))
export const assembly={parts:{...p5.parts,...parts},instances:[...p5.instances.filter(e=>!replaced.has(e.id)),...Object.entries(parts).map(([tag,p])=>({
 id:'V27'+tag,tag,geo:tag,family:p.family,vec:p.vec,side:0,joint:p.family==='头部'?'head':'fixed',mat:[1,0,0,0,0,1,0,0,0,0,1,0]
}))]}
export function selectProfile(){
 const el=document.getElementById('mechanical')
 el.textContent='SIM 27 · '+profile27.mass.toFixed(3)+' kg　/　返回混合结构实验室 ↗'
 if(new URLSearchParams(location.search).has('cpu'))el.href='lab27.html?cpu=1'
 return {...profile27,geometry:{make22:scene=>make24(scene,assembly)}}
}
