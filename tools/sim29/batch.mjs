import {run,floors} from '../../web/terrain29.mjs'
import {trial} from '../../web/rig16.mjs'
import {design as legacy} from '../../web/profile28.mjs'
import {writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='docs/SIM29/'
const fmt=v=>typeof v==='number'?+v.toFixed(5):v
function save(name,head,rows){
 writeFileSync(out+name+'.csv','\ufeff'+head+'\n'+rows.map(r=>r.map(fmt).join(',')).join('\n')+'\n')
 console.log(name,rows.length)
}
const mode=process.argv[2]||'all'
const head='场景,地面,高度mm,载荷g,电量%,速度mps,传动倍率,辅助,通过,结果,时间s,峰值A,峰值滑移%,横偏mm,俯仰度,横滚度,轮轴滤波N,传递峰值N,衬圈峰值mm,滑动m,行驶m,最小倾覆余量mm,状态,坡度,摩擦,刚度,阻尼'
function record(options){
 const u=run(options),p=u.p
 const row=[p.kind,p.floor,p.height,p.grams,p.soc,p.speed,p.ratio,+p.assist,+(u.status==='pass'),u.reason,u.time,u.peakAmp,u.peakSlip*100,u.maxDrift*1000,u.maxPitch,u.maxBank,u.peakAxle,u.rawAxle,u.maxCompression,u.slipDistance,u.travel,u.least,u.status,p.grade,p.mu??floors[p.floor].mu,p.stiffness??340,p.damping??.42]
 assert.ok(row.every(v=>typeof v!=='number'||Number.isFinite(v)))
 return row
}
function matrix(floors,heights,fn){
 const rows=[]
 for(const floor of floors)for(const height of heights)for(const grams of [0,150])for(const soc of [30,95])for(const speed of [.15,.2,.24])rows.push(fn({floor,height,grams,soc,speed}))
 return rows
}
if(mode==='all'||mode==='road'){
 const original=readFileSync('docs/SIM28/surface.csv','utf8').trim().split(/\r?\n/).slice(1)
 const old=matrix(['hard','rug','wet'],[20,25,30],({floor,height,grams,soc,speed})=>{
  const a=trial('step',{base:12,soc,grams,speed,ground:floor,step:height},legacy(1,.85))
  return [floor,height,grams,soc,speed,+a.pass,a.message,a.maxCurrent]
 })
 assert.equal(old.length,original.length)
 for(const [i,r]of old.entries()){
  const v=original[i].split(',')
  assert.deepEqual([floors[r[0]].name,...r.slice(1,7).map(String)], [v[0],...v.slice(2,8)])
 }
 save('baseline','地面,高度mm,载荷g,电量%,速度mps,通过,结果,峰值A',old)
 const road=matrix(Object.keys(floors),[20,25,30,35],record)
 save('road',head,road)
 save('single',head,matrix(['hard','rug','wet'],[20,25,30],p=>record({...p,ratio:1})))
}
if(mode==='all'||mode==='crawl'){
 const rows=[]
 for(const floor of Object.keys(floors))for(const height of [20,25,30,35])for(const grams of [0,150])for(const soc of [30,95]){
  const speed=['rug','short','long'].includes(floor)?.15:.12
  rows.push(record({floor,height,grams,soc,speed}))
 }
 save('crawl',head,rows)
}
if(mode==='all'||mode==='special'){
 const rows=[]
 for(const [kind,height] of [['rail',12],['dip',25],['bumpy',12],['split',10],['snare',0],['jam',0],['cable',0],['shoe',0],['clutter',0]]){
  for(const grams of [0,150])for(const speed of [.15,.2,.24])for(const assist of [false,true])rows.push(record({kind,height,grams,speed,floor:'hard',assist}))
 }
 for(const grade of [5,8,10,-8])for(const floor of ['hard','rug','wet'])for(const grams of [0,150])rows.push(record({kind:'slope',grade,height:0,floor,grams}))
 save('special',head,rows)
 const sweep=[]
 for(const mu of [.14,.18,.21,.24,.27,.30,.35])for(const height of [20,25,30,35])for(const speed of [.15,.2,.24])sweep.push(record({floor:'wet',mu,height,speed}))
 save('grip',head,sweep)
 const tuning=[]
 for(const stiffness of [100,150,215,285,340])for(const damping of [.16,.24,.32,.42])for(const height of [20,30,35])for(const floor of ['hard','rug'])tuning.push(record({floor,height,stiffness,damping}))
 save('tuning',head,tuning)
}
