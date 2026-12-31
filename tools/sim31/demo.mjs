import {Courier} from '../../web/open31.mjs'
import {proxy} from '../../web/objects31.mjs'
import map from '../../web/example13.mjs'
import {writeFileSync} from 'node:fs'
const list=process.argv.slice(2),out=[]
for(const kind of list){
 const h=new Courier(map,'日常'),r=h.r,j=h.job,log=[]
 const custom=!['杯','盒','miss','bad','stale'].includes(kind)
 if(custom)console.log(kind,h.placeSample(proxy('柠檬糖',kind,84,74,75),{x:1.46,y:3.17}))
 const query=custom?'柠檬糖':kind==='盒'?'蓝色小纸盒':'红色水杯'
 const target=custom?'样':kind==='盒'?'盒':'杯'
 // Synthetic response on top of actual optical proposals. No provider accuracy inferred.
 h.request=async(frame,q,signal)=>{
  const near=j.step==='check'
  const matches=h.lastHits.filter(t=>t.key===target&&t.score>=.82&&(!near||Math.hypot(t.x-j.measure.x,t.y-j.measure.y)<.05))
  log.push([j.step,h.lastHits.map(t=>[t.key,t.x,t.y,t.score,t.dx,t.dy,t.peak]),r.time])
  if(kind==='bad')throw Error('模拟服务异常')
  if(kind==='stale')h.command('急停')
  return {scene:'协议替身',objects:kind==='miss'?[]:matches.map(t=>{
   const [x,y,w,l]=t.rect
   return {name:query,color:'',score:.95,match:true,box:[x,y,x+w,y+l].map((n,i)=>Math.min(999,Math.round(n*999/(i%2?400:640))))}
  })}
 }
 console.log(h.dispatch31('授权把'+query+'送到书房'),h.busy)
 for(let i=0;i<16000&&h.busy;i++){
  h.step()
  if(h.pending)await h.pending.done
 }
 const row={kind,peak:h.hand?.peak,blocked:h.blocked,phase:j.phase,time:r.time,success:j.success,arm:j.arm,error:j.error,lock:r.lock,validated:h.validated,contacts:h.contacts+r.physics.collisions,log,events:h.messages.slice(0,5)}
 console.log(kind,j.phase,j.error,h.calls,j.arm,r.time,h.validated,r.lock)
 out.push(row)
 writeFileSync('docs/SIM31/'+list[0]+'.json',JSON.stringify(out,null,2))
 h.dispose()
}