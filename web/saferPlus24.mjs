// P3 is a simulation fixture. It does not qualify a force sensor, a gripper,
// a limiter or the elapsed-time budget. No hardware or API access.
import {profileR6,GuardR6,Courier as Base,configureR6} from './safer24.mjs'
import {dragTorque,wormEfficiency} from './profile24.mjs'
import {armPoint} from './spec15.mjs'
import b from './sim24/balanceP3.mjs'
export {parseOrder} from './safer24.mjs'
export const referenceP3=Object.freeze({
  sleeveOK:true,midSupport:true,endStops:true,gripProof:true,runoutProof:true,driveProof:true,
  ambient:25,blockWear:.002,wearUncertainty:.001,fitSpan:9.2,blockBand:2.8,
  capMNm:53.6,drumR:8,forceCap:6.7,gripError:.18,forceGrip:4.75,gripRelax:.05,
  padMu:.50,guideMu:.08,nutMu:.11,jawReserve:12.54,gearSlackMm:.041,
  camOffset:.001,loadedSlack:.123,slack:.123,bodyMass:12.282889813
})
export function p3screen(u){
 for(const key of ['sleeveOK','midSupport','endStops','gripProof','runoutProof','driveProof']){
  if(u[key]!==true)return 'P3 机械复核凭据缺失'
 }
 const spans={ambient:[10,45],blockWear:[0,.006],wearUncertainty:[0,.001],fitSpan:[9,10],blockBand:[2,3],
    capMNm:[41.777,56.517],drumR:[7.8,8.2],forceCap:[6.6,7.4],gripError:[0,.18],forceGrip:[0,5],gripRelax:[0,.05],
    padMu:[.50,1],guideMu:[.06,.09],nutMu:[.10,.12],jawReserve:[10,100],gearSlackMm:[.025,.044],
    camOffset:[0,.001],loadedSlack:[0,.14],slack:[0,.14],bodyMass:[12.20,12.335]}
 for(const [key,[lo,hi]]of Object.entries(spans))
  if(!Number.isFinite(u[key])||u[key]<lo||u[key]>hi)return 'P3 超出试配范围 · '+key
 if(Math.abs(u.fitSpan+u.blockBand-12)>.000001)return 'P3 导向接触位置不一致'
 if(u.blockWear+u.wearUncertainty>.006)return 'P3 滑块复测到期'
 if(Math.abs(u.capMNm/u.drumR-u.forceCap)>1e-6||u.loadedSlack>u.slack)return 'P3 限矩或空程记录不一致'
 if(u.forceGrip+u.gripError>5||(u.forceGrip-u.gripError)*(1-u.gripRelax)*u.padMu<4.7*.45)
  return 'P3 夹力或保压余量不足'
 return ''
}
export class GuardP3 extends GuardR6{
 constructor(){super();Object.assign(this.io,referenceP3)}
 safe(){return super.safe()||p3screen(this.io)}
}
export const profileP3={...profileR6,variant:'P3',guard:GuardP3,label:'24D-P3 · 独立支承与管状导杆',
  mass:b.total[0],jawRate:2/31,
  torque:(a,s,m)=>(1.5*9.81*(b.arm[0]*armPoint(a,s*b.wrist/b.arm[0],b.arm[3]*.001,.382-b.arm[2]*.001).z+
     m*armPoint(a,s).z))/(60*wormEfficiency(.09))+dragTorque}
export class Courier extends Base{
 constructor(data,layout,canvas,chassis){
  super(data,layout,canvas,chassis)
  if(chassis?.variant==='P3')configureR6(this.r,this.job)
 }
}
