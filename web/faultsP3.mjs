import {GuardP3} from './saferPlus24.mjs'
export const faultsP3=[
 ['试配参考',{}],['中座缺失',{midSupport:false}],['盲孔挡肩失效',{endStops:false}],['滑块磨耗临界',{blockWear:.005}],
 ['磨耗与不确定度叠加',{blockWear:.0051}],['单指不足',{forceGrip:4.4}],['过夹风险',{forceGrip:4.84}],
 ['垫片受潮',{padMu:.41}],['夹持衰减',{gripRelax:.09}],['导向摩擦偏高',{guideMu:.25}],['螺母回驱',{nutMu:.06}],
 ['限力与实测不一致',{capMNm:49}],['负载空程过大',{loadedSlack:.16}],['齿隙热漂移',{gearSlackMm:.053}],
 ['偏心超限',{camOffset:.005}],['电机余量不足',{jawReserve:1}],['整机超分组上限',{bodyMass:12.35}],
 ['低温工况',{ambient:0}],['托座未就位',{restOK:false}],['断电回位过迟',{latchMs:10.2}],['复测已到期',{drumCycles:30000}],
 ['反馈缺失',{gripError:NaN}],['绳端伸长',{slack:.2}],['储能证明缺失',{shockProof:false}]]
export function checkP3(i) {
 const [name,delta]=faultsP3[i],g=new GuardP3()
 const q=Object.assign(g.io,delta)
 const reason=g.safe()
 return {name,reason,q,low:(q.forceGrip-q.gripError)*(1-q.gripRelax),high:q.forceGrip+q.gripError,
    hold:4.7*.45/q.padMu,wear:1000*(q.blockWear+q.wearUncertainty)}
}
