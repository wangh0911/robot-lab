import {assembly as base} from './bridge25.mjs'
import panels from './shell26.mjs'
import {make24} from './model24.mjs'
import {profile26} from './profile26.mjs'
const instances=base.instances.flatMap(e=>['C03','C08'].includes(e.id)?
 ['A','B'].map(side=>({...e,tag:e.id+'-'+side,geo:e.id+'-'+side})):[e])
export const assembly={parts:{...base.parts,...panels},instances}
export function selectProfile(){
 const el=document.getElementById('mechanical')
 el.textContent='SIM 26 · '+profile26.mass.toFixed(3)+' kg　/　返回试装台 ↗'
 if(new URLSearchParams(location.search).has('cpu'))el.href='lab26.html?cpu=1'
 return {...profile26,geometry:{make22:scene=>make24(scene,assembly)}}
}
