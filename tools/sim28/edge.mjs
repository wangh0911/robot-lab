import {trial} from '../../web/rig16.mjs'
import {mass,design} from '../../web/profile28.mjs'
import {writeFileSync} from 'node:fs'
let rows=[]
for(const extra of [-50,0,15,50,150,300])for(const step of [30,35])for(const grams of [0,150])for(const soc of [30,95])for(const k of [.85,1]){
 const p=design(1,k)
 p.fixed+=extra/1000;p.sy+=extra*.00032
 const r=trial('step',{base:12,soc,grams,speed:.15,step},p)
 rows.push([extra,(mass+extra/1000).toFixed(5),step,grams,soc,k,+r.pass,r.message])
}
writeFileSync('docs/SIM28/margin.csv','\ufeff附加克,空载kg,门槛mm,载荷g,电量%,力矩系数,通过,结果\n'+rows.map(r=>r.join(',')).join('\n')+'\n')
