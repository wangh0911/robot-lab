import {median} from './scan32.mjs'
// Simulated strain bridge at the wrist. Only the virtual transducer receives the physical mass.
// While supported, reaction ramps up to the smaller of spring tension and payload gravity.
export function loadCell(body,bias=.023){
 return (mm,n,invalid=false)=>{
  if(invalid)return NaN
  const load=Math.min(body.mass()*9.81,mm*.60)
  const noise=.006*Math.sin(23*n)+.003*Math.cos(13*n)
  return Math.round((bias+load+noise)*500)/500
 }
}
// Rapier proximity flags can precede contact by 0.6 mm on each finger.
// Account for each signed surface distance at the encoder reading.
export function tactile(physics,arm,target,span){
 const gaps=physics.jaws[arm].map(j=>{
  let d=Infinity
  physics.world.contactPair(j.col,target.cube,m=>{
   for(let k=0;k<m.numSolverContacts();k++)d=Math.min(d,m.solverContactDist(k)*1000)
  })
  return d
 })
 if(gaps.some(d=>!Number.isFinite(d)||Math.abs(d)>.65))return null
 return Math.round((span-gaps[0]-gaps[1])*20)/20
}
export class Weigh{
 constructor(){this.zero=[];this.ramp=[];this.readings=[];this.mm=0;this.estimate=null;this.upper=null;this.reason='';this.done=false}
 tick(force){
  if(this.done)return
  if(!Number.isFinite(force)||Math.abs(force)>2)return this.fail('腕部测力异常')
  if(this.zero.length<8){
   this.zero.push(force)
   if(this.zero.length===8){
    this.tare=median(this.zero)
    if(Math.abs(this.tare)>.08||Math.max(...this.zero)-Math.min(...this.zero)>.025)return this.fail('空载调零失败')
    this.mm=.06
   }
   return
  }
  const net=force-this.tare
  this.ramp.push([this.mm,net])
  if(net<-.015||net>this.mm*.60+.025||net>1.46)return this.fail('测力超界或超载，保持支承')
  if(net<this.mm*.60-.035)this.readings.push(net)
  else this.readings=[]
  if(this.readings.length>=12){
   const values=this.readings,range=Math.max(...values)-Math.min(...values)
   if(range>.035)return this.fail('载荷不稳定')
   const g=median(values)*1000/9.81
   this.estimate=g;this.upper=g+(range/2+.018)*1000/9.81
   if(g<9||this.upper>150)return this.fail('估重上界超限或空夹')
   this.done=true
  }else if(this.mm>=3&&this.ramp.length>=65)this.fail('未获得有效载荷平台')
  this.mm=Math.min(3,this.mm+.06)
 }
 fail(reason){this.reason=reason;this.done=true}
}
export function fresh(){
 return {samples:[],poses:[],fit:null,reviews:0,tries:0,scale:new Weigh(),width:null,contact:null,verified:false,step:'等待取物',log:[]}
}
