import {Courier} from '../../web/open31.mjs'
import {proxy} from '../../web/objects31.mjs'
import map from '../../web/example13.mjs'
import {writeFileSync} from 'node:fs'
const out=[],mode=process.argv[2]||'kitchen'
for(const grams of (mode==='bed'?[75]:[75,350])){
 const h=new Courier(map),r=h.r,j=h.job
 h.placeSample(proxy('柠檬糖','box',84,74,grams),mode==='bed'?{x:1.46,y:3.17}:mode==='local'?{x:6.22,y:1.77}:{x:6.91,y:1.38})
 h.dispatch31('授权把柠檬糖送到书房',true,false)
 for(let i=0;i<16000&&h.busy;i++)h.step()
 out.push({grams,tail:h.messages.slice(0,3),success:j.success,reason:j.phase,contacts:h.contacts+r.physics.collisions,validated:h.validated,cloud:h.calls,arm:j.arm,error:j.error,lifted:j.lifted})
 console.log(out.at(-1))
 h.dispose()
 writeFileSync('docs/SIM31/'+mode+'.json',JSON.stringify(out,null,2))
}