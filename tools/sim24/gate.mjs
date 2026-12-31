import { Guard24 } from "../../web/interlock24.mjs";
import { Robot } from "../../web/sim.mjs";
import { profile24 } from "../../web/profile24.mjs";
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const csv=(file,a)=>writeFileSync('docs/SIM24/'+file+'.csv','\ufeff'+a.map(r=>r.join(',')).join('\n')+'\n');
const results=[['注入项','联锁原因','两轴无许可','故障中复位','消除后复位','自动重启']];
const trace=[['秒','左状态','右状态','左许可','右许可','左角度','右角度']];
const rest=()=>({angle:0,target:0,slide:0,extension:0});
const idle=()=>[rest(),rest()];
const cases=[
 ['回差到限',{lashMm:.070}],['回差低于选配下限',{lashMm:.014}],
 ['导套过紧',{guideMinMm:.015}],['导套侧隙到限',{guideMaxMm:.024}],['侧隙区间倒置',{guideMinMm:.023}],
 ['铜套单面到限',{faceWearMm:.002}],['铜套记录非法',{faceWearMm:-.000001}],
 ['正偏置到限',{pawlOffsetMm:.040}],['负偏置到限',{pawlOffsetMm:-.040}],['缺少维护复核',{wearProof:false}],
 ['两侧履带磨深',{trackWearMm:.90}],['腕带磨深',{stripWearMm:.018}],['腕带侧隙',{stripGapMm:.076}],
 ['丝母磨深',{nutWearMm:.150}],['摩擦环磨深',{ringWearMm:.024}],['蜗杆副磨深',{wormWearMm:.010}],
 ['覆层脱胶',{trackBonded:false}],['摩擦环污染',{cleanRings:false}],
 ['堵风',{airOK:false}],['退爪器过热',{coilC:70}],['舱内超温',{insideC:55}],['温度失联',{insideC:NaN}],
 ['电压余量不足',{bus:10.19}],['硬线许可丢失',{permitsHealthy:false}],['绳松弛',{lineTaut:false}],
 ['退爪超时',{retractProof:false},{extension:.10}],
 ['失电',{power:false}],['欠压',{bus:9.59}],['过压',{bus:14.8}],['母线泄放故障',{shuntReady:false}],
 ['传感器故障',{feedback:false}],['速度无效',{speed:NaN}],['肩部超速',{speed:-1.01}],['超载',{ratedGrams:151}],
 ['腕部超速',{wristMmSec:-16.8}],['腕部未防坠',{catchLatched:false}],['托载失败',{preloadVerified:false}],
 ['抱闸回读失效',{holdVerified:false}],['热断开',{thermalCut:true}],['泄放温升',{regenTemp:70}],
 ['泄放管击穿',{fetStuck:true}],['配电熔断隔离',{isolateTrip:true}],
 ['地面净高不足',{floorGapMm:11.4}],['使用末期回差',{lashMm:.071}],
 ['假松闸',{unexpectedRelease:true}],['消隙超界',{lashMm:.081}],['摩擦片不足',{dragNm:.11}],
 ['混装旧舌',{matchedCartridge:false}],['鼻宽超差',{noseMm:.48}],['磨损偏置',{pawlOffsetMm:.06}],
 ['回位力低',{returnN:2.29}],['动件超重',{pawlG:1.81}],['退磁异常',{demagOk:false}],
 ['峰值超时',{peakOverrun:true}],['电流越界',{currentProof:false}],['缺联锁回读',{feedback:'1'}],
 ['校准无效',{pawlG:NaN}],['夹爪反馈无效',{}, {open:NaN,gap:1}],['响应边界',{latchMs:10.01}],
 ['棘爪卡慢',{latchMs:13}],['松闸失败',{stuckBrake:true}],
 ['同时请求',{}, {target:20,extension:.12}],['未收腕',{}, {slide:.10,target:1,extension:.10}],
 ['超行程',{}, {extension:.22}],['位置无效',{}, {angle:NaN}],['非原点升降',{}, {target:10,angle:10,extension:.02}],
];
for(const [name,patch,pose]of cases){
 const a=idle(),c=new Guard24();
 Object.assign(c.io,patch);Object.assign(a[0],pose||{target:5})
 let mask;
 for(let i=0;i<30&&!c.fault;i++)mask=c.step(a,.02);
 assert.ok(c.fault,name);const problem=c.fault;
 assert.deepEqual(mask,[0,0]);
 const reset=pose?null:c.reset();assert.ok(!reset)
 c.io={...new Guard24().io};
 assert.deepEqual(c.step(idle(),.02),[0,0]);assert.ok(c.fault)
 assert.ok(c.reset());assert.deepEqual(c.step(idle(),.02),[0,0]);
 results.push([name,problem,'是',reset===null?'须撤销指令':'拒绝','允许','否'])
}
for(const [signal,value] of [['angle',.023],['slide',.00034]]){
 const u=new Guard24(),b=idle();u.step(b,.02)
 b[0][signal]=value;assert.deepEqual(u.step(b,.02),[0,0])
 assert.ok(u.fault.includes('反馈超速'))
}
const c=new Guard24(),a=idle();a[0].target=a[1].target=1.2;
for(let i=0;i<130;i++){
 const allow=c.step(a,.02)
 assert.ok(!c.fault);assert.ok(c.stages.filter(x=>x===2).length<=1)
 for(let j=0;j<2;j++)if(allow[j]===1)a[j].angle=Math.min(a[j].target,a[j].angle+.016)
 trace.push([(i*.02).toFixed(2),...c.state.split(" / "),...allow,...a.map(k=>k.angle.toFixed(3))])
}
assert.ok(a.every(x=>x.angle===1.2));assert.deepEqual(c.stages,[0,0]);
// Integration against the common controller: a latched trip cancels previous set points.
const r=new Robot({mapping:true});r.chassis=profile24;
r.control(.02);assert.ok(r.armGuard)
r.arms[0].target=30;r.arms[0].extension=.1;
r.control(.02);assert.ok(r.lock);assert.equal(r.arms[0].target,r.arms[0].angle)
r.armGuard.io.power=false;r.reset();assert.ok(r.lock)
r.armGuard.io.power=true;r.reset();assert.ok(!r.lock)
for(let i=0;i<10;i++)r.control(.02)
assert.equal(r.arms[0].angle,0);assert.equal(r.arms[0].slide,0);
r.arms[0].target=20;
for(let i=0;i<50;i++)r.control(.02);
assert.ok(r.arms[0].angle>0 && r.arms[0].angle<=.8);
r.armGuard.io.bus=15;r.control(.02);assert.ok(r.lock&&!r.run);
const lines=[['秒','状态','腕许可','腕程mm','退爪证明','复位证明']]
for(const mode of ['正常','升降中失去退爪证明','止跌未复位','双腕','跨臂并发']){
 const u=new Guard24(),b=idle()
 b[0].extension=.003
 if(mode==='双腕')b[1].extension=.002
 if(mode==='跨臂并发')b[1].target=10
 if(mode==='止跌未复位')u.io.dogReturned=false
 for(let t=0;t<40&&!u.fault;t++){
  if(t===10&&mode==='升降中失去退爪证明')u.io.retractProof=false
  const m=u.step(b,.02)
  if(m[0]===2){
   assert(t>=6)
   b[0].slide=Math.min(.003,b[0].slide+.00033)
  }
  if(mode==='正常')lines.push([t*.02,u.state,m[0],b[0].slide*1000,+u.io.retractProof,+u.io.dogReturned])
 }
 if(mode==='正常'){assert(!u.fault&&u.stages[0]===0&&b[0].slide===.003);continue}
 assert(u.fault)
 assert.deepEqual(u.step(idle(),.02),[0,0])
 results.push([mode,u.fault,'是','须排查','须人工','否'])
}
csv('wrist-sequence',lines)
csv("interlock",results);csv("sequence",trace);
console.log(results.length-1,'injections + real simulator emergency, reset and feedback checks passed')
