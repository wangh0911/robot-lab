import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import d from '../web/table27.mjs'
import files from '../web/download27.mjs'
import {assembly} from '../web/bridge27.mjs'
import {mass,design,GuardP6,p6screen} from '../web/profile27.mjs'
import {p3screen,referenceP3} from '../web/saferPlus24.mjs'
import {mass as p5} from '../web/profile26.mjs'
const rows=k=>d[k].slice(1)
const read=k=>readFileSync(new URL('../docs/SIM27/'+k,import.meta.url))
test('整机总账与主案底盘一致',()=>{
 const total=rows('balance').at(-1)
 assert.ok(Math.abs(p5*1000-total[1])<.001&&Math.abs(mass*1000-total[2])<.001)
 assert.ok(Math.abs(mass*1000-rows('balance').slice(0,-1).reduce((g,r)=>g+Number(r[2]),0))<.001)
 assert.ok(mass<12&&mass>11.5&&design(1).fixed<mass)
 assert.ok(+rows('reserve')[1][3]<0)
})
test('三维替换、头部全角度与碰撞复核',()=>{
 const parts=assembly.instances.filter(e=>e.family&&e.id.startsWith('V27'))
 assert.equal(parts.length,54);assert.equal(new Set(parts.map(e=>e.tag)).size,54)
 assert.ok(parts.every(e=>assembly.parts[e.geo].pos.length>0))
 assert.ok(rows('fit').length>=170&&rows('fit').every(r=>+r[2]===0))
 assert.ok(rows('sweep').length===161&&rows('sweep').every(r=>+r[3]>9&&+r[4]>24&&+r[5]>17))
 assert.ok(read('XL650-P6.step').length>30000000)
 assert.equal(read('XL650-P6.png').readUInt32BE(16),2400)
})
test('六个 STL 实际下载、平台及有向边',()=>{
 assert.equal(rows('diy').length,6)
 for(const [id,,,l,w,h,,,n] of rows('diy')){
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
  assert.ok(dims.every((q,i)=>Math.abs(q-[l,w,h][i])<.01&&q<=210))
 }
})
test('重复装夹和金属板减材不得隐藏反例',()=>{
 assert.equal(rows('anchors').length,16);assert.equal(rows('locks').filter(r=>r.at(-1)==='滑移风险').length,16)
 assert.equal(rows('first').filter(r=>r[2]==='2.8'&&r.at(-1)==='复核').length,3)
 assert.ok(rows('fea').length===16&&rows('fea').every(r=>r.at(-1)==='初筛内'&&Math.abs(r[5]/r[4]-1)<.025))
})
test('热与疲劳同时保留缺件和堵风记录',()=>{
 const select=(k,env)=>rows(k).filter(r=>r[0]===env)
 assert.ok(select('heat','夏季').every(r=>+r[6]>.1))
 assert.ok(select('heat','高阻堵风').some(r=>+r[6]<0))
 assert.ok(select('fatigue','高阻堵风').some(r=>+r[7]>1))
 assert.ok(select('fatigue','室内').filter(r=>r[2]==='少一处').every(r=>r.at(-1)==='缺件停用'))
})
test('冲击步长及加厚效果与模型边界',()=>{
 assert.equal(rows('drop').length,84)
 assert.ok(rows('drop').every(r=>+r[8]<.1))
 const peak=k=>+rows(k).find(r=>r[0]==='100'&&r[1]==='硬地'&&r[2]==='单侧边缘'&&r[3]==='后盖')[7]
 assert.ok(peak('drop')<12&&peak('pre_drop')>12)
 assert.ok(rows('drop').filter(r=>+r[0]===300).every(r=>r[9]==='压到底'))
 assert.equal(rows('loose').length,48)
})
test('P6 独立名义质量联锁保留 P3 其他校验',()=>{
 const u=new GuardP6().io
 assert.equal(p6screen(u),'');assert.match(p3screen(u),/bodyMass/)
 assert.match(p6screen({...u,bodyMass:mass+.001}),/bodyMass/)
 for(const key of Object.keys(referenceP3)){
  if(key==='bodyMass')continue
  const msg=p6screen({...u,[key]:NaN});assert.ok(msg)
  assert.equal(msg.replace('P6','P3'),p3screen({...referenceP3,[key]:NaN}))
 }
})
test('全部底盘记录、质量扰动和配送记录',()=>{
 assert.equal(rows('track').length,384)
 assert.equal(rows('margin').length,96)
 assert.ok(rows('margin').filter(r=>+r[2]===30).every(r=>+r[6]))
 assert.ok(rows('margin').some(r=>+r[2]===35&&!+r[6]))
 for(const mode of ['normal','stress','blind']){
  const a=JSON.parse(read(mode+'.json'))
  for(const r of a){
   assert.equal(r.mass,mass);assert.equal(r.contacts,0)
   if(mode==='blind')assert.ok(!r.success&&!r.dist&&!r.raised)
   else assert.ok(r.success&&r.raised&&!r.guard&&r.error<10)
  }
 }
 assert.equal(rows('delivery').length,14)
})
test('国内按耗复算',()=>{
 const b=rows('budget')
 for(let i=1;i<4;i++)assert.ok(Math.abs(+b[2][i]-b[0][i]-rows('cost').reduce((s,r)=>s+Number(r[6+i]),0))<.01)
})

import sample from '../web/example13.mjs'
import {Courier} from '../web/profile27.mjs'
test('P6 配送控制器在热故障、松脱和跌落待查时停止',()=>{
 const c=new Courier(sample,'日常'),g=c.r.armGuard
 c.command('授权把杯子送到书房',true);c.step()
 assert.ok(c.busy&&!g.fault)
 for(const fault of [{hotspot:85.54},{hotspot:NaN},{lockCount:15},{lockOK:false},{afterDrop:true}])assert.match(p6screen({...g.io,...fault}),/P6/)
 g.io.hotspot=85.54;c.step()
 assert.ok(!c.busy);assert.match(g.fault,/温度/)
})
