import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Guard24,healthy24} from '../web/interlock24.mjs'
import {Recovery24,failModes} from '../web/recovery24.mjs'
import {Power24,relays} from '../web/power24.mjs'
import {rectangle24,agree24,validBox24} from '../web/box24.mjs'
import {profile24,chassis24,assist,transmission,wormEfficiency} from '../web/profile24.mjs'
import d from '../web/sim24/data.mjs'
import cad from '../web/sim24/cad.mjs'
const data=k=>d[k].slice(1)
const sum=(a,k)=>a.reduce((v,r)=>v+Number(r[k]),0)
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,String(a)+' ≠ '+b)
const idle=()=>[0,1].map(()=>({target:0,angle:0,slide:0,extension:0}))
const at=(k,name)=>data(k).find(v=>v[0]===name)
const off={K0:false,K1:false,Kp:false,enable:false}
const pins={star:0,independent:0,pack:12,temp:30,Ia:0,Ib:0,cmdA:false,cmdB:false,pgA:true,pgB:true,fuseA:true,fuseB:true,
 ...off,stopA:true,stopB:true,coldA:true,coldB:true,chain:true,arm:false,reset:false,disconnected:false}

test('D24.10 mass follows the assembly, accounting for both carriages exactly once',()=>{
 const m=profile24.mass
 near(m,d.mass.total[0],1e-10)
 near(sum(data('weights'),2),m,1e-8)
 near(chassis24.arm*.002+chassis24.fixed,m,1e-8)
 assert.ok(m+.15<12.5&&m>12.3)
 assert.ok(+data('mass-study')[0][7]>12.5)
 assert.equal(cad.instances.length,407)
 assert.equal(data('BOM').length,150)
 assert.equal(sum(data('BOM'),2),cad.instances.length)
 assert.equal(cad.hits.length,0)
 assert.equal(d.sweep[0],437)
 assert.ok(d.rotors.length===145&&data('rotors').every(r=>+r[4]===0))
 assert.equal(assist(65),0)
 assert.ok(wormEfficiency(.07)>wormEfficiency(.12))
 assert.ok(transmission(0,0,150).required>transmission(0,0,0).required)
 assert.ok(profile24.wristSpeed<=.016756&&profile24.shoulderRate<=1)
})
test('Recovery starts inhibited. Missing keys, stuck reset, stale values and reset with current cannot clear a fault',()=>{
 const a=new Power24()
 for(let i=0;i<120;i++)assert.deepEqual(a.step({...pins,arm:true},.001),off)
 a.step(pins,.001);assert.equal(a.step({...pins,arm:true},.001).Kp,true)
 assert.deepEqual(a.step({...pins,reset:true},.001),off)
 assert.equal(a.stage,'lock')
 const reset={...pins,disconnected:true,reset:true}
 for(let i=0;i<3;i++)a.step(reset,.001)
 assert.equal(a.stage,'lock')
 for(const f of [{K0:true},{Kp:true},{K1:true},{temp:55},{arm:true},{arm:undefined},{disconnected:false},{star:1},{independent:.17},{Ia:-1},{cmdB:true},{reset:null},{stopA:false}]){
  a.step(pins,.001);a.step({...reset,...f},.001)
  assert.equal(a.stage,'lock',JSON.stringify(f))
 }
 a.step(pins,.001);a.step(reset,.006);assert.equal(a.stage,'lock')
 a.step(pins,.001);a.step(reset,.001);assert.equal(a.stage,'off')
 assert.deepEqual(a.command,off)
 for(const f of [null,{...pins,arm:null},{...pins,K0:null},{...pins,cmdA:null},{...pins,disconnected:undefined}]){
  const q=new Power24();q.step(f,.001);assert.equal(q.stage,'lock')
 }
})
test('Interlocked shutdown and recovery under ten injections including all three persistent source paths',()=>{
 let live=0
 for(const f of failModes){
  const m=new Recovery24()
  m.start()
  const angle=m.arms[0].angle
  assert.ok(m.motion&&angle>0)
  m.interrupt(f)
  assert.deepEqual(m.pwr.command,off)
  assert.ok(m.guard.fault&&!m.motion&&!m.pwr.command.enable)
  m.acknowledge();assert.equal(m.last,'拒绝复位')
  m.wait()
  if(m.route!=='断开'){live++;assert.ok(m.volts>12.5)}
  else assert.ok(m.volts<1)
  m.acknowledge();m.start()
  assert.equal(m.pwr.stage,'lock')
  assert.equal(m.arms[0].angle,angle)
  m.service()
  if(m.volts>=1){m.acknowledge();assert.equal(m.last,'拒绝复位')}
  m.wait();m.acknowledge()
  assert.equal(m.pwr.stage,'off')
  assert.equal(m.guard.fault,'')
  assert.equal(m.arms[0].angle,angle)
  assert.ok(!m.motion&&relays.every(k=>!m.actual[k]))
  m.start()
  assert.ok(m.motion&&m.arms[0].angle>angle)
 }
 assert.equal(live,3)
 assert.equal(data('weld').filter(r=>r[4]!=='断路').length,live)
 assert.ok(data('power-faults').length>=39)
})
test('All feedback values must be credible. A latched stop cannot auto-resume',()=>{
 for(const [k,v]of Object.entries(healthy24)){
  const ctrl=new Guard24()
  ctrl.io[k]=typeof v==='boolean'?1:NaN
  assert.deepEqual(ctrl.step(idle(),.02),[0,0],k)
  assert.ok(ctrl.fault&&!ctrl.reset(),k)
  ctrl.io[k]=v;ctrl.step(idle(),.02);assert.ok(ctrl.fault)
  assert.ok(ctrl.reset())
 }
 for(const patch of [{ratedGrams:150.1},{power:false},{wristMmSec:-16.757},{latchMs:10.0001},{pawlOffsetMm:-.04001},{returnN:2.2999},{pawlG:1.801},{noseMm:.4499},{lashMm:.07001},{bus:14.8},{insideC:55},{coilC:70},{regenTemp:70},{speed:1.02},{floorGapMm:11.49}]){
  const g=new Guard24()
  Object.assign(g.io,patch)
  assert.deepEqual(g.step(idle(),.02),[0,0])
  assert.ok(g.fault)
 }
 for(const dt of [0,-1,Infinity,.0501,NaN]){const g=new Guard24();g.step(idle(),dt);assert.ok(g.fault)}
})
test('One drum only. Shoulder release pulses cannot coincide and measured overspeed latches',()=>{
 const g=new Guard24(),a=idle()
 a[0].target=a[1].target=1
 let motions=0
 for(let i=0;i<75;i++){
  const mask=g.step(a,.02)
  assert.ok(g.stages.filter(k=>k===2).length<=1)
  motions+=mask.filter(k=>k===1).length
 }
 assert.ok(motions>10)
 a[0].angle=.021;assert.deepEqual(g.step(a,.02),[0,0]);assert.match(g.fault,/反馈超速/)
 for(const mode of ['single','two','turn']){
  const u=new Guard24(),b=idle();b[1].extension=.003
  if(mode==='two')b[0].extension=.001
  if(mode==='turn')b[0].target=.1
  let cycles=0
  for(let i=0;i<18;i++)cycles+=u.step(b,.02)[1]===2
  if(mode==='single'){
   assert.ok(cycles>0)
   u.io.retractProof=false
   assert.deepEqual(u.step(b,.02),[0,0]);assert.match(u.fault,/回读/)
  }else{assert.equal(cycles,0);assert.ok(u.fault)}
 }
})
test('No-assist drop margin is conditional and counterexamples remain visible',()=>{
 const c=data('W35-catch')
 assert.equal(c.length,432)
 const edge=c.filter(r=>r[1]==='150'&&r[2]==='10'&&r[3]==='16.756')
 const qualified=edge.find(r=>r[0]==='配组上限')
 assert.ok(qualified[17]==='边界停用'&&+qualified[7]===8192&&+qualified[8]===0)
 near(+qualified[11],9.110722,1e-5)
 near(+qualified[14],.070215,1e-5)
 assert.equal(+edge.find(r=>r[0]==='导套磨损')[8],226)
 assert.ok(c.filter(r=>['设计范围内','边界停用'].includes(r[17])).every(r=>+r[1]<=150&&+r[2]<=10&&+r[3]<=16.756&&+r[11]<10&&+r[14]>0&&+r[15]*2<=100&&+r[16]<=5))
 assert.ok(data('coupled').some(r=>+r[1]===150&&+r[7]>13))
 assert.ok(+at('W35-budget','含整根簧质量')[2]<=1.8)
 assert.ok(+at('W35-budget','不利起始吸力')[2]>=3.487)
 assert.ok(+at('W35-budget','较弱材料对照')[2]<3.487)
})
test('Synthetic RGB-D accepts well-filled consistent rectangles without simulator transforms',()=>{
 const ref={w:.104,d:.068,h:.048}
 function hit(angle,ox=0,hollow=false){
  const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),pts=[]
  for(let i=0;i<=40;i++)for(let j=0;j<=32;j++){
   if(hollow&&i&&i!==40&&j&&j!==32)continue
   const x=(i/40-.5)*ref.w,y=(j/32-.5)*ref.d
   pts.push([1+x*c-y*s+ox,2+x*s+y*c])
  }
  return {measured:rectangle24(pts),x:1+ox,y:2,peak:ref.h,key:'盒',score:.98,
    dx:ref.w*Math.abs(c)+ref.d*Math.abs(s),dy:ref.d*Math.abs(c)+ref.w*Math.abs(s)}
 }
 for(const a of [0,8,-12,14.9,78,90,-91,178,270]){
  const h=hit(a)
  assert.ok(validBox24(h,ref),String(a))
  assert.ok(agree24(h,hit(a+.05,.001),ref))
 }
 for(const h of [hit(15.1),hit(21),hit(45),hit(0,0,true),{...hit(0),score:NaN},{...hit(0),key:'杯'}])assert.equal(validBox24(h,ref),false)
 assert.equal(agree24(hit(0),hit(1.3),ref),false)
 assert.equal(agree24(hit(0),hit(0,.0035),ref),false)
 assert.equal(rectangle24(Array(150).fill([0,0])),null)
 assert.equal(data('camera').filter(r=>r[12]==='1').length,88)
 assert.equal(data('camera').filter(r=>r[12]==='0').length,32)
 assert.ok(data('grasp').length===108&&data('grasp').every(r=>r.at(-1)==='提起保持'))
})
test('D24 mesh screens and assembly pairing preserve negative controls',()=>{
 const c=data('tolerance')
 assert.ok(c.length===76&&c.every(r=>+r[12]===100000))
 assert.equal(c.filter(r=>r[3]==='散装'&&r[13]==='超界').length,36)
 assert.ok(c.filter(r=>r[3]==='选配').every(r=>+r[6]>=+r[4]-1e-7&&+r[7]<=+r[5]+1e-7&&+r[11]===0))
 const p=data('P05-FE'),t=data('T01-FE')
 assert.ok(p.length===40&&t.length===144)
 assert.ok(p.filter(r=>+r[5]===4).every(r=>+r[7]<.5))
 assert.ok(p.some(r=>+r[5]===3&&+r[7]>1.8))
 assert.equal(new Set(p.filter(r=>+r[5]===3).map(r=>r[12])).size,4)
 assert.ok(t.every(r=>Math.abs(+r[10])<1e-6&&Math.abs(+r[11])<1e-6))
 assert.ok(data('FE').every(r=>Math.abs(+r[4])<1e-5))
 assert.ok(data('head-load').some(r=>r[0]==='C版偏重'&&r.includes('4')))
 assert.equal(data('track').filter(r=>r[0]==='D24'&&r[3]==='0.88'&&['25','30'].includes(r[4])&&r[5]==='通过').length,12)
 assert.equal(data('track').filter(r=>r[0]==='D24直边'&&r[3]==='0.88'&&r[4]==='30'&&r[5]==='通过').length,0)
})
test('Regen, blocked ventilation and slow field decay are not cleared by nominal cases',()=>{
 assert.ok(+at('spice/test','normal')[7]<14.8)
 assert.ok(+at('spice/test','both')[7]>=14.8)
 assert.ok(+at('spice/test','isolated_drive')[10]>250)
 assert.ok(+at('spice/test','local_TVS')[10]>14.8)
 assert.ok(+at('E10/drop','peak')[9]<4)
 assert.ok(+at('E10/drop','both_short')[9]>10)
 assert.ok(+at('thermal24','堵风')[11]>0)
 assert.equal(at('thermal24','导风优化')[11],'')
 for(const k of ['control','dist','power']){
  const pins=data(k+'Pins')
  const holes=d[k].pads.filter(p=>/^H[1-4]$/.test(p.ref))
  assert.equal(holes.length,4)
  assert.ok(holes.every(p=>p.dia===p.hole&&p.net==='NC_'+p.ref+'_1'))
  assert.equal(pins.length+holes.length,d[k].pads.length)
  const nets=new Map(d[k].pads.filter(p=>!holes.includes(p)).map(p=>[p.ref+':'+p.pin,p.net]))
  assert.equal(nets.size,pins.length)
  for(const [ref,n,,net]of pins)assert.equal(nets.get(ref+':'+n),net)
 }
 assert.equal(data('pins24').length,44)
 assert.ok(data('native').length===64&&data('native').every(v=>v[1]===v[2]&&v[3]==='1'))
})
test('Procurement audit keeps domestic access, split prices and minimum order separate',()=>{
 const b=data('budget'),src=data('channels'),q=data('qualification')
 assert.equal(b.length,50)
 assert.ok(src.length>=108&&src.some(v=>v[2]==='进口品牌'))
 const ids=new Set(src.map(v=>v[0]))
 assert.equal(src.length,ids.size)
 assert.ok(q.length===50&&q.every(v=>v.at(-1)==='未下单'))
 for(const r of b){
  assert.ok(r[5].split(/\s+/).every(k=>ids.has(k)),r[0])
  assert.ok(+r[7]<=+r[8]&&+r[8]<=+r[9])
 }
 for(const [k,v]of [[7,5376.40],[8,8194.40],[9,16117]])near(sum(b,k),v)
 const cost=data('quote-split')
 near(sum(cost,4),2468.40);near(sum(cost,6),5726)
 near(sum(cost,7),sum(b,8));near(sum(cost,5),0)
 assert.equal(data('risks').length,24)
 for(const v of data('risks'))assert.ok(existsSync('docs/SIM24/'+v[5]+'.csv'),v[0])
 const one=data('cash')[0];near(+one[4],244.92);near(+one[6],8439.32)
 for(const r of data('cash').slice(0,-1))near(+r[6],+r[1]*sum(b,8)+Math.max(0,+r[3]-+r[2]),.005)
})
test('Only the four completed D24.10 missions enter the release statistics',()=>{
 const a=data('orders'),m=data('missions')
 assert.equal(m.length,4)
 assert.equal(a.length,sum(m,3))
 assert.ok(a.every(r=>+r[8]===0&&+r[10]>0&&r[9]!==''&&+r[9]<=20&&r[11].startsWith('配送完成')))
 assert.ok(data('history').some(r=>r[1]==='release48_2'&&+r[5]>0))
 assert.ok(data('history').some(r=>r[1]==='yawp211_2'&&+r[5]===1))
 if(!d.release){assert.equal(process.env.SIM24_PREVIEW,'1','release.py must be run after 96 orders');return}
 assert.equal(a.length,96)
 assert.equal(sum(m,4)+sum(m,5),96)
 for(const r of m){
  const rows=a.filter(x=>x[0]===r[0])
  assert.equal(rows.length,+r[2])
  assert.ok(rows.every((v,i)=>+v[1]===i+1))
  near(sum(rows,5),+r[7],.002)
 }
})
test('Recorded inspection sources match their compiled build metadata',()=>{
 for(const [p,n,,when,hash]of data('build24')){
  if(p.endsWith('.bin'))continue
  const buf=readFileSync('firmware/sim24/'+p)
  assert.equal(buf.length,+n,when)
  assert.equal(createHash('sha256').update(buf).digest('hex'),hash,p)
 }
})

