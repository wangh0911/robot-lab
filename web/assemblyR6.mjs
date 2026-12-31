import base from './sim24/cadD.mjs'
import overlay from './sim24/cadR6.mjs'
// Preserve the D gear's local geometry. D02 and its two fixings shift together.
// W32/W41 and D01 use the exported matched-part meshes.
const revised=new Map(overlay.instances.map(r=>[r.tag,r]))
const parts={...base.parts}
const instances=base.instances.map(entry=>{
 const r=revised.get(entry.tag)
 if(!r)return entry
 if(r.geo)parts[r.geo]={...overlay.parts[r.geo],color:base.parts[entry.geo]?.color||(r.id==='W37'?'ec984c':'d09e5c')}
 const fit={...entry,...r}
 if(r.id==='D02')fit.centre=14.148
 return fit
})
if(revised.size!==26||instances.filter(x=>revised.has(x.tag)).length!==26)throw Error('R6 更新件不完整')
export default {parts,instances}
