import base from './assemblyR6.mjs'
import tube from './sim24/cadP3.mjs'

export function mergeTrial(patch) {
 const refs=new Map(patch.instances.map(e=>[e.tag,e]))
 if(refs.size!==patch.instances.length)throw Error('重复的试装零件')
 const instances=base.instances.map(e=>{
   const item=refs.get(e.tag)
   if(!item)return e
   refs.delete(e.tag)
   return {...e,...item,geo:item.geo||e.geo,...(e.id==='D02'?{centre:14.148}:{})}
 })
 for(const e of refs.values()){
   if(!/^L[JC]/.test(e.id)||!e.geo)throw Error('试装件缺少基准或网格 '+e.tag)
   instances.push(e)
 }
 const parts={...base.parts,...patch.parts}
 return {parts,instances}
}
export const p3=mergeTrial(tube)
if(p3.instances.length!==520)throw Error('P3 的 520 个显示实例不完整')
export default p3
