import p3 from './assemblyPlus24.mjs'
import patch from './head25.mjs'
const head=p3.instances.find(e=>e.id==='H05')
export const assembly={parts:{...p3.parts,...patch},instances:[
 ...p3.instances.filter(e=>e.id!=='H08').map(e=>e.id==='H05'?{...e,geo:'shell'}:e.id==='H06'?{...e,geo:'pc'}:e),
 ...['rgb','tof','pcb1','pcb2'].map(geo=>({...head,id:'H08',tag:'H08-'+geo,geo}))]}
import {make24} from './model24.mjs'
import {profile25} from './courier25.mjs'
export function selectProfile(){
 const el=document.getElementById('mechanical')
 el.textContent='SIM 25 · '+profile25.mass.toFixed(3)+' kg　/　返回选型实验室 ↗'
 return {...profile25,geometry:{make22:scene=>make24(scene,assembly)}}
}
