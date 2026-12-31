import {Courier} from '../../web/open31.mjs'
import {proxy} from '../../web/objects31.mjs'
import {objects} from '../../web/hand30.mjs'
import map from '../../web/example13.mjs'
import {scan,fuse} from '../../web/scan32.mjs'
import {loadCell,Weigh} from '../../web/probe32.mjs'
import {writeFileSync} from 'node:fs'
const h=new Courier(map),r=h.r,records=[],clouds=[],measure=[]
for(const family of Object.keys(objects))for(const width of [76,84,100]){
 const shape=proxy('随机件',family,width,74,75)
 h.placeSample(shape,{x:6.91,y:1.38})
 r.catalog31=false
 const p=r.p,t=r.truth
 for(const side of [-1,1]){
  r.p=r.truth={x:6.32,y:1.38-side*.218,a:0}
  const list=[]
  for(const d of [0,5,-5]){
   r.pan=side*20+d;r.tilt=-41;r.vision()
   const pts=scan(r.raw31)
   if(pts.length===1)list.push(pts[0])
  }
  const fit=fuse(list)
  records.push({family,width,side,ok:+!!fit,kind:fit?.kind||'拒绝',width_error_mm:fit?1000*(fit.dx-shape.w):'',depth_error_mm:fit?1000*(fit.dy-shape.d):'',height_error_mm:fit?1000*(fit.peak-shape.h):'',centre_error_mm:fit?1000*Math.hypot(fit.x-6.91,fit.y-1.38):'',spread_mm:fit?fit.spread*1000:''})
  if(fit&&width===84&&side===1)clouds.push({family,...fit})
 }
 r.p=p;r.truth=t
}
h.dispose()
for(const g of [10,30,50,75,90,100,125,140,145,148,150,151,175,250,500])for(const bias of [-.04,.023,.055])for(let k=0;k<10;k++){
 const read=loadCell({mass:()=>g/1000},bias),s=new Weigh()
 for(let i=0;i<100&&!s.done;i++)s.tick(read(s.mm,i+k))
 measure.push({g,bias,k,pass:+(s.done&&!s.reason),estimate:s.estimate,upper:s.upper,error:s.estimate==null?'':s.estimate-g,reason:s.reason})
}
function save(name,rows){
 const csv=[Object.keys(rows[0]),...rows.map(r=>Object.values(r).map(v=>typeof v==='number'?+v.toFixed(5):v))].map(r=>r.join(',')).join('\r\n')
 writeFileSync('docs/SIM32/'+name+'.csv','\ufeff'+csv+'\r\n')
}
save('scan',records);save('weigh',measure)
writeFileSync('web/cloud32.mjs','export default '+JSON.stringify(clouds)+'\n')
console.log('frames',records.length,clouds.length,'approved',records.filter(r=>r.ok).length,'weigh',measure.length)
