// D branch for simulator-only authorisation and rigid-body integration.
// Neutral fixture values are explicit inputs. This class sends no hardware commands.
import {Guard24} from './interlock24.mjs'
import {profile24,dragTorque,wormEfficiency} from './profile24.mjs'
import b from './sim24/balanceD.mjs'
import {armPoint} from './spec15.mjs'
export const nominalD24=Object.freeze({
  speed:0,lashMm:.041,latchMs:9.4,noseMm:.46,guideMaxMm:.022,
  pawlG:1.70,pawlOffsetMm:.037,returnN:2.40,
  restOK:true,gearProof:true,forceCurve:true,drumProof:true,captureProof:true,headingOK:true,
  riskAck:true,seatMm:.040,seatStiff:2850,seatContact:60,seatForce:42,
  torsion:1.02,turnFlex:.035,restFlex:.072,releasedNm:.38,slack:.12,
  payout:95,forceCap:7,edgeSpeed:112,edgeTravel:.65,stopNm:3.1,
  forceGrip:4.7,servoResidual:1,restCycles:0,drumCycles:0,
})
const bounds={
  lashMm:[.024,.069],speed:[-.35,.35],latchMs:[0,9.7],noseMm:[.45,.466],
  guideMaxMm:[.016,.022],pawlG:[.001,1.78],pawlOffsetMm:[-.03818182,.03818182],
  returnN:[2.35,Infinity],seatMm:[.01,.06],seatStiff:[2450,3300],
  seatContact:[53,67],seatForce:[0,70],torsion:[.70,1.3],restFlex:[.001,.080],
  turnFlex:[.001,.042],slack:[0,.22],payout:[75,115],forceCap:[6.6,7.4],
  edgeSpeed:[0,200],edgeTravel:[0,.75],stopNm:[0,3.5],releasedNm:[-.5,.5],
  forceGrip:[0,5],servoResidual:[0,1],restCycles:[0,Infinity],drumCycles:[0,Infinity]
}
export class GuardD24 extends Guard24 {
  constructor(){super();Object.assign(this.io,nominalD24)}
  safe(){
    const base=super.safe()
    if(base)return base
    const u=this.io
    for(const k of ['restOK','gearProof','forceCurve','drumProof','captureProof','headingOK','riskAck'])
      if(u[k]!==true)return 'D 支承、耗能或配组凭据无效'
    for(const [k,[low,high]] of Object.entries(bounds)){
      if(!Number.isFinite(u[k])||u[k]<low||u[k]>high)return 'D 边界越界 · '+k
    }
    if(u.drumCycles>=30000)return 'D 阻尼器复查到期'
    return ''
  }
  step(arms,dt){
    if(this.fault)return this.trip(this.fault)
    if(!Array.isArray(arms)||arms.length!==2||!arms[0]||!arms[1])return this.trip('位置无效')
    if(this.lastPose&&arms.some((a,i)=>Math.abs(a.angle-this.lastPose[i].angle)>.350001*this.lastPose[i].dt))return this.trip('D 转肩速度越界')
    const reach=arms.some(a=>Math.max(a.slide,a.extension)>1.e-6)
    const lift=arms.some(a=>Math.abs(a.angle)>.001||Math.abs(a.target)>.001)
    if(reach&&(lift||this.io.seatForce<1))return this.trip('D 伸腕前须双肩坐实')
    if(arms.filter(a=>Math.abs(a.angle-a.target)>1e-8).length>1)return this.trip('D 单肩逐一动作')
    return super.step(arms,dt)
  }
}
export const profileD24={
  ...profile24,
  // Preserve calibrated D24 box orientation and route logic.
  variant:'24D',label:'24D · 双窗臂与单向阻尼',guard:GuardD24,
  mass:b.total[0],halfWidth:.257,shoulderRate:.35,
  torque:(a,s,m)=>(1.5*9.81*(b.arm[0]*armPoint(a,s*b.wrist/b.arm[0],b.arm[3]*.001,.382-b.arm[2]*.001).z+m*armPoint(a,s).z))/(60*wormEfficiency(.09))+dragTorque
}
