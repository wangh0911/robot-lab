import test from 'node:test'
import assert from 'node:assert/strict'
import {order31,link,Courier} from '../web/open31.mjs'
import {run} from '../web/carrier31.mjs'
import {proxy} from '../web/objects31.mjs'
import sample from '../web/example13.mjs'
import data from '../web/table31.mjs'
import {readFileSync} from 'node:fs'
test('free queries do not imply authorization',()=>{
 for(const query of ['花纹螺丝刀','蓝色带标签的包装','小号陶瓷茶壶','USB-C转接头']){
  assert.deepEqual(order31('小砾，授权把'+query+'送到厨房'),{query,name:'厨房',authorized:true})
  assert.equal(order31('把'+query+'送到书房').authorized,false)
 }
 for(const s of ['急停','授权继续配送','未授权把杯子送到厨房','请授权拿茶壶送到书房'])assert.equal(order31(s),null)
})
test('remote boxes need unique geometry, confidence and a physical envelope',()=>{
 const o={match:true,score:.9,box:[100,100,200,200]}
 const h={rect:[64,40,64,40],score:.95,key:'样'}
 assert.equal(link({objects:[o]},[h],true),h)
 assert.equal(link({objects:[]},[h]),null)
 for(const [obj,hits] of [[[o,o],[h]],[[o],[h,h]],[[o],[{...h,key:null}]],[[o],[]],[[{...o,score:.4}],[h]]])assert.throws(()=>link({objects:obj},hits))
})
test('stop discards asynchronous answer and requires fresh authorization',async()=>{
 const h=new Courier(sample),j=h.job
 try{
  h.dispatch31('把徽章送到客厅');assert.ok(!h.busy)
  h.dispatch31('授权把徽章送到书房');assert.ok(h.busy)
  let respond,acted=false
  h.request=()=>new Promise(r=>respond=r)
  h.ask([],false,()=>acted=true)
  const p=h.pending.done
  h.command('急停');respond({objects:[]});await p
  assert.ok(!acted&&!h.pending&&h.r.lock&&!j.carrying)
 }finally{h.dispose()}
})
test('physical proxy constraints and heavy rig',()=>{
 assert.throws(()=>proxy('x','box',Infinity))
 assert.throws(()=>run({mode:'left',grams:600}))
 assert.ok(run().ok)
 assert.match(run({support:false,mode:'left',grams:500}).reason,/摩擦/)
 assert.match(run({fault:'lag'}).reason,/越限|超时/)
 assert.match(run({fault:'jam'}).reason,/未确认/)
 const rows=data.trim().split('\n').slice(1).map(s=>s.split(','))
 assert.equal(rows.length,300);assert.equal(rows.filter(r=>r[8]==='1').length,264);assert.equal(rows.filter(r=>r[9]==='1').length,240)
})
test('taught sample, overload and interruption evidence',()=>{
 const log=k=>JSON.parse(readFileSync(new URL('../docs/SIM31/'+k+'.json',import.meta.url)))
 const [a,b]=log('kitchen')
 assert.ok(a.success&&!a.cloud&&!a.contacts&&a.validated)
 assert.ok(!b.success&&!b.lifted&&!b.validated&&!b.cloud)
 assert.ok(log('bed')[0].success)
 assert.ok(log('bad').every(r=>!r.validated&&!r.success))
})
test('synthetic protocol exercises independent geometry and contact checks',()=>{
 const rows=JSON.parse(readFileSync(new URL('../docs/SIM31/box.json',import.meta.url)))
 assert.equal(rows.length,9)
 const retry=JSON.parse(readFileSync(new URL('../docs/SIM31/soft.json',import.meta.url)))[0]
 assert.ok(retry.kind==='soft'&&retry.peak<=1.85)
 const evidence=rows.map(r=>r.kind==='soft'?retry:r)
 for(const r of evidence)assert.ok(r.success&&r.validated&&!r.contacts&&r.log.some(([step])=>step==='check')&&r.error<10,r.kind)
})
