import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Hand,article,objects,contact} from '../web/hand30.mjs'
import {simulate} from '../web/trial30.mjs'
import {mass,GuardP9,Courier} from '../web/profile30.mjs'
import tables from '../web/table30.mjs'
import sample from '../web/example13.mjs'
const records=name=>JSON.parse(readFileSync(new URL('../docs/SIM30/'+name+'.json',import.meta.url),'utf8'))
const rows=name=>tables[name].trim().split('\n').slice(1).map(s=>s.split(','))
test('P9 mass, calibration and travel limits',()=>{
 assert.ok(mass>11.96&&mass<11.98)
 const g=new GuardP9();assert.ok(!g.safe());g.io.padsOK=false;assert.match(g.safe(),/指垫/)
 for(const w of [65,129])assert.match(new Hand(article('cup',{w})).fault,/开度/)
 assert.throws(()=>article('box',{mu:NaN}),RangeError)
 assert.throws(()=>article('unknown'))
 for(const arg of [{reading:false},{external:NaN},{power:false},{acc:Infinity},{external:66}]){
  const h=new Hand(article('cup'));h.tick(.01,arg);assert.ok(h.fault);const prev=h.fault;h.tick(.01);assert.equal(h.fault,prev)
 }
})
test('Adaptive force, offset centering and finite rate for all shapes',()=>{
 assert.equal(rows('bench').length,210);assert.ok(rows('bench').every(r=>r[5]==='1'))
 for(const key in objects){
  const o=article(key,{offset:4}),h=new Hand(o)
  assert.equal(contact(o,-1)[3],0)
  while(h.time<5.5&&!h.settled&&!h.fault){let old=h.position;h.tick(.01);assert.ok(Math.abs(old-h.position)<.040001)}
  assert.ok(h.settled&&h.peak<=o.max&&h.margin>0,key)
  assert.ok(Math.abs(h.offset)<.2)
  assert.equal(h.zones.length,2)
  for(const a of h.zones)assert.ok(Math.abs(a[0]+a[1]+a[2]-a[3])<1e-10)
 }
})
test('Dual wrist interlock and asymmetric loads',()=>{
 const a=simulate({mode:'pair'})
 assert.ok(a.success);assert.equal(a.total,137);assert.ok(Math.abs(a.road.kg-mass-.137)<1e-6)
 let last=a.trace[0]
 for(const row of a.trace){
  assert.ok(row.t>=last.t-1e-7)
  assert.ok(row.hands.some((h,i)=>h.slide===last.hands[i].slide))
  if(row.speed>.01)assert.ok(row.hands.every(h=>h.held&&h.slide<1e-7))
  last=row
 }
 assert.ok(last.hands.every(h=>h.placed&&!h.held))
 assert.ok(a.boost>0&&a.axisStress<180)
 for(const p of [{mode:'pair',second:'box'},{permit:false},{offset:5},{routeCheck:true,kind:'bumpy',height:12},{mu:.1}])assert.ok(!simulate(p).started)
})
test('Pulse, loss and wet surface',()=>{
 const a=simulate({fault:'pulse'}),b=simulate({active:false,fault:'pulse'})
 assert.ok(a.success&&a.maxSlip<.2&&!b.success&&b.maxSlip>=12)
 assert.match(simulate({key:'soft',fault:'wet'}).reason,/2 mm/)
 assert.match(simulate({mode:'right',fault:'one'}).reason,/右臂.*失衡/)
 assert.match(simulate({mode:'pair',fault:'lost'}).reason,/丢失/)
})
test('Physical runs and room regressions, including denied starts',()=>{
 const r=rows('runs')
 assert.equal(r.length,168)
 for(const [i,n]of [['0',74],['1',84]])assert.equal(r.filter(s=>s[9]===i&&s[12]==='1').length,n)
 assert.equal(rows('pair').filter(s=>s[12]==='1').length,15)
 const delivery=['normal','stress','layout'].flatMap(records)
 assert.equal(delivery.length,20)
 assert.ok(delivery.every(r=>r.success&&r.validated&&r.raised&&r.released&&r.contacts===0&&r.error<10))
 assert.equal(new Set(delivery.map(r=>r.arm)).size,2)
 assert.ok(records('layout')[4].retried&&records('layout')[4].cupChecks.at(-1).fit)
 assert.ok(records('blind').every(r=>!r.success&&r.dist===0))
 assert.ok(records('fault').every(r=>r.guard&&r.blocked&&!r.success&&!r.released))
})
test('Force log alignment with original room trace and authorization',()=>{
 const h=new Courier(sample,'日常');h.command('把杯子送到书房');assert.ok(!h.busy)
 h.job.trace=[[2.22,'carry',0,0,0,0,2,1,0,0,0,0,'']]
 h.gripLog=[[2.22,'carry',0,75,1,1,1,.3,0,0,2]]
 assert.match(h.csv(),/0,75,1,1,1,0.3,0,0/)
 h.dispose()
})