test('Foreign-brand catalog entries carry an explicit mainland route and one price per model',()=>{
 const ref=new Map(data('domestic').map(r=>[r[0],r]))
 const ids=new Set()
 const list=data('imports')
 assert.equal(list.length,20)
 assert.equal(list.filter(r=>r[2]==='境内型号页').length,16)
 for(const row of list){
  const keys=[row[6],...row[7].split(' ').filter(Boolean)]
  for(const key of keys){
   assert.ok(!ids.has(key))
   ids.add(key)
   const raw=ref.get(key)
   assert.equal(row[0],raw[5])
   assert.equal(raw[2],'进口品牌')
   assert.notEqual(raw[4],'资料与规则')
   assert.ok(new URL(raw[8]).protocol==='https:')
  }
  assert.deepEqual(row.slice(11,14).filter(Boolean),keys.map(k=>ref.get(k)[8]))
  assert.deepEqual(row.slice(-2),['未核实','未下单'])
  if(row[8]){
   assert.equal(row[2],'境内型号页')
   assert.ok(keys.includes(row[8]))
   near(+row[9],+ref.get(row[8])[6])
  }
 }
 assert.deepEqual(ids,new Set(data('domestic').filter(r=>r[2]==='进口品牌'&&r[4]!=='资料与规则').map(r=>r[0])))
 const [dk,mo]=data('vendor-orders')
 near(+dk[6],244.92);near(+mo[2],157.32);near(+mo[6],0)
 near(+data('budget')[30][8],208.80);near(+data('quote-split')[30][4],47.80)
})

