import {trial} from '../../web/rig16.mjs'
import {design} from '../../web/profile28.mjs'
import {motors} from '../../web/power25.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
mkdirSync('docs/SIM28',{recursive:true})
let rows=[]
for(const i of [0,1])for(const k of [1,.85])for(const soc of [95,30])for(const grams of [0,150])for(const speed of [.15,.2,.24]){
 for(const [id,n] of [['step',20],['step',25],['step',30],['step',35],['slope',5],['slope',10],['turn',0],['brake',-8]]){
  const t=trial(id,{base:12,soc,grams,speed,...(id==='step'?{step:n}:{grade:n})},design(i,k))
  rows.push([motors[i].id,k,soc,grams,speed,id,n,+t.pass,t.message,...[t.minGap,t.maxCurrent,t.used,t.seconds].map(x=>+x.toFixed(5))])
 }
}
writeFileSync('docs/SIM28/track.csv','\ufeff电机,力矩系数,电量%,载荷g,速度mps,类型,门槛mm或坡度deg,通过,状态,最小裕量mm,电流A,耗电Wh,用时s\n'+rows.map(a=>a.join(',')).join('\n')+'\n')
console.log(rows.length,'cases')
