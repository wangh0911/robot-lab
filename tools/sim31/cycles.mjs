import {run} from '../../web/carrier31.mjs'
import {writeFileSync} from 'node:fs'
let rows=['id,mode,grams,offset,floor,kind,height,speed,delivered,ok,reason,axis_MPa,drift_mm,shoulder_Nm,tongue_MPa,difference_mm,time_s,contact_Ns']
const cases=[['left',300],['right',400],['left',500],['both',600],['both',800]]
const terrain=[['rug','step',30,.15],['hard','step',25,.12],['hard','rail',12,.15],['hard','bumpy',12,.18],['wood','flat',0,.15]]
for(let i=0;i<300;i++){
 const [mode,grams]=cases[i%5], [floor,kind,height,speed]=terrain[Math.floor(i/5)%5]
 const offset=mode==='both'?((Math.floor(i/25)%6)-2.5)*10:0
 const a=run({mode,grams,offset,floor,kind,height,speed,soc:95-5*Math.floor(i/25)})
 rows.push([i+1,mode,grams,offset,floor,kind,height,speed,+a.delivered,+a.ok,a.reason,a.axis,a.drift*1000,a.torque,a.stress,a.heightDiff,a.time,a.wear].map(v=>typeof v==='number'?+v.toFixed(5):v).join(','))
 if(i%25===24)console.log(i+1)
}
writeFileSync('docs/SIM31/cycles.csv','\ufeff'+rows.join('\r\n')+'\r\n')