import {evaluateGauge} from '../web/metrology24.mjs'
test('Indication guard bands shrink rather than changing engineering limits',()=>{
 const rows=data('bands')
 for(const [mult,need] of [[0,0],[1,15],[2,20]]){
  const cases=rows.filter(r=>+r[3]===mult)
  assert.equal(cases.length,38)
  assert.equal(cases.filter(r=>r[13]==='收紧选配').length,need)
  for(const row of cases){
   const t=data('tolerance').find(r=>r[0]===row[0]&&r[3]==='选配')
   near(+row[7],+t[4]+(t[0]==='W7'?0:+row[4]));near(+row[8],+t[5]-row[4])
   near(Math.max(0,+row[7]-t[6]),+row[11]);near(Math.max(0,+t[7]-row[8]),+row[12])
   assert.ok(+row[8]>+row[7])
  }
 }
})
test('Live 8192-phase worksheet reproduces independent Python cases and forbids a worn guide',()=>{
 for(const r of data('W35-gauge')){
  const t=evaluateGauge(r.slice(1,9).map(Number),d.mass,+r[20])
  t.result.forEach((v,i)=>near(v,+r[i+9]))
  near(t.margin,+r[15]);assert.equal(t.misses,+r[16])
  assert.equal(t.rejected.join('、')||'无',r[18])
  assert.equal(t.ok,r[19]==='仅本组条件内')
  near(t.face,+r[21])
  if(r[22])near(t.boundary,+r[22])
  if(t.ok)near(t.fall,+r[17])
  else assert.equal(t.fall,null)
 }
 const init=data('W35-gauge')[0].slice(1,9).map(Number)
 for(const use of [null,[],[...init,0],init.map((v,i)=>i===2?NaN:v),init.map((v,i)=>i===0?-.1:v),init.map(()=>0)]){
  assert.throws(()=>evaluateGauge(use,d.mass),RangeError)
 }
 for(let j=0;j<=6;j++){
  const q=init.slice();q[6]=.001*j
  const r=evaluateGauge(q,d.mass)
  assert.equal(r.ok,j<4)
  if(j>=4)assert.ok(r.rejected.includes('总侧隙'))
 }
})

