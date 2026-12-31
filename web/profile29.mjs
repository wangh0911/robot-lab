import {profile28,Courier as P7,design as stage7,mass as previous,p7screen} from './profile28.mjs'
import a from './mass28.mjs'
import q from './mass29.mjs'
import {GuardR6} from './safer24.mjs'
import {referenceP3} from './saferPlus24.mjs'
export {parseOrder} from './profile28.mjs'
export const mass=q.mass
export function design(scale=.85,ratio=1.35){
 if(!(scale>=.65&&scale<=1&&ratio>=1&&ratio<=2))throw RangeError('传动参数越界')
 const d=stage7(1,scale)
 return {...d,fixed:d.fixed+mass-previous,sy:d.sy+q.sy-a.sy,sz:d.sz+q.sz-a.sz,
  motor:{...d.motor,K:d.motor.K*ratio,eta:d.motor.eta*(ratio>1?.94:1)},
  wheelLimit:ratio>1?1.115:.88,ratio29:ratio}
}
export class GuardP8 extends GuardR6{
 constructor(){
  super();Object.assign(this.io,referenceP3,{bodyMass:mass,hotspot:39.64,lockCount:16,lockOK:true,afterDrop:false,thermalAlarm:'',ductOK:true,coverLatched:true,witnessOK:true,service:false,rollersOK:true,treadOK:true,tractionOK:true})
 }
 safe(){
  const u=this.io
  if(!Number.isFinite(u.bodyMass)||Math.abs(u.bodyMass-mass)>1e-6)return 'P8 质量不匹配'
  if(u.rollersOK!==true||u.treadOK!==true||u.tractionOK!==true)return 'P8 履带待复核'
  // Reuse the P7 non-mass checks after enforcing the tighter version-specific mass check.
  return super.safe()||p7screen({...u,bodyMass:previous}).replace('P7','P8')
 }
}
export const profile29={...profile28,guard:GuardP8,mass,label:'SIM 29 · P8 砾行'}
export class Courier extends P7{
 constructor(data,layout,canvas,chassis=profile29){super(data,layout,canvas,chassis)}
}
