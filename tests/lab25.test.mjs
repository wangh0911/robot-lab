import test from 'node:test'
import assert from 'node:assert/strict'
import {Receiver,pack} from '../web/packet25.mjs'
import {link,check,nominal} from '../web/control25.mjs'
import {Courier,profile25} from '../web/courier25.mjs'
import {mass,design,shoulder} from '../web/power25.mjs'
import {assembly} from '../web/bridge25.mjs'
import sample from '../web/example13.mjs'
import d from '../web/table25.mjs'
const near=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)
const sampleHit={key:'盒',x:3,y:4,dx:.105,dy:.066,peak:.048,score:.98}
test('48 byte observation, all 384 single bit corruptions, logs, duplicate, stale, bad type',()=>{
 const r=new Receiver(),b=pack(1,sampleHit)
 r.ask(1,2)
 for(let j=0;j<384;j++){const c=b.slice();c[j>>3]^=1<<(j%8);assert.equal(r.take(c,165),null)}
 for(const x of [b.slice(1),new TextEncoder().encode('serial ready'),pack(2,sampleHit),pack(1,{...sampleHit,key:'前进'}),pack(1,{...sampleHit,x:NaN}),pack(1,{...sampleHit,score:.85})])assert.equal(r.take(x,165),null)
 assert.equal(r.take(b,1),null);assert.equal(r.take(b,203),null)
 r.ask(2,205);assert.equal(r.take(b,207),null)
 const p=pack(2,sampleHit)
 assert.equal(r.take(p,360).key,'盒');assert.equal(r.take(p,363),null)
 assert.throws(()=>r.ask(2,600))
})
test('link throughput independent of NPU ceiling',()=>{
 assert.ok(link(921600,8,45).ok)
 assert.ok(!link(921600,10,20).ok&&!link(460800,8,20).ok&&!link(921600,8,100).ok)
 assert.equal(check(nominal),'')
 for(const [k,val] of Object.entries({baud:115200,bus:10.2,temperature:70,latencyMs:201,calibrated:false,hz:10,heartbeatMs:101}))assert.ok(check({...nominal,[k]:val}))
})
test('isolated controller, missing authorization and fault cases',()=>{
 const h=new Courier(sample,'日常')
 h.command('把杯子送到书房');assert.ok(!h.busy)
 h.command('授权把杯子送到书房');assert.ok(h.busy)
 h.telemetry.heartbeatMs=101;h.step();assert.ok(!h.busy);assert.match(h.r.sensor25.fault,/心跳/)
 h.telemetry.heartbeatMs=5;h.step();assert.ok(!h.busy)
 const v=new Courier(sample,'日常',undefined,{...profile25,sensor:{drop:1}})
 v.command('授权把盒子送到客厅');assert.ok(!v.busy);assert.match(v.r.sensor25.fault,/深度/)
 const q=new Courier(sample,'日常')
 q.r.armGuard.io.midSupport=false;assert.match(q.r.armGuard.safe(),/机械/)
})
test('design, mass, new geometry and shoulder factors',()=>{
 assert.equal(new Set(assembly.instances.map(e=>e.tag)).size,assembly.instances.length)
 assert.equal(assembly.instances.filter(e=>e.id==='H08').length,4)
 const g=+d.head.find(r=>r[0]==='.65'||r[0]==='0.65')[3]
 near(mass,12.282889813+(g-195.188479581)/1000)
 assert.ok(g<206&&mass+.15<12.5)
 for(const i of [0,1]){let s=design(i);near(s.fixed+s.arm*.002,mass)}
 near(shoulder(0,.218,.15),shoulder(0,0,.15))
 assert.ok(shoulder(45,.218,.15)>shoulder(45,0,.15))
})
test('384 track cases incl. counterexamples and unchanged 0.88 Nm / 1.95 A limits',()=>{
 const r=d.track.slice(1);assert.equal(new Set(r.map(x=>x.slice(0,7).join())).size,384)
 for(const a of r)assert.ok(+a[10]<=1.95001&&+a[9]>0)
 const score=(m,g,s)=>r.filter(a=>a[0]===m&&+a[3]===g&&+a[6]===s&&a[7]==='1').length
 assert.equal(score('FIT0185',150,30),12);assert.equal(score('FIT0403',150,30),6)
 assert.equal(score('FIT0185',0,35),8)
})
test('all loads and non-passing deliveries retained',()=>{
 assert.equal(d.normal.length,8);assert.ok(d.normal.every(a=>a.success&&a.raised&&!a.contacts&&a.error<=20&&a.gap>0))
 assert.equal(d.stress.length,4);assert.ok(d.stress.some(q=>!q.success&&q.error>20))
 assert.ok(d.blind.every(q=>!q.success&&!q.dist&&!q.raised))
 assert.equal(d.energy.length,136);assert.equal(d.heat.length,28)
 assert.ok(d.energy.some(a=>+a[8]>0));assert.ok(d.heat.some(a=>a[6]==='0'))
})
test('rolled up cost is not an approval criterion',()=>{
 assert.equal(new Set(d.bom.slice(1).map(x=>x[0])).size,67)
 for(let i=0;i<3;i++)near(d.bom.slice(1).reduce((s,x)=>s+Number(x[i+5]),0),+d.cost[2][i+1])
 near(+d.cost[2][2],9441.24)
 assert.equal(d.channels.length,11)
})
test('plastic parts reconcile to CAD groups without duplicate mass',()=>{
 const rows=d.materials.slice(1),ids=rows.flatMap(r=>r[0].split(' '))
 assert.equal(new Set(ids).size,ids.length)
 assert.equal(rows.length,12)
 assert.equal(rows.reduce((n,r)=>n+Number(r[3]),0),21)
 for(const row of rows){
  const matches=assembly.instances.filter(i=>row[0].split(' ').includes(i.id)&&!i.study)
  assert.equal(matches.length,+row[3],row[0])
 }
 near(rows.reduce((n,r)=>n+Number(r[5]),0),1466.334053)
 const [a,b,c]=d.head.slice(1)
 near(+b[1],+rows[0][5])
 near(+b[1]-a[1],5.107816)
 assert.ok(+b[3]<=206&&+c[3]>206)
})