import {wearLimits24} from '../web/interlock24.mjs'
test('Service shutoffs include equality and reject incomplete, reversed and invalid readings',()=>{
 const align={T14:'trackWearMm',W11:'stripWearMm',C02:'faceWearMm',G11:'nutWearMm',S18:'ringWearMm',S06:'wormWearMm'}
 for(const [code,name]of Object.entries(align))near(wearLimits24[name],+at('wear',code)[10])
 const faults=[{pawlOffsetMm:.04},{pawlOffsetMm:-.04},{guideMaxMm:.024},{guideMinMm:.0159},{guideMinMm:.023},
               {guideMaxMm:NaN},{wearProof:false},{trackBonded:false},{cleanRings:false},{lashMm:.07},{lashMm:.014}]
 for(const [key,bound] of Object.entries(wearLimits24)){
  for(const v of [bound,-1e-8,undefined,NaN,Infinity,'0'])faults.push({[key]:v})
  const g=new Guard24();g.io[key]=bound-1e-6
  assert.equal(g.safe(),'')
 }
 for(const patch of faults){
  const g=new Guard24();const q=idle();q[0].target=2
  Object.assign(g.io,patch)
  assert.deepEqual(g.step(q,.02),[0,0]);assert.ok(g.fault);assert.equal(g.reset(),false)
  g.io={...healthy24};assert.deepEqual(g.step(idle(),.02),[0,0])
  assert.ok(g.fault);assert.ok(g.reset())
 }
})
test('Paired fits, linkage checks and preventive maintenance preserve their independent reject cases',()=>{
 const plan=data('fit-plan')
 assert.equal(plan.length,38)
 assert.equal(plan.filter(r=>r[13]==='拒绝').length,8)
 assert.equal(plan.filter(r=>r[14]==='量测收紧').length,15)
 for(const r of plan){
  near(+r[10],r[0]==='W7'?0:+r[5]-r[7]-r[8])
  near(+r[11],+r[6]+ +r[7]+ +r[9])
  assert.ok(+r[10]>=+r[3]-1e-8&&+r[11]<=+r[4]+1e-8)
 }
 const cases=data('fit-links')
 assert.equal(cases.length,7)
 assert.equal(sum(cases,2),172)
 assert.ok(cases.every(r=>+r[3]>=+r[5]&&+r[4]<=+r[6]))
 near(+cases[2][4],+at('W35-gauge','收紧后最差组')[10])
 const service=data('fit-service')
 assert.equal(service.length,6)
 for(const r of service){
  const base=data('maintenance').find(v=>r[0]===v[0]&&r[2]===v[2])
  assert.ok(+r[7]<+base[4]&&+r[8]<+base[5]&&+r[11]<+r[4]&&+r[12]===0)
 }
 const worse=at('W35-gauge','单面集中磨损')
 assert.equal(worse[18],'单面磨损')
 assert.equal(worse[16],'0')
 assert.equal(worse[17],'')
 const edge=at('W35-gauge','不计量测误差')
 assert.equal(edge[18],'尖端偏置')
 near(+edge[22],9.110722,1e-6)
})

import {resolve7,signature7} from '../web/trial24.mjs'

test('XR24 keeps the raw and expanded tolerance controls distinct',()=>{
 const group=k=>data(k+'/test')
 assert.deepEqual(['tune','switches','damping','stable'].map(k=>group(k).length),[91,86,185,310])
 const t=data('tune/design')
 assert.ok(+t[0][11]>14.8 && +t.at(-1)[7]>169 && +t.at(-1)[11]<14.8)
 assert.equal(t.filter(q=>+q[7]<0).length,3)
 const replay=group('stable').filter(q=>q[59]==='单故障')
 assert.equal(replay.length,64)
 assert.ok(replay.every(q=>q[64].includes('停用')&&+q[11]<14.8))
 assert.ok(group('stable').filter(q=>q[59]==='双故障'&&q[61]==='短路').every(q=>+q[11]>17))
})
test('Unobservable capacitor faults must not be promoted to healthy states',()=>{
 const list=data('observer/frames')
 assert.equal(list.length,2304)
 for(const r of list)assert.equal(r[4]===r[5],r[6]==='1')
 const scan=data('observer/summary').filter(r=>r[0]==='单故障'&&r[1]==='1.25')
 assert.deepEqual(scan.map(r=>+r[6]),[568,149,1,0])
 assert.equal(+scan[0][7],14)
 assert.equal(+scan[3][9],320)
 assert.equal(data('observer/compare').length,864)
 assert.ok(data('observer/compare').every(q=>+q[9]+ +q[10]<=16&&q[15].includes('停用')))
})
test('T7 maps 2,592 distinct fault combinations to 56 modeled electrical classes',()=>{
 const masks=new Map(),arr=[]
 for(let j=9;j<=44;j++)for(const x of ['O','S']){
  const single=['C'+j,x]
  arr.push([single])
  for(let k=j+1;k<=44;k++)for(const y of ['O','S'])arr.push([single,['C'+k,y]])
 }
 for(const faults of arr){
  const sig=signature7(faults)
  assert.equal(sig,signature7([...faults].reverse()))
  masks.set(sig,1+(masks.get(sig)||0))
 }
 assert.equal(arr.length,2592);assert.equal(masks.size,56)
 const t=data('triple/test')
 assert.equal(t.length,380)
 for(const f of arr)for(const load of [0,1,2]){
  const r=resolve7(t,f,load)
  assert.equal(+r[63],masks.get(signature7(f)))
  assert.equal(+r[1],load===1?4:11)
  assert.equal(+r[5],load===2?9.6:12.6)
  assert.equal(r[64],'发现故障须停用')
 }
 for(const bad of [[],[['C9','x']],[['C45','O']],[['C9','O'],['C9','S']]])assert.throws(()=>signature7(bad),RangeError)
 assert.throws(()=>resolve7(t,[['C9','S']],8),RangeError)
 const pairs=data('triple/pairs')
 assert.equal(pairs.length,8)
 assert.equal(pairs.filter(r=>+r[4]>17&&+r[5]<14.8).length,4)
 assert.equal(t.filter(r=>r[59]==='三级失效反例'&&+r[11]>17).length,4)
})
test('Domestic links, changed parts and trial prices remain separate from the main BOM',()=>{
 for(const [key,n]of [['stable',26],['triple',46]]){
  const q=data(key+'/parts')
  assert.equal(q.length,12);assert.equal(sum(q,2),n)
  assert.equal(new Set(q.flatMap(r=>r[1].split(' '))).size,n)
  assert.ok(q.every(r=>r[9].startsWith('https://item.szlcsc.com/')&&r[11]==='未核实'&&r[12]==='未下单'))
 }
 const m=data('targets')
 assert.equal(m.length,36)
 for(const r of m){
  near(+r[5]- +r[3],244.92)
  near(+r[7],+r[1]+ +r[2]-549);near(+r[8],+r[7]+244.92)
  assert.ok(+r[5]>=+r[3]&&+r[4]>=+r[3]);near(+r[10],+r[9]+244.92)
 }
 near(+m.at(-2)[3],4997.72)
})


