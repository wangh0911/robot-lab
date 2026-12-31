// Software-only permissive gate. These inputs are simulated contacts, not commands to hardware.
export const healthy24 = Object.freeze({
  bus: 12, power: true, insideC:32,coilC:37,airOK:true, speed: 0, feedback: true, shuntReady: true,
  // Bounds below are conservative simulated inspection inputs, never raw ADC measurements.
  wearProof:true, guideMinMm:.018, guideMaxMm:.022, faceWearMm:.001, stripGapMm:.060,
  trackWearMm:0, stripWearMm:0, nutWearMm:0, ringWearMm:0, wormWearMm:0,
  trackBonded:true, cleanRings:true,
  latchMs: 10, matchedCartridge:true, pawlOffsetMm:.037, pawlG:1.68, returnN:2.35, noseMm:.46,
  currentProof:true, peakOverrun:false, demagOk:true, dragNm: .185, lashMm: .05, ratedGrams: 150,
  wristMmSec:0, catchLatched:true, holdVerified:true, preloadVerified:true,
  thermalCut:false, fetStuck:false, isolateTrip:false, regenTemp:30, floorGapMm:15,
  retractProof:true, lineTaut:true, dogReturned:true, permitsHealthy:true, unexpectedRelease: false, stuckBrake: false, overload: false,
})
export const wearLimits24=Object.freeze({faceWearMm:.002,stripGapMm:.076,trackWearMm:.9,stripWearMm:.018,nutWearMm:.15,ringWearMm:.024,wormWearMm:.010})
const wearFields=Object.keys(wearLimits24)
const sensors=Object.keys(healthy24).filter(k=>typeof healthy24[k]==='boolean')
const modes=['抱闸','托载','松闸','转肩','合闸','升降','绷紧主绳','退爪确认','止跌复位']
export class Guard24 {
  constructor(){
    this.io={...healthy24};this.fault='';this.stages=[0,0];this.timers=[0,0]
  }
  get state(){return this.fault || this.stages.map(i=>modes[i]).join(' / ')}
  safe(){
    const p=this.io;
    if(sensors.some(k=>typeof p[k]!=='boolean') || !p.feedback || ![p.guideMinMm,p.guideMaxMm,p.pawlOffsetMm,p.pawlG,p.returnN,p.noseMm,p.insideC,p.coilC,p.bus,p.speed,p.wristMmSec,p.regenTemp,p.floorGapMm,p.latchMs,p.dragNm,p.lashMm,p.ratedGrams].every(Number.isFinite))return '反馈无效'
    if(!p.power||p.bus<9.6)return '欠压或断电'
    if(p.insideC>=55||p.coilC>=70||!p.airOK)return '风路或执行器温度超界'
    if(!p.permitsHealthy)return '外部硬线许可撤销'
    if(p.bus<10.2)return '执行器电压余量不足'
    if(!p.lineTaut)return '主绳未张紧'
    if(p.bus>=14.8||!p.shuntReady)return '母线保护'
    if(p.thermalCut||p.regenTemp>=70||p.fetStuck||p.isolateTrip)return '泄放过热或支路隔离'
    if(!p.preloadVerified||!p.holdVerified||!p.catchLatched)return '保持或止跌器未就绪'
    if(Math.abs(p.wristMmSec)>16.756)return '腕部超速'
    if(p.overload||p.ratedGrams<0||p.ratedGrams>150)return '超载'
    if(Math.abs(p.speed)>1+1e-8)return '肩部超速'
    if(p.latchMs<0||p.latchMs>10||!p.demagOk)return '止跌响应超限'
    if(!p.matchedCartridge||p.noseMm<.45||p.noseMm>.47)return '锁舌与导套未配组'
    if(!p.wearProof||!p.trackBonded||!p.cleanRings)return '磨耗记录或材料状态异常'
    if(p.guideMinMm<.016||p.guideMaxMm>=.024||p.guideMinMm>p.guideMaxMm)return '导套侧隙到限或读数无效'
    for(const key of wearFields)if(!Number.isFinite(p[key])||p[key]<0||p[key]>=wearLimits24[key])return '磨耗到限或读数无效'
    if(Math.abs(p.pawlOffsetMm)>=.040||p.pawlG<=0||p.pawlG>1.8||p.returnN<2.30)return '锁舌间隙或回位能力超限'
    if(!p.currentProof||p.peakOverrun)return '退爪电流或限时失效'
    if(p.dragNm<.118496||p.dragNm>.255||p.lashMm<.015||p.lashMm>=.070)return '磨耗超界'
    if(p.floorGapMm<11.5)return '落爪净高不足'
    if(p.unexpectedRelease)return '抱闸意外松开'
    return ''
  }
  hold(){this.lastPose=null;this.stages.fill(0);this.timers.fill(0)}
  reset(){if(this.safe()||this.io.stuckBrake||!this.io.dogReturned||!this.io.retractProof)return false;this.fault='';this.hold();return true}
  trip(code){this.fault=code;this.hold();return [0,0]}
  step(arms,dt){
    const err=this.fault||this.safe()
    if(err)return this.trip(err)
    if(!Number.isFinite(dt)||!(dt>0&&dt<=.05)||!Array.isArray(arms)||arms.length!==2||!arms[0]||!arms[1])return this.trip('控制周期异常')
    for(const a of arms){
      if(![a.angle,a.target,a.slide,a.extension].every(Number.isFinite))return this.trip('位置无效')
      if(('gap' in a||'open' in a)&&![a.gap,a.open].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return this.trip('夹爪位置无效')
    }
    // Estimate observed travel over the preceding simulated interval on each side.
    if(this.lastPose)for(let i=0;i<2;i++){
      const a=arms[i],p=this.lastPose[i]
      if(Math.abs(a.angle-p.angle)>1.000001*p.dt)return this.trip('肩部反馈超速')
      if(Math.abs(a.slide-p.slide)>.016756*p.dt)return this.trip('腕部反馈超速')
    }
    this.lastPose=arms.map(({angle,slide})=>({angle,slide,dt}))
    const permit=[0,0]
    const active=arms.filter(a=>Math.abs(a.slide-a.extension)>1e-8)
    if(active.length>1)return this.trip('双腕禁止同时释放')
    if(active.length&&arms.some(a=>Math.abs(a.target-a.angle)>1e-8))return this.trip('升降时两肩均须锁定')
    for(let i=0;i<2;i++){
      const a=arms[i],turn=Math.abs(a.angle-a.target)>1e-8,slide=Math.abs(a.slide-a.extension)>1e-8
      if(Math.min(a.angle,a.target)<-1e-6||Math.max(a.angle,a.target)>65.001||
        Math.min(a.slide,a.extension)<-1e-6||Math.max(a.slide,a.extension)>.218001)return this.trip('行程超限')
      if(turn && (slide||a.slide>1e-6))return this.trip('收腕后才可转肩')
      if(slide && (Math.abs(a.angle)>.001||turn))return this.trip('腕部只在零位锁肩后升降')
      let mode=this.stages[i]
      this.timers[i]+=dt
      const next=(s)=>{this.stages[i]=s;this.timers[i]=0}
      if(mode===8){
        if(this.timers[i]>=.04){
          if(!this.io.dogReturned)return this.trip('锁舌复位未确认')
          next(0)
        }
        continue
      }
      if(!slide && [5,6,7].includes(mode)){next(8);continue}
      if(mode===4){if(this.timers[i]>=.08)next(0);continue}
      if(!turn && mode>=1 && mode<=3){next(4);continue}
      if(turn){
        if(this.stages.some(s=>s>=5))continue
        if(mode===0){next(1);continue}
        if(mode===1){
          // Do not overlap the two 24 V pull-in pulses.
          if(this.timers[i]>=.08 && !this.stages.includes(2))next(2)
          continue
        }
        if(mode===2){
          if(this.io.stuckBrake){if(this.timers[i]>=.32)return this.trip('松闸超时');continue}
          if(this.timers[i]>=.20)next(3)
          continue
        }
        if(mode===3)permit[i]=1
      }else if(slide){
        // One drum only. Support the suspended mass before withdrawing the pawl.
        if(mode===0){
          if(this.stages.every(m=>m===0))next(6)
          continue
        }
        if(mode===6){if(this.timers[i]>=.06)next(7);continue}
        if(mode===7){
          if(this.timers[i]>=.12&&!this.io.retractProof)return this.trip('退爪超时')
          if(this.timers[i]>=.06&&this.io.retractProof)next(5)
          continue
        }
        if(!this.io.retractProof)return this.trip('升降中退爪回读丢失')
        if(mode===5)permit[i]=2
      }else if(mode!==0)next(0)
    }
    return permit
  }
}
