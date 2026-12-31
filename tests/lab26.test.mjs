import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import d from '../web/table26.mjs'
import files from '../web/download26.mjs'
import {assembly} from '../web/bridge26.mjs'
import m from '../web/mass26.mjs'
import {confirmCup,mass,design} from '../web/profile26.mjs'
import {mass as old,design as prior} from '../web/power25.mjs'
const rows=k=>d[k].slice(1)
const read=k=>readFileSync(new URL('../docs/SIM26/'+k,import.meta.url))
test('四块侧盖安装和配重',()=>{
 const p=assembly.instances.filter(e=>['C03','C08'].includes(e.id))
 assert.equal(new Set(p.map(e=>e.tag)).size,4)
 assert.ok(p.every(e=>assembly.parts[e.tag]&&e.tag===e.geo))
 assert.ok(Math.abs(m.new-rows('moments').reduce((a,r)=>a+Number(r[1]),3))<1e-6)
 assert.ok(Math.abs(1000*(mass-old)-(m.new-m.old))<1e-6&&mass+.15<12.5)
 assert.equal(design(1,1).fixed,prior(1).fixed+m.delta)
 assert.equal(design(1,1).sz,prior(1).sz+m.sz)
 assert.ok(rows('fit').every(r=>+r[3]===0&&+r[2]>=.4))
})
test('STL 下载与本地文件逐字节相同，排布及有向边闭合',()=>{
 assert.equal(rows('print').length,7)
 for(const [id,l,w,h,n] of rows('print')){
  const b=read(id+'.stl'),edges=new Set(),dims=[0,0,0]
  assert.deepEqual(Buffer.from(files[id],'base64'),b)
  assert.equal(b.readUInt32LE(80),+n);assert.equal(b.length,84+50*n)
  for(let i=96;i<b.length;i+=50){
   const pts=[0,1,2].map(j=>[0,1,2].map(k=>{
    const f=b.readFloatLE(i+j*12+k*4)
    assert.ok(f>=0);dims[k]=Math.max(dims[k],f);return f
   }).join(','))
   pts.forEach((a,j)=>{const e=a+'>'+pts[(j+1)%3];assert.ok(!edges.has(e));edges.add(e)})
  }
  for(const e of edges)assert.ok(edges.has(e.split('>').reverse().join('>')))
  assert.ok(dims.every((q,i)=>Math.abs(q-[l,w,h][i])<1e-4&&q<=210))
 }
})
test('试片误差与刚度筛选',()=>{
 assert.equal(rows('tolerance').length,300)
 for(const [g,a,b,c,r,state] of rows('tolerance')){
  assert.ok(Math.abs(g-a-b-c-r)<1e-6);assert.equal(state==='保留余隙',+r>=.1)
 }
 for(const h of ['3','6']){
  const peak=k=>Math.max(...rows('flex').filter(r=>r[0]===k&&r[4]===h).map(r=>+r[6]))
  assert.ok(peak('P5-4')<peak('P4')&&peak('P5-2')>peak('P4'))
 }
})
test('两款电机与35 mm反例',()=>{
 assert.equal(rows('track').length,384)
 const t=rows('track').filter(r=>r[0]==='FIT0185'),bad=t.filter(r=>+r[7]===0)
 assert.equal(t.length,192);assert.equal(bad.length,4)
 assert.ok(bad.every(r=>+r[6]===35&&r[8]==='反向滑移'))
})
test('拒绝单帧、深度不足、异物、偏移与无效值',()=>{
 const a={key:'杯',color:'红',x:1,y:1,dx:.08,dy:.08,peak:.1,score:.99,rangeVotes:8}
 for(const b of [{key:'盒'},{color:'蓝'},{x:1.01},{score:.91},{dx:NaN},{dy:0},{rangeVotes:5},{peak:.12}]){
  assert.equal(confirmCup([a,{...a,...b},a]),null)
 }
 assert.equal(confirmCup([a]),null);assert.equal(confirmCup([a,null,a]),null)
 assert.equal(confirmCup([a,{...a,y:1.005},a]).y,1)
})
test('逐帧重算全部杯子复核，未授权的深度故障不得启动',()=>{
 let count=0
 for(const [mode,n] of [['normal',8],['stress',4],['blind',2]]){
  const runs=JSON.parse(read(mode+'.json'))
  assert.equal(runs.length,n)
  for(const r of runs){
   assert.equal(r.contacts,0)
   if(mode==='blind'){assert.ok(!r.success&&!r.raised&&!r.dist&&!r.t&&r.state.includes('未取得'));continue}
   assert.ok(r.success&&r.raised&&r.error<10&&!r.guard)
   if(!r.order.includes('杯'))continue
   count++;assert.ok(r.cupChecks.length)
   for(const {samples,fit} of r.cupChecks){
    assert.ok(samples.every((s,i)=>!i||s.t-samples[i-1].t>.12))
    assert.deepEqual(confirmCup(samples.map(s=>s.hit)),fit);assert.ok(fit)
   }
  }
 }
 assert.equal(count,6)
 assert.ok(rows('delivery').some(a=>+a[5]>24&&+a[6]<10))
})