test('L20 uses real fixed diameters, preserves two brake routes and rejects the original R8 bend',()=>{
 const pass=data('loom/L20-pass'),seg=data('loom/L20-segments'),cut=data('loom/L20-cut')
 assert.equal(pass.length,20);assert.equal(seg.length,108);assert.equal(new Set(cut.map(r=>r[0])).size,20)
 const changes=data('loom/compare')
 assert.equal(changes.filter(r=>r[0]==='原线' && +r[15]<0).length,4)
 assert.equal(changes.filter(r=>r[0]==='改线' && +r[14]>=1.95 && +r[15]>=1.35).length,4)
 for(const [i,r]of pass.entries()){
  assert.equal(r[0],cut[i][0])
  near(+r[9],Math.min(r[5]-1.6,r[7]-2.2),1.1e-6)
  assert.ok(+r[9]>=1&&+r[4]===437)
  const mm=sum(seg.filter(z=>z[0]===r[0]),2)
  near(mm,+cut[i][8],5e-6);assert.equal(Math.ceil(mm*1.15+30),+cut[i][9])
 }
 near(Math.min(...pass.map(r=>+r[9])),1.10)
})
test('Domestic channels include imports with an open quote or identified source, no free unknowns',()=>{
 const market=data('loom/market'),kits=data('loom/baskets')
 assert.equal(market.length,35);assert.equal(market.filter(r=>r[2]==='进口可选').length,8)
 assert.ok(market.every(z=>new URL(z[7]).protocol==='https:'&&z[6].length>0))
 assert.equal(kits.length,4)
 for(const r of kits){
  const q=data('loom/replace').filter(x=>x[0]===r[0])
  near(sum(q,5),+r[3],2e-6);assert.equal(q.length,20)
  assert.ok(q.every(x=>+x[3]<=+x[4]));near(+r[3]+ +r[5],135)
  if(!r[7])assert.equal(r[8],'待询')
  else near(+r[7]+ +r[8],167)
 }
 assert.equal(+kits[0][7],198);assert.ok(+kits.at(-1)[6]<135)
 const alt=data('loom/bearing')
 near(+alt[1][5],8421.48);near(sum(data('budget'),8),8194.40)
})
test('Incoming spring, coil and lidar limits retain rejection examples',()=>{
 const springs=data('loom/spring'),F=data('loom/force'),c=data('loom/winding')
 assert.deepEqual([springs.length,sum(springs,14),sum(springs,15),springs.filter(r=>+r[15]&&+r[16]).length],[243,72,27,9])
 assert.ok(springs.every(r=>!+r[15]||+r[14]));assert.equal(F.filter(r=>r[11]==='拒绝').length,6)
 assert.equal(c.length,336);assert.ok(c.some(r=>+r[6]<0))
 near(+c.find(r=>+r[0]===85&&+r[1]===13.72&&+r[2]===.2&&+r[3]===.226)[5],9.94405,1e-5)
 const z=data('loom/laser').filter(r=>r[1]==='启动典型'&&+r[2]===70&&+r[3]===.1&&+r[4]===4.75)
 assert.equal(z.length,2);assert.ok(+z[0][7]>4.5&&+z[1][7]<4.5)
})
test('T7 plus harness interactions keep the independent and shared paths distinct',()=>{
 const x=data('loom/pulses/test'),a=x.filter(r=>r[61]==='独立对照')
 assert.equal(x.length,169);assert.equal(x.filter(z=>+z[11]>=14.8).length,34)
 assert.equal(a.length,65);near(Math.max(...a.map(r=>+r[11])),14.630498)
 for(const r of data('loom/pulses/summary')){
  const run=x.filter(z=>z[59]===r[0])
  assert.equal(run.length,13)
  near(+r[6],Math.max(...run.map(t=>+t[11])))
 }
})
test('Power-good stays high in 80 fault cases. Neither signal nor offline screen enables motion',()=>{
 const r=data('loom/return/test'),s=data('loom/return/screen')
 assert.equal(r.length,144);assert.equal(sum(r,26),80)
 assert.equal(r.filter(z=>+z[6]>=14.8).length,32)
 for(const [i,t]of r.entries()){
  assert.equal(t[0],s[i][0]);assert.equal(s[i][12],'无')
  if(t[2]!=='完整'){
   assert.ok(!+s[i][8]&&!+s[i][9])
   if(t[1]==='分侧隔离')assert.equal(!!+t[26],t[2].endsWith('增阻'))
   if(t[1]==='双端并地')assert.equal(t[26],'1')
  }
 }
 assert.equal(s.filter(z=>z[2]==='完整'&&!+z[8]).length,6)
 assert.ok(data('loom/return/variation').every(z=>z[10]===z[11]&&Math.abs(+z[6])<2.47))
})


