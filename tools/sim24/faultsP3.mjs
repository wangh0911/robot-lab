import {checkP3,faultsP3} from '../../web/faultsP3.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const rows=['试验,边界,拒绝,握持下限N,过夹上限N,设计需求N,磨耗含测量微米,软件结论']
for(const [i,[name,delta]]of faultsP3.entries()){
 const {reason,low,high,hold,wear}=checkP3(i)
 assert.equal(!reason,i===0||i===3,name)
 const f=v=>Number.isFinite(v)?+v.toFixed(7):'失效'
 rows.push([name,Object.entries(delta).map(([k,v])=>k+'='+(Number.isNaN(v)?'读数缺失':v)).join(' ')||'参考',+!!reason,...[low,high,hold,wear].map(f),reason||'仅条件内'].join(','))
}
writeFileSync(new URL('../../docs/SIM24/BR/damper/tube-guard.csv',import.meta.url),'\ufeff'+rows.join('\n')+'\n')
console.log(rows.length-1,'P3 fixtures')
