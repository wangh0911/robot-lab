import b from './sim24/balanceP3.mjs'
import q from './mass27.mjs'
import {design as drive} from './power25.mjs'
import {Courier as P5,profile26} from './profile26.mjs'
export {parseOrder} from './profile26.mjs'
export const mass=q.mass
export function design(i,k=1){
 return {...drive(i,k),fixed:b.fixed[0]+q.delta,sy:b.fixed[0]*b.fixed[2]/1000+q.sy,sz:b.fixed[0]*b.fixed[3]/1000+q.sz}
}
// P6-only fixture. All non-mass guard checks are kept, no widened mass range.
import {GuardR6} from './safer24.mjs'
import {referenceP3} from './saferPlus24.mjs'
export function p6screen(u){
 for(const key of ['sleeveOK','midSupport','endStops','gripProof','runoutProof','driveProof']){
  if(u[key]!==true)return 'P6 机械复核凭据缺失'
 }
 const spans={ambient:[10,45],blockWear:[0,.006],wearUncertainty:[0,.001],fitSpan:[9,10],blockBand:[2,3],
    capMNm:[41.777,56.517],drumR:[7.8,8.2],forceCap:[6.6,7.4],gripError:[0,.18],forceGrip:[0,5],gripRelax:[0,.05],
    padMu:[.50,1],guideMu:[.06,.09],nutMu:[.10,.12],jawReserve:[10,100],gearSlackMm:[.025,.044],
    camOffset:[0,.001],loadedSlack:[0,.14],slack:[0,.14],bodyMass:[mass-1e-6,mass+1e-6]}
 for(const [key,[lo,hi]]of Object.entries(spans))
  if(!Number.isFinite(u[key])||u[key]<lo||u[key]>hi)return 'P6 超出试配范围 · '+key
 if(Math.abs(u.fitSpan+u.blockBand-12)>.000001)return 'P6 导向接触位置不一致'
 if(u.blockWear+u.wearUncertainty>.006)return 'P6 滑块复测到期'
 if(Math.abs(u.capMNm/u.drumR-u.forceCap)>1e-6||u.loadedSlack>u.slack)return 'P6 限矩或空程记录不一致'
 if(u.forceGrip+u.gripError>5||(u.forceGrip-u.gripError)*(1-u.gripRelax)*u.padMu<4.7*.45)
  return 'P6 夹力或保压余量不足'
 if(!Number.isFinite(u.hotspot)||u.hotspot>=60||u.hotspot<0)return 'P6 塑料温度异常'
 if(u.lockCount!==16||u.lockOK!==true)return 'P6 外壳固定待复查'
 if(u.afterDrop!==false)return 'P6 冲击后待复查'
 return ''
}
export class GuardP6 extends GuardR6{
 constructor(){super();Object.assign(this.io,referenceP3,{bodyMass:mass,hotspot:39.64,lockCount:16,lockOK:true,afterDrop:false})}
 safe(){return super.safe()||p6screen(this.io)}
}
export const profile27={...profile26,guard:GuardP6,mass,label:'SIM 27 · P6 混合结构'}
export class Courier extends P5{
 constructor(data,layout,canvas,chassis=profile27){super(data,layout,canvas,chassis)}
}