import {GuardD24,nominalD24,profileD24} from '../web/profileD24.mjs'
import cadD from '../web/sim24/cadD.mjs'
import balanceD from '../web/sim24/balanceD.mjs'
import ribD from '../web/sim24/hl3.mjs'
const dRows=k=>data('BR/damper/'+k)
test('24D is a separate 650 mm assembly with updated installed parts, seven weigh groups and a separate rib kit',()=>{
 const ids=cadD.instances.map(e=>e.tag),parts=cadD.instances.map(e=>e.id)
 assert.equal(ids.length,500);assert.equal(new Set(ids).size,ids.length)
 for(const name of ['D01','D02','D03','D04','RS1','RS2','S04','HL1'])assert.equal(parts.filter(n=>n===name).length,2,name)
 for(const name of ['HL3','S12'])assert.ok(!parts.includes(name))
 for(const p of cadD.instances)assert.ok(cadD.parts[p.geo||p.id]||cad.parts[p.geo||p.id],p.tag)
 assert.equal(ribD.xs.length,8)
 assert.equal(dRows('diaphragms').length,8)
 assert.equal(dRows('ribs').length,420)
 assert.equal(dRows('inventory').length,530)
 assert.equal(dRows('weigh').length,7)
 near(profileD24.mass,12.292700293);near(balanceD.fixed[0]+2*balanceD.arm[0],profileD24.mass)
 near(sum(dRows('inventory'),2),1000*profileD24.mass,.0001)
 near(sum(dRows('weigh'),1),1000*profileD24.mass,.0001)
 near(sum(dRows('weigh'),2)+150,12495)
 assert.ok(+dRows('mass')[0][7]>12.5)
 assert.ok(profileD24.mass+.15<12.5)
 assert.equal(profileD24.guard,GuardD24)
 assert.equal(profileD24.shoulderRate,.35)
 assert.ok(Number.isFinite(profileD24.torque(0,.218,.15)))
 assert.equal(dRows('contact').length,437);assert.equal(sum(dRows('contact'),7),0)
 assert.equal(sum(dRows('contact'),6),3666)
 assert.ok(dRows('counter').some(q=>q[0]==='原孔'&&+q[3]>10))
 assert.ok(dRows('counter').filter(q=>q[0]==='移孔').every(q=>+q[3]===0&&+q[4]>=1.39))
 assert.equal(dRows('routes').length,20)
})
test('24D latch, direction, dynamic proof and seated mode checks reject corrupted sensor inputs',()=>{
 const g=new GuardD24()
 assert.equal(g.safe(),'')
 for(const [k,v]of Object.entries(nominalD24)){
   for(const bad of typeof v==='boolean'?[false,1,'yes',undefined]:[null,'0',undefined,NaN,Infinity,-Infinity]){
    const u=new GuardD24();u.io[k]=bad
    assert.notEqual(u.safe(),'',k+':'+bad)
    assert.deepEqual(u.step(idle(),.02),[0,0])
    assert.ok(u.fault,k);assert.equal(u.reset(),false)
    u.io[k]=v
    assert.ok(u.fault);assert.equal(u.reset(),true)
   }
 }
 for(const [k,v] of Object.entries({lashMm:.06901,speed:.3501,latchMs:9.701,pawlG:1.7801,noseMm:.4661,
  pawlOffsetMm:-.0382,guideMaxMm:.0221,returnN:2.349,seatMm:.061,seatStiff:2449,seatContact:52.99,
  seatForce:70.01,torsion:.699,turnFlex:.043,restFlex:.0801,slack:.221,releasedNm:-.501,payout:74.999,
  forceCap:7.401,edgeSpeed:201,edgeTravel:.751,stopNm:3.501,forceGrip:5.001,servoResidual:1.01,
  drumCycles:30000,restCycles:-1,ratedGrams:151})){
    const u=new GuardD24();u.io[k]=v;assert.ok(u.safe(),k)
 }
 for(const init of [
  (a,g)=>{a[0].extension=.012;g.io.seatForce=0},
  a=>{a[0].slide=.012;a[1].angle=a[1].target=.2},
  a=>{a[0].target=1;a[1].target=1},
  a=>{a[0].extension=a[1].extension=.01},
  a=>{a[0].slide=NaN}
 ]){
  const a=idle(),u=new GuardD24();init(a,u)
  assert.deepEqual(u.step(a,.02),[0,0]);assert.ok(u.fault)
 }
 g.step(idle(),.02)
 const a=idle();a[0].angle=.00701
 g.step(a,.02);assert.match(g.fault,/转肩速度越界/)
 const q=new GuardD24(),b=idle();b[1].extension=.02
 const hist=Array.from({length:24},()=>q.step(b,.02))
 assert.ok(hist.some(row=>row[1]===2));assert.equal(q.fault,'')
 q.io.forceCurve=false;assert.deepEqual(q.step(b,.02),[0,0]);assert.ok(q.fault)
})
test('24D keeps the rejected assembly counterexamples and slip/capture cases',()=>{
 const gates=dRows('cases')
 assert.deepEqual(gates.filter(r=>r[12]==='条件内').map(r=>r[0]),['零位托座','收腕转肩','静重力'])
 near(+gates[0][1],9.886953232)
 near(+gates[1][1],8.536999798)
 assert.ok(+gates[3][1]>21)
 assert.ok(gates.some(v=>v[0].includes('断裂')&&v[1]===''))
 const gear=data('BR/gear').filter(t=>t.at(-1)==='试配窗')
 assert.equal(gear.length,3)
 for(const t of gear)assert.ok(+t[2]>.04&&+t[2]<.12&&+t[3]>1.2&&+t[6]===241&&+t[7]===0)
 assert.ok(+data('BR/gear')[0][7]>0)
 const f=data('BR/fit')
 assert.equal(sum(f,5),1056)
 assert.equal(sum(f,12),3600000)
 assert.equal(f.filter(r=>r[2]==='选配'&&r[13]==='条件内').length,18)
 assert.equal(f.filter(r=>r[2]==='散装'&&r[13]==='超界').length,18)
 const [bare,...grid]=dRows('dynamic-summary')
 assert.equal(+bare[2],767);assert.ok(+bare[9]>5)
 assert.equal(sum(grid,1),11520)
 assert.equal(sum(grid,2),0)
 assert.ok(grid.every(t=>+t[3]<.75&&+t[4]<=200&&+t[5]>0&&+t[9]<=5&&+t[18]<=13.4))
 assert.ok(dRows('shaft').some(r=>r.at(-1)==='径向拒绝'))
 assert.ok(dRows('life').every(r=>+r[7]<+r[8]&&+r[8]<+r[6]))
})
test('24D charges Chinese-channel bearings only once, separates imported alternatives, quotations and whole-pack cash',()=>{
 const x=dRows('market'),b=dRows('budget'),c=dRows('cost')
 assert.equal(x.length,29);assert.equal(b.length,61)
 assert.equal(new Set(x.map(t=>t[0])).size,x.length)
 for(const r of x){
   assert.ok(r[11].startsWith('https://')&&r[12])
   if(!r[7]){assert.equal(r[9]+r[10],'');continue}
   near(+r[9],Math.round(+r[3]*r[7]/r[8]*100)/100)
   near(+r[10],Math.ceil(+r[3]/r[8])*r[7])
 }
 for(const k of [5,6,7])near(sum(b,k),+c[0][k-4])
 assert.match(b[24][3],/HRB 61901/);assert.match(x[1][2],/NTN 6901LLU/)
 assert.match(x[14][2],/TD62/);assert.equal(x[14][6],'询价');assert.ok(!x[14][7])
 near(+c[1][2]-c[0][2],37.92)
 near(+c[0][2],8826.24);near(+c[2][2],9111);near(+c[3][2],9355.92)
 near(+c[3][2]-c[2][2],244.92);near(sum(dRows('extras'),4),682)
 assert.ok(c.every(r=>+r[1]>0&&+r[2]>=+r[1]&&+r[3]>=+r[2]))
})
test('24D independent mission rollup preserves out-of-angle refusal and zero contacts',()=>{
 if(!d.release){assert.equal(process.env.SIM24_PREVIEW,'1');return}
 const all=dRows('nav'),yaw=dRows('yaw')
 assert.equal(all.length,96);assert.equal(yaw.length,3)
 assert.equal(sum(all,7),0);assert.equal(all.filter(r=>r[2].includes('盒')).length,60)
 assert.ok(all.every(t=>+t[8]<20&&+t[9]>0))
 assert.equal(yaw.filter(r=>r[2].startsWith('配送完成')).length,2)
 assert.match(yaw.find(r=>r[1]==='21')[2],/停止/)
})


import {FixtureD,inputsD} from '../web/proofD24.mjs'
test('Offline pole measurements do not replace live continuity or independent ground paths',()=>{
 const ref=new FixtureD()
 assert.equal(ref.safe(),'')
 for(const [k,n]of Object.entries(inputsD)){
  for(const x of typeof n==='boolean'?[false,0,'yes',NaN]:[null,Infinity,NaN,undefined,-1,1000]){
   const g=new FixtureD()
   g.io[k]=x
   assert.deepEqual(g.step(idle(),.02),[0,0])
   assert.ok(g.fault,k)
   assert.equal(g.reset(),false)
   g.io[k]=n
   assert.ok(g.fault)
   assert.equal(g.reset(),true)
  }
 }
 Object.assign(ref.io,{aPlus:12.064,aMinus:12.064,bPlus:12.421,bMinus:12.421,permanentUm:7.999})
 assert.equal(ref.safe(),'')
 ref.io.bMinus+=.001
 assert.match(ref.safe(),/线阻/)
 const host=dRows('native')
 assert.equal(host.length,76);assert.ok(host.every(r=>r[1]===r[2]&&r[3]==='1'))
 assert.equal(sum(dRows('bias'),3),4992);assert.equal(sum(dRows('bias'),4),0)
 assert.ok(dRows('bias-grid').every(r=>r[3]==='瞬态条件内'))
})

