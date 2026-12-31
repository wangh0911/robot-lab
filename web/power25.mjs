import {chassis24,wormEfficiency,dragTorque} from './profile24.mjs'
import b from './sim24/balanceP3.mjs'
import {armPoint} from './spec15.mjs'
export const motors=[
 {id:'FIT0403',rpm:122,ratio:90,stall:38,grams:205},
 {id:'FIT0185',rpm:83,ratio:131,stall:45,grams:205}
]
export const delta=(205.11777171479818-195.188479581)/1000
export const mass=b.total[0]+delta
export const radius=.370/(2*Math.PI)
export function design(i,scale=1){
 const m=motors[i],K=(12-.35*12/7)/(m.rpm*Math.PI/30),eta=m.stall*.0980665/(7-.35)/K
 return {...chassis24,fixed:b.fixed[0]+delta,sy:b.fixed[0]*b.fixed[2]/1000+delta*.535,
   sz:b.fixed[0]*b.fixed[3]/1000+(.046*.045-.018*.064+.0177042725*.002-.0003664354*.0574),
   arm:b.arm[0]*1000,armY:b.arm[2]/1000,lever:b.arm[3]/1000,slideFraction:b.wrist/b.arm[0],
   motor:{R:12/7,K,I0:.35,eta:eta*scale,maxI:1.95}}
}
export function shoulder(angle,stroke,payload,mu=.09,ratio=60){
 const g=9.81*(b.arm[0]*armPoint(angle,stroke*b.wrist/b.arm[0],b.arm[3]*.001,.382-b.arm[2]*.001).z+payload*armPoint(angle,stroke).z)
 return 1.5*Math.abs(g)/(ratio*wormEfficiency(mu))+dragTorque
}
export function envelope(i,v,volts,scale){
 const m=design(i,scale).motor
 const amps=Math.max(0,Math.min(m.maxI,(volts-v/radius*m.K)/m.R))
 return Math.min(.88,Math.max(0,amps-m.I0)*m.eta*m.K)
}
