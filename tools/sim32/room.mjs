import {Courier}from '../../web/open32.mjs'
import {proxy} from '../../web/objects31.mjs'
import map from '../../web/example13.mjs'
import {writeFileSync}from 'node:fs'
const args=process.argv.slice(2)
for(const token of args){
 const [family,g='75',fault='',size='84',place='k',deg='0']=token.split('_')
 const h=new Courier(map),j=h.job,r=h.r
 const o=proxy('陌生件',family,+size,74,+g)
 const loc=place==='k'?{x:6.91,y:1.38}:{x:1.46,y:3.17}
 h.placeSample(o,loc)
 h.fault32=fault
 if(+deg){const v=+deg*Math.PI/360;j.items.find(t=>t.key==='样').body.setRotation({x:0,y:Math.sin(v),z:0,w:Math.cos(v)},true)}
 if(fault==='network')h.request=async()=>{
  const hits=h.lastHits.filter(t=>t.key==='样'&&t.rgb?.[0]>1.08*t.rgb[1]&&t.rgb[1]>1.45*t.rgb[2])
  return {scene:'软件接口测试',objects:hits.map(t=>({name:'陌生件',match:true,score:.94,box:[t.rect[0],t.rect[1],t.rect[0]+t.rect[2],t.rect[1]+t.rect[3]].map((x,i)=>Math.round(x*999/(i%2?400:640)))}))}
 }
 console.log(token,h.dispatch31('授权把陌生件送到书房',true,fault==='network'))
 let step=null,stages=[]
 for(let i=0;i<18000&&h.busy;i++){
  h.step();if(h.pending)await h.pending.done
  if(step!==j.phase){
   step=j.phase
   const m=h.pick32,rec=[+r.time.toFixed(2),j.step,step,m.width,m.contact,m.scale.estimate,j.target?.contacts,j.target?.supported]
   if(process.env.TRACE)console.log(...rec)
   stages.push(rec)
  }
 }
 const m=h.pick32,f=m.fit
 const row={token,finalFrame:m.finalFrame??false,contact:m.contact,truth:{w:o.w*1000,d:o.d*1000,h:o.h*1000,g:+g,deg:+deg},success:j.success,status:h.blocked||j.phase,error:j.success?j.error:null,time:r.time,arm:j.arm,calls:h.calls,contacts:h.contacts+r.physics.collisions,peak:h.hand?.peak,poses:m.poses,tries:m.tries,reviews:m.reviews,proved:m.proved,delta:m.delta,scale:m.scale,fit:f&&{kind:f.kind,dx:f.dx*1000,dy:f.dy*1000,peak:f.peak*1000,angle:f.angle*180/Math.PI,spread:f.spread*1000},stages,events:h.messages.slice(0,5)}
 console.log(token,row.status,row.contacts,row.tries,row.scale.estimate,row.peak)
 writeFileSync('docs/SIM32/'+(process.env.TAG||'')+token+'.json',JSON.stringify(row,null,2))
 h.dispose()
}