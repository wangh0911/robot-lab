import {trial} from '../../web/rig16.mjs'
import {design} from '../../web/profile28.mjs'
import {surfaces} from '../../web/power16.mjs'
import {writeFileSync} from 'node:fs'
const rows=[]
for(const ground of ['hard','rug','wet'])for(const step of [20,25,30])for(const grams of [0,150])for(const soc of [30,95])for(const v of [.15,.2,.24]){
 const r=trial('step',{base:12,soc,grams,speed:v,ground,step},design(1,.85))
 if(r.p.ground!==ground)throw Error('ground')
 rows.push([surfaces[ground].name,surfaces[ground].mu,step,grams,soc,v,+r.pass,r.message,r.maxCurrent.toFixed(3)])
}
writeFileSync('docs/SIM28/surface.csv','\ufeff路面,假定摩擦,门槛mm,载荷g,电量%,速度mps,通过,结果,峰值电流A\n'+rows.map(r=>r.join(',')).join('\n')+'\n')
