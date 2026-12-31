import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {scan,fuse} from '../web/scan32.mjs'
import {loadCell,Weigh,tactile} from '../web/probe32.mjs'
import {Courier} from '../web/open32.mjs'
import map from '../web/example13.mjs'
const dir=new URL('../docs/SIM32/',import.meta.url)
const read=f=>readFileSync(new URL(f,dir),'utf8')
test('invalid depth or inconsistent observation cannot produce a grasp',()=>{
 const a={x:1,y:1,dx:.1,dy:.1,peak:.07,angle:0,family:'box',top:38}
 assert.equal(scan({pose:{tilt:-.6,yaw:0,height:.55},w:16,h:16,f:17,depth:new Float32Array(256).fill(NaN)}).length,0)
 assert.equal(fuse([a,a]),null)
 assert.equal(fuse([a,a,{...a,dy:.101}]).dy,.1)
 for(const b of [{angle:.1},{dx:.11},{peak:.08},{x:Infinity},{family:'cup'},{top:8}])
  assert.equal(fuse([a,{...a,...b},a]),null)
})
test('both jaw distances required for gauge correction',()=>{
 const gauge=(a,b)=>tactile({jaws:[[{col:a},{col:b}]],world:{contactPair(d,_,fn){if(d!=null)fn({numSolverContacts:()=>1,solverContactDist:()=>d})}}},0,{},85)
 assert.equal(gauge(.0006,.0004),84)
 for(const d of [.001,null,NaN])assert.equal(gauge(.0002,d),null)
})
test('wrist bridge rejects bias, dropout, empty jaw and overload',()=>{
 function measure(g,bias=.023,fail=false){
  const cell=loadCell({mass:()=>g/1000},bias),m=new Weigh()
  for(let i=0;i<90&&!m.done;i++)m.tick(cell(m.mm,i,fail&&i===11))
  assert.ok(m.done);return m
 }
 for(const grams of [40,75,110]){
  const m=measure(grams,-.04)
  assert.ok(!m.reason&&Math.abs(grams-m.estimate)<1&&m.upper>=grams)
 }
 for(const m of [measure(75,.2),measure(75,.01,true),measure(0),measure(350)])assert.ok(m.reason)
})
test('approval required, emergency stop discards delayed vision result',async()=>{
 const h=new Courier(map)
 try{
  h.dispatch31('把陌生件送到书房');assert.ok(!h.busy)
  h.dispatch31('授权把陌生件送到书房');assert.ok(h.busy)
  let reply,called=false
  h.request=()=>new Promise(r=>reply=r)
  h.ask([],false,()=>called=true)
  const p=h.pending.done;h.command('急停');reply({objects:[]});await p
  assert.ok(!called&&!h.pending&&h.r.lock&&!h.job.carrying)
 }finally{h.dispose()}
})
test('optical and load sweeps cover expected ranges',()=>{
 const csv=f=>read(f+'.csv').trim().split(/\r?\n/).slice(1).map(row=>row.split(','))
 const optical=csv('scan'),forces=csv('weigh')
 assert.equal(optical.length,42);assert.equal(forces.length,450)
 assert.ok(optical.every(r=>+r[3]===1&&Math.abs(r[5])<2&&Math.abs(r[6])<2&&Math.abs(r[7])<1&&Math.abs(r[8])<1))
 const pass=forces.filter(r=>+r[3]===1)
 assert.equal(pass.length,270)
 assert.ok(pass.every(r=>Math.abs(r[6])<1&&+r[5]>=+r[0]))
})
test('final scene traces include physical trial, retry and all five refusals',()=>{
 const all=readdirSync(dir).filter(f=>/^v2-.*\.json$/.test(f)).map(f=>JSON.parse(read(f)))
 const get=id=>all.find(r=>r.token===id)
 const ok=all.filter(r=>r.success)
 assert.equal(all.length,16);assert.equal(ok.length,11)
 for(const row of all){
  assert.equal(row.contacts,0)
  assert.equal(row.poses.length,8)
  assert.ok(row.tries<=2)
 }
 for(const r of ok)assert.ok(r.proved&&Math.abs(r.delta-.003)<.0001&&r.error<5&&Math.abs(r.scale.estimate-r.truth.g)<1&&r.poses.some(p=>!p.reason))
 assert.equal(get('box_75_miss').tries,2)
 assert.equal(get('box_80_double').tries,2)
 assert.equal(get('box_65__58').tries,0)
 assert.ok(get('box_65__58').poses.every(p=>p.reason))
 assert.ok(Math.abs(get('box_68__92_k_7').fit.angle-7)<.1)
 const remote=get('box_85_network')
 assert.ok(remote.finalFrame&&remote.calls===3&&remote.success)
 for(const [id,reason] of Object.entries({box_125:/限力/,box_350:/超载/,box_65__58:/无可行抓取/,box_75_cell:/测力异常/,box_80_double:/双指接触/})){
  const r=get(id);assert.ok(!r.success&&!r.proved&&r.error===null);assert.match(r.status,reason)
 }
})
