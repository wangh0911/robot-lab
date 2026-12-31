import base from './assemblyR6.mjs'
import j from './sim24/cadJ.mjs'
import p2 from './sim24/cadP2.mjs'
import p3,{mergeTrial} from './assemblyPlus24.mjs'
import hl3 from './sim24/hl3.mjs'
const support=mergeTrial(p2),journal=mergeTrial(j)
const extra=(assembly,study)=>assembly.instances
 .filter(q=>q.side===1&&/^(?:W3|W4|D0|D1|LC|LJ)/.test(q.id))
 .map(q=>({...q,study,tag:study+'-'+q.tag}))
const diff=p3.instances.filter((q,i)=>q!==base.instances[i])
const replace=new Set(diff.map(q=>q.tag))
const instances=[
 ...base.instances.map(q=>replace.has(q.tag)?{...q,trialChanged:true}:q),
 ...hl3.xs.map((x,i)=>({id:'HL3',tag:'HL3-'+(i+1),joint:'head',mat:[0,0,-1,x,0,1,0,535,1,0,0,0]})),
 ...extra(journal,'J'),...extra(support,'P2'),
 ...diff.map(q=>({...q,study:'P3',tag:'P3-'+q.tag}))]
if(new Set(instances.map(e=>e.tag)).size!==instances.length)throw Error('试装图层编号重复')
export default {parts:{...journal.parts,...support.parts,...p3.parts,HL3:{...hl3.part,color:'e3a056'}},instances}
