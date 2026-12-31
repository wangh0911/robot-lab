import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {run,terrain,absorber} from '../web/terrain29.mjs'
import {profile29,design,mass,Courier,GuardP8} from '../web/profile29.mjs'
import {mass as previous} from '../web/profile28.mjs'
import {assembly} from '../web/bridge29.mjs'
import t from '../web/table29.mjs'
import sample from '../web/example13.mjs'
const rows=k=>t[k].slice(1)
test('ledger agrees with hull, layout and mass',()=>{
 const d=design()
 assert.ok(mass<12&&mass>11.95&&Math.abs(d.fixed+2*d.arm*.001-mass)<.00001)
 assert.ok(Math.abs(previous+rows('ledger').reduce((s,r)=>s+ +r[4],0)/1000-mass)<1e-8)
 assert.equal(assembly.instances.filter(e=>e.id==='S29').length,12)
 assert.equal(assembly.instances.filter(e=>e.id==='T03').length,6)
 assert.equal(rows('fit').length,108)
 assert.ok(rows('fit').every(r=>+r[2]===0))
 assert.ok(rows('fit').filter(r=>r[0].startsWith('T03')&&r[1].startsWith('T09')).every(r=>+r[3]===.5))
 assert.equal(d.limit,.88);assert.equal(d.motor.maxI,1.95)
})
test('reject invalid or unauthorised trials',()=>{
 for(const opt of [{ratio:0},{height:NaN},{floor:'mud'},{speed:.6},{grams:300},{assist:'false'},{kind:'other'}])assert.throws(()=>run(opt))
 const u=run({permit:false})
 assert.equal(u.status,'locked');assert.equal(u.travel,0)
})
test('terrain and gear ratio affect simulated outcome',()=>{
 const stock=run({ratio:1}),p8=run()
 assert.equal(stock.status,'retreat');assert.equal(p8.status,'pass')
 assert.ok(p8.peakAmp<=1.95&&p8.maxPitch>5&&p8.traces.length>200)
 assert.ok(p8.traces.every(r=>r.sides.every(s=>s.N>=0&&s.pressure>=0&&s.slip>=0&&s.slip<=1)))
 assert.equal(run({floor:'wet',height:30}).status,'retreat')
 assert.ok(terrain({kind:'dip',height:10}).some(c=>c.tag==='dip'))
})
test('suspension settles, split traction and limited retries',()=>{
 const step=absorber()
 let result
 for(let i=0;i<120;i++)result=step(60)
 assert.ok(Math.abs(result.x-60/340)<.00001)
 const split={kind:'split',floor:'hard'}
 const a=run(split),b=run({...split,assist:false})
 assert.ok(a.maxDrift<b.maxDrift&&a.peakSlip<b.peakSlip&&a.peakSlip>0)
 const p={floor:'hard',kind:'snare'}
 const u=run(p)
 assert.ok(u.attempts===1&&u.status==='pass'&&u.traces.some(r=>r.speed<-.04))
 assert.equal(run({...p,rearClear:false}).attempts,0)
 assert.equal(run({...p,kind:'jam'}).status,'locked')
 for(const kind of ['shoe','cable','clutter'])assert.equal(run({kind,floor:'hard'}).status,'avoid')
})
test('matrix integrity, including adverse results',()=>{
 const old=rows('baseline'),road=rows('road')
 assert.equal(old.length,108);assert.equal(road.length,336)
 assert.equal(old.filter(r=>r[0]==='rug'&&+r[5]).length,0)
 assert.equal(rows('single').filter(r=>r[1]==='rug'&&+r[8]).length,0)
 assert.equal(road.filter(r=>r[1]==='rug'&&r[2]<=30&&+r[8]).length,36)
 assert.equal(road.filter(r=>r[1]==='wet'&&r[2]<=30&&+r[8]).length,4)
 assert.equal(rows('impact').filter(r=>r[0]==='crawl'&&r[3]!=='wet'&&r[4]<=30&&+r[5]&&r[10]==='筛选内').length,72)
 assert.equal(rows('impact').filter(r=>r[0]==='road'&&r[3]==='rug'&&r[4]<=30&&r[10]==='复核').length,8)
 assert.equal(rows('history').length,600)
 assert.ok(rows('wear').every(r=>r[7]==95238&&+r[4]>0))
 for(const k of ['road','single','tuning','grip','special','crawl']){
  const csv=readFileSync('docs/SIM29/'+k+'.csv','utf8').trim().split(/\r?\n/)
  assert.equal(csv.length,t[k].length)
  for(const [i,row] of t[k].entries())assert.equal(row.join(','),csv[i])
 }
})
test('P8 guards and delivery logs',()=>{
 const g=new GuardP8()
 assert.equal(g.safe(),'')
 for(const k of ['rollersOK','treadOK','tractionOK','coverLatched','lockOK']){
  g.io[k]=false;assert.ok(g.safe());g.io[k]=true
 }
 g.io.bodyMass=previous;assert.ok(g.safe())
 const h=new Courier(sample,'日常')
 assert.equal(h.r.armGuard.io.bodyMass,profile29.mass)
 h.command('授权把盒子送到客厅',true);h.step();assert.ok(h.busy)
 h.r.armGuard.io.tractionOK=false;h.step()
 assert.ok(!h.busy&&h.r.armGuard.fault);h.dispose()
 const a=rows('delivery')
 assert.equal(a.length,14)
 assert.ok(a.every(r=>+r[4]===0&&(r[0]==='blind'?+r[3]===0&&+r[7]===0:+r[3]===1&&+r[5]<10)))
})
