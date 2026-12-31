import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {states,Gesture,stateOf,expression} from '../web/express28.mjs'
import t from '../web/table28.mjs'
import q from '../web/mass28.mjs'
import old from '../web/mass27.mjs'
import {mass,Courier,GuardP7,p7screen} from '../web/profile28.mjs'
import {cooling} from '../web/cooling28.mjs'
import {Service,nominal} from '../web/service28.mjs'
import data from '../web/download28.mjs'
import sample from '../web/example13.mjs'
const rows=k=>t[k].slice(1)
test('P7 mass, ledgers and fitting',()=>{
 assert.ok(Math.abs(mass-old.mass-rows('ledger').reduce((n,r)=>n+Number(r[4]),0)*.001)<1e-10)
 assert.ok(mass>11.8&&mass<11.83&&q.cg[1]<240)
 assert.equal(rows('fit').length,101)
 assert.ok(rows('fit').every(r=>+r[2]===0))
 assert.equal(rows('diy').reduce((a,r)=>a+Number(r[2]),0),10)
 for(const r of rows('diy')){
  const bytes=Buffer.from(data[r[0]],'base64')
  assert.ok(bytes.equals(fs.readFileSync('docs/SIM28/'+r[0]+'.stl')))
  assert.equal(bytes.length,84+50*Number(r[8]))
 }
})
test('state priority and visual transitions',()=>{
 const h={r:{armGuard:{io:{}}},job:{}}
 assert.equal(stateOf(h,true),'listen')
 h.busy=true;assert.equal(stateOf(h,true),'search')
 h.job.lifted=true;assert.equal(stateOf(h),'carry')
 h.r.yielding=true;assert.equal(stateOf(h),'yield')
 h.r.armGuard.io.service=true;assert.equal(stateOf(h),'service')
 h.r.lock=true;assert.equal(stateOf(h),'alert')
 assert.equal(Object.keys(states).length,8)
 const g=new Gesture()
 for(const k of Object.keys(states))for(let i=0;i<600;i++){
  const p=g.pan,v=g.vp,f=g.advance(k,i*.01,.01)
  assert.ok(f.lights.length===9&&f.lights.every(x=>x>=0&&x<=1))
  assert.ok(Math.abs(f.pan)<=30&&Math.abs(f.tilt)<12&&Math.abs(g.vp)<=43)
  if(k==='alert')assert.equal(f.pan,p)
  else assert.ok(Math.abs(g.vp-v)<=1.40001)
 }
 assert.equal(expression('happy',1).shape,'arc')
 assert.equal(expression('alert',1).shape,'cross')
})
test('bump, impact, stepped rim and clearance bounds',()=>{
 const bump=rows('bumper').find(r=>r.slice(0,4).join()==='0.2,1,7,40')
 assert.ok(+bump[7]<.55*bump[8])
 assert.ok(rows('bumper').some(r=>+r[9]>0&&r[10]==='触底'))
 assert.ok(rows('sweep').length===161&&rows('sweep').every(r=>r.slice(1).every(v=>v>0)))
 assert.ok(rows('drop').filter(r=>r[0]==300).every(r=>r[10]==='触底失效'))
 assert.ok(rows('rim').filter(r=>r[1]==='P7'&&r[3]<=80).every(r=>r[6]==='条件内'))
})
test('maintenance remains latched until full sequence',()=>{
 const s=new Service()
 for(let i=0;i<7;i++){
  assert.equal(s.advance({...nominal,permit:true}),false)
  assert.equal(s.index,i)
  assert.equal(s.advance(nominal),true)
 }
 assert.ok(s.complete&&s.time===112&&!s.advance(nominal))
 assert.equal(rows('service').length,17)
})
test('thermal trip latches, malformed inputs and guard integrity',()=>{
 const g=new GuardP7();assert.equal(p7screen(g.io),'')
 for(const key of ['bodyMass','witnessOK','lockCount','lockOK','ductOK','afterDrop','thermalAlarm','hotspot','coverLatched','service','forceCap','gripProof'])assert.ok(p7screen({...g.io,[key]:undefined}),key)
 assert.ok(p7screen({...g.io,hotspot:56}))
 const u=cooling({block:.99})
 for(let i=0;i<260;i++)u.advance(.02)
 assert.ok(u.alarm);u.block=0;u.advance(.1);assert.ok(u.alarm)
 assert.ok(cooling({watts:NaN}).alarm)
 assert.equal(rows('thermal').length,60)
 assert.ok(rows('fault').length===8&&rows('fault').every(r=>+r[2]))
})
test('no authority by default, online interlock stops a mission',()=>{
 const h=new Courier(sample,'日常')
 h.command('把杯子送到书房',true);assert.ok(!h.busy)
 h.command('授权把杯子送到书房',true);h.step();assert.ok(h.busy)
 h.thermal.fan=false;h.step()
 assert.ok(!h.busy&&h.r.armGuard.fault)
 assert.equal(stateOf(h),'alert')
 h.dispose()
})
test('regression snapshot preserves failed trials too',()=>{
 const d=rows('delivery')
 assert.equal(d.length,14)
 assert.ok(d.every(r=>+r[4]===0&&(r[0]==='深度全失'?r[3]==0&&r[7]==0:+r[3]&&+r[5]<10)))
 assert.equal(rows('track').length,384)
 assert.equal(rows('surface').length,108)
 assert.equal(rows('margin').filter(r=>r[2]==30&&+r[6]).length,48)
 assert.ok(rows('surface').filter(r=>r[0]==='地毯').every(r=>!+r[6]))
})
