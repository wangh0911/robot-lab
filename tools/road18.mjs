import {models} from '../web/structure18.mjs'
import {suite,summarize,summaryColumns,csv} from '../web/report16.mjs'
import {trial} from '../web/rig16.mjs'
import {writeFileSync} from 'node:fs'
for(const [id,model] of Object.entries(models)){
 const results=suite.map(([k,p])=>summarize(trial(k,p,model.spec)))
 console.log(id,results.reduce((acc,v)=>{acc[v.result]=(acc[v.result]??0)+1;return acc},{}))
 for(const i of [22,29,30,38,49,68,82]){const v=results[i];console.log(i+1,v.message,v.margin,v.seconds)}
 writeFileSync(new URL('../docs/SIM18/'+id+'性能.csv',import.meta.url),csv(results,summaryColumns))
}