import {profileR6,GuardR6,R6Clock,configureR6,referenceR6} from '../web/safer24.mjs'
import cadMatched from '../web/assemblyR6.mjs'
test('R6 transition permits only measured return time, resets on a new authorisation and stops stalls',()=>{
 const task={timeoutStart:0,arm:0,step:'lift',paused:false},r={time:249,arms:idle()}
 const c=new R6Clock()
 r.arms[0].slide=.218
 assert.equal(c.tick(task,r,.02),'')
 for(let i=1;i<=600;i++){
   r.time+=.02;r.arms[0].slide-=.00012
   assert.equal(c.tick(task,r,.02),'')
 }
 near(c.credit,.072*(1/.006-1/profileR6.wristSpeed))
 const saved=c.credit
 for(let i=0;i<49;i++){r.time+=.02;assert.equal(c.tick(task,r,.02),'')}
 near(c.credit,saved)
 r.time+=.02;assert.match(c.tick(task,r,.02),/停滞/)
 task.timeoutStart=r.time
 assert.equal(c.tick(task,r,.02),'');assert.equal(c.credit,0)
 task.step='park';r.time+=260.001
 assert.match(c.tick(task,r,.02),/超时/)
 task.timeoutStart=r.time;task.step='raise';r.arms[0].slide=.1
 assert.equal(c.tick(task,r,.02),'');r.time+=.02;r.arms[0].slide-=.00013
 assert.match(c.tick(task,r,.02),/增量/)
 for(const t of [0,-.025,.06,Infinity,NaN,undefined])assert.match(c.tick(task,r,t),/计时/)
 const r0={arms:[{slide:.1,extension:0}],chassis:profileR6,control(){return this.chassis.wristSpeed}}
 configureR6(r0)
 assert.equal(r0.control(.02),.006)
 r0.arms[0].extension=.218;assert.equal(r0.control(.02),profileR6.wristSpeed)
 assert.notEqual(profileR6.wristSpeed,.006)
})
test('R6 additional corruption checks reject lost proof, excessive play, early and late return, reversed interval and excessive wrist velocity',()=>{
 const g=new GuardR6()
 assert.equal(g.safe(),'')
 for(const [field,v]of Object.entries(referenceR6)){
   const bad=typeof v==='boolean'?[false,1,'true']:['',undefined,null,NaN,Infinity,-1,50000]
   for(const x of bad){
    const a=new GuardR6();a.io[field]=x
    assert.deepEqual(a.step(idle(),.02),[0,0])
    assert.ok(a.fault,field+' '+String(x))
    a.io[field]=v;assert.ok(a.fault);assert.equal(a.reset(),true)
   }
 }
 for(const values of [{wristMmSec:-6.0001},{slack:.140001},{entryEarliestMs:.5499},{entryLatestMs:10.614},
   {entryEarliestMs:10,entryLatestMs:9},{absorberK:6999},{absorberK:9001},{absorberD:24.1},{absorberD:11.9},{gearSlackMm:.06001},{gearSlackMm:.02499}]){
   const a=new GuardR6();Object.assign(a.io,values);assert.ok(a.safe())
 }
 Object.assign(g.io,{wristMmSec:-6,slack:.14,entryEarliestMs:.55,entryLatestMs:10.613,absorberK:9000,absorberD:12,gearSlackMm:.025})
 assert.equal(g.safe(),'')
 const actual=idle();actual[0].slide=.1;actual[0].extension=.1
 g.step(actual,.02);actual[0].slide-=.00013;g.step(actual,.02)
 assert.match(g.fault,/超速/)
 const tests=dRows('native6');assert.equal(tests.length,38)
 assert.ok(tests.every(x=>x[1]===x[2]&&x[3]==='1'))
})
test('R6 counterexamples survive the repair, independent combinations and adaptive search are counted separately',()=>{
 assert.equal(sum(dRows('r6'),3),2**20)
 assert.equal(sum(dRows('hunt-r6-trials'),2),61824)
 assert.equal(sum(dRows('hunt-r6-trials'),3),0)
 assert.equal(dRows('hunt-revised-fail').length,5)
 const summary=dRows('fix135')
 assert.deepEqual(summary.slice(0,2).map(q=>q[3]),['135','4'])
 assert.ok(+summary[0][9]>5&&+summary[3][9]<5)
 assert.ok(dRows('r6').every(r=>r[2]==='瞬态条件内'&&+r[9]<=5&&+r[6]<10&&+r[5]<=200))
 assert.ok(dRows('r6-grid').every(r=>r[4]==='瞬态条件内'))
 assert.equal(dRows('r6-grid').length,414)
 const invalid=dRows('clamp').filter(q=>q.at(-1)==='交集为空')
 assert.equal(invalid.length,3)
 assert.ok(invalid.every(q=>q[0]==='阻尼轴'&&+q[7]>+q[8]))
 assert.equal(dRows('clamp-pair').filter(r=>r.at(-1)!=='拒绝').length,68)
 const old=dRows('fixed260')
 near(+old[2][3],260.02);assert.match(old[2][10],/已暂停/)
})
test('R6 dimensional overlay, mass rollup and hot loss controls',()=>{
 const head=dRows('r6-envelope')[0]
 assert.deepEqual(head.slice(1,3),['544','26']);near(+head[12],650)
 near(sum(dRows('r6-inventory'),2),+head[3],1e-5)
 assert.equal(dRows('r6-inventory').length,530)
 assert.equal(cadMatched.instances.length,500)
 assert.equal(cadMatched.instances.filter(r=>r.centre===14.148).length,2)
 for(const e of cadMatched.instances)if(e.geo)assert.ok(cadMatched.parts[e.geo]&&cadMatched.parts[e.geo].color,e.tag)
 assert.equal(sum(dRows('r6-weigh'),2),12344)
 assert.equal(sum(dRows('r6-contact'),6),2214)
 assert.equal(sum(dRows('r6-contact'),7),0)
 assert.ok(dRows('r6-wire').every(r=>+r[4]>=1.1))
 assert.equal(dRows('r6-home').length,16)
 const all=dRows('r6-chain')
 assert.equal(all.length,256);assert.ok(all.slice(0,128).every(r=>r.at(-1)==='拒绝'))
 assert.ok(all.slice(128).every(r=>r.at(-1)==='条件内'&&+r[13]<.14))
 assert.ok(dRows('r6-heat').some(r=>r.at(-1)==='齿隙待复核'))
 assert.ok(dRows('r6-slot').some(r=>r.at(-1)==='卡滞风险'))
 assert.ok(+dRows('r6-lost')[3][14]>.002)
})
test('China warehouse, evidence of origin and change to the machine price remain separate',()=>{
 const r=dRows('landed')
 assert.equal(r.length,15)
 assert.equal(r.filter(x=>x[5]!=='该页未列').length,8)
 for(const x of r){
   assert.ok(+x[6]>=+x[7]);near(+x[7]*+x[8],+x[9])
   near(8826.24+Number(x[10]),+x[11])
   assert.match(x[13],/^https:\/\/www\.caloc\.cn\//)
 }
 assert.ok(r.some(x=>x[5]==='泰国'&&x[4]==='华东'))
 assert.ok(r.some(x=>x[5]==='日本'&&x[4]==='华北'))
})
test('R6 telemetry is bound to fresh, identical routes and corner refusal case',()=>{
 if(!d.release){assert.equal(process.env.SIM24_PREVIEW,'1');return}
 const jobs=dRows('r6-orders'),safe=dRows('r6-path')
 assert.equal(jobs.length,96);assert.equal(safe.length,96)
 for(const [i,r]of jobs.entries()){
  const b=safe[i];assert.equal(r[2],dRows('nav')[i][2]);assert.equal(r[2],b[2])
  assert.equal(+r[12],6);assert.ok(+r[13]<16.756)
  assert.equal(+r[14],4);assert.ok(+r[15]<40)
  assert.ok(+r[4]<=260+Number(r[20])+.02&&+r[4]<307)
  assert.ok(+b[15]>0&&+b[13]>0&&+r[8]===0&&+r[9]<=20)
  near(+b[3]*.02,+r[4],1e-4)
 }
 assert.ok(+jobs[2][4]>260&&jobs[2][11].startsWith('配送完成'))
 assert.equal(dRows('r6-yaw').filter(x=>x[12].startsWith('配送完成')).length,2)
 assert.ok(dRows('r6-files').every(r=>r[3]==='逐字节相同'))
 assert.equal(dRows('r6-files').length,21)
 assert.equal(dRows('r6-coil').length,240)
 assert.equal(dRows('r6-range').length,27)
 assert.equal(dRows('r6-energy').length,15)
 assert.equal(dRows('r6-usage').at(-1)[0],'200000')
})

import {JawWatch,profileP3,watchJaw} from '../web/pickupP3.mjs'
test('P3.1 uses selected friction and accounts for 31 mm actual travel only',()=>{
 assert.equal(profileP3.padMu,.5)
 for(const s of ['close','open']){
  const w=new JawWatch()
  for(let i=0;i<=775;i++){
   const t=i/775
   assert.equal(w.tick(s,s==='close'?1-t:t,s==='close'?0:1,.02,1),'')
  }
  near(w.offset,3.875)
  w.tick('lift',NaN,NaN,.02,1)
  assert.equal(w.offset,0)
 }
})
test('P3.1 refuses missing feedback, jam, reversal, jump and slow creep',()=>{
 const make=()=>{const w=new JawWatch();w.tick('close',1,0,.02,1);return w}
 for(const x of [NaN,Infinity,-.5,1.2])assert.match(make().tick('close',x,0,.02,1),/无效/)
 assert.match(make().tick('close',.9,0,.02,1),/异常/)
 assert.match(make().tick('close',1,.1,.02,1),/目标跳变/)
 const go=make()
 go.tick('close',.999,0,.02,1)
 assert.match(go.tick('close',1,0,.02,1),/反向/)
 const hold=make()
 for(let i=1;i<15;i++)assert.equal(hold.tick('close',1,0,.02,1),'')
 assert.match(hold.tick('close',1,0,.02,1),/停滞/)
 const slow=make();let reason=''
 for(let i=1;i<=800&&!reason;i++)reason=slow.tick('close',1-.0002*i,0,.02,1)
 assert.match(reason,/计时/)
})
test('P3.1 timer leaves absolute deadline unchanged and clears on step transition',()=>{
 const j={step:'close',arm:0,elapsed:0,timeoutStart:5,grip:0,update(r,dt){
  this.elapsed+=dt
  assert.ok(this.elapsed<15)
  if(r.arms[0].gap===0){this.step='lift';this.elapsed=0}
 }}
 watchJaw(j)
 for(let n=0;n<=775;n++)j.update({arms:[{gap:1-n/775}]},.02)
 assert.equal(j.elapsed,0);assert.equal(j.step,'lift');assert.equal(j.timeoutStart,5)
})
test('P3.0 archives, selected tolerances, failed relaxed stroke and actual P3.1 records',()=>{
 assert.equal(dRows('p30-proof').filter(r=>r[0].startsWith('beam')&&r[3]==='两次相同').length,12)
 assert.deepEqual(dRows('p30-cases').slice(0,2).map(r=>r[2]),['8','12'])
 assert.deepEqual(dRows('tube-pad-max').map(r=>+r[3]),[423,0,475,5])
 assert.deepEqual(dRows('tube-block-max').map(r=>+r[2]),[372,96,0,16,160])
 const jobs=dRows('p31-snapshot').filter(r=>r[0].startsWith('beam'))
 assert.ok(jobs.length>0)
 if(d.release)assert.equal(jobs.filter(r=>r[10]==='通过').length,96)
 assert.ok(jobs.filter(r=>r[10]==='通过').every(r=>r[8]!==''&&+r[8]<=20&&+r[9]>0&&+r[7]===0))
})
test('T8 separates detection, peak voltage and blind secondary channels',()=>{
 const a=d['loom/t8/test'].slice(1)
 if(!a.length){assert.equal(process.env.SIM24_PREVIEW,'1');return}
 assert.equal(a.length,262)
 assert.ok(a.some(r=>r[3]==='双断'&&+r[10]>18))
 assert.equal(a.filter(r=>r[1]!=='P'&&+r[8]===1&&+r[10]>=14.8&&(!r[15]||+r[15]>=+r[11])).length,2)
 const b=d['loom/t8/gain'].slice(1)
 assert.equal(b.filter(r=>['A诊断地短接','B诊断地短接','A远端钳地','A主正增阻'].includes(r[0])&&+r[4]===6).length,4)
 assert.ok(d['loom/t8/blind'].some(r=>r[5]==='0'))
})
test('Independent dissipative branch retains all three electrical counterexamples',()=>{
 const r=d['loom/t9/results'].slice(1)
 assert.equal(r.length,16)
 assert.deepEqual(r.filter(x=>+x[10]>=14.8).map(x=>x[2]),['L','O','W'])
 assert.ok(r.every(x=>+x[20]<.001))
 assert.equal(r.filter(x=>x[2]==='H').length,11)
})
test('44-order slice uses matched P3 trajectories and keeps maintenance and heat failures',()=>{
 const jobs=dRows('probe-orders')
 assert.equal(jobs.length,44);assert.equal(dRows('probe-files').length,28)
 assert.equal(dRows('probe-thermal24').filter(t=>t.at(-1)==='需锁停').length,6)
 assert.equal(dRows('probe-maint')[1][4],'51')
 near(+jobs[7][7],2.2346211)
 near(+jobs[19][7],3.5304916)
 near(+dRows('p30-drop').at(-1)[23],20.6737924)
 assert.ok(jobs.every(r=>+r[6]===0&&+r[7]<=20&&+r[8]>0))
})
test('CLI circular log retains legacy values when the oldest maximum leaves',async()=>{
 const {Motion}=await import('../web/motion12.mjs')
 const orig=Motion.prototype.logRoom
 const {historyOf}=await import('../tools/sim24/window31.mjs')
 try{
  const a=new Motion({}),b=new Motion({})
  for(let i=0;i<30020;++i){
   const r={p:{x:i<10?10:i%8/9,y:0,a:0},truth:{x:0,y:0,a:0},time:i*.02,goal:{x:0,y:1},physics:{collisions:0}}
   orig.call(a,r);b.logRoom(r)
   assert.equal(a.peak,b.peak);assert.equal(a.sum,b.sum)
  }
  assert.deepEqual(a.rows,historyOf(b))
 }finally{Motion.prototype.logRoom=orig}
})