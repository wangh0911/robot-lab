import {simulate} from '../../web/trial30.mjs'
import {article,Hand,objects} from '../../web/hand30.mjs'
import {writeFileSync} from 'node:fs'
const keys=Object.keys(objects)
function save(name,rows){
 const head=Object.keys(rows[0])
 const value=v=>typeof v==='number'?+v.toFixed(6):v
 writeFileSync('docs/SIM30/'+name+'.csv','\ufeff'+[head,...rows.map(row=>head.map(k=>value(row[k])))].map(r=>r.join(',')).join('\r\n')+'\r\n')
 console.log(name,rows.length,rows.filter(r=>r.ok).length,Object.groupBy?Object.keys(Object.groupBy(rows,r=>r.result)):null)
}
const bench=[]
for(const key of keys)for(const offset of [-4,-2,0,2,4])for(const bias of [-.10,0,.10])for(const center of [0,7]){
 const h=new Hand(article(key,{offset,bias,center}))
 while(!h.fault&&!h.settled&&h.time<5.5)h.tick(.01)
 const sec=h.time,grip=h.settled
 if(grip)for(let i=0;i<100;i++)h.tick(.01,{held:true})
 bench.push({key,offset,bias,center,sec,ok:+(grip&&!h.fault&&h.margin>0),result:h.fault||(grip?'稳力':'超时'),gap:h.position,remaining:h.offset,target:h.target,F1:h.forces[0],F2:h.forces[1],margin:h.margin,slip:h.slip,area_mm2:h.sample().area,peak_kPa:Math.max(...h.zones.map(z=>z[5]))})
}
save('bench',bench)
function row(p){
 const a=simulate(p),{key,second,mode,offset,center,kind,floor,height,speed,active,fault}=a.p
 return {key,second:mode==='pair'?second:'',mode,offset,center,kind,floor,height,speed,active:+active,fault,grams:a.total,ok:+a.success,result:a.reason,started:+a.started,time:a.time,peakAcc:a.peakAcc,slip:a.maxSlip,minMargin:a.least,leftN:a.force[0],rightN:a.force[1],boostSec:a.boost,peakRatio:a.peakRatio,drift_mm:a.road&&a.road.maxDrift*1000,yaw_deg:a.road?.traces.at(-1).yaw,axisMPa:a.axisStress,pitch:a.road?.maxPitch,stop:a.road?.traces.at(-1).z}
}
const faults=[]
for(const p of [{permit:false},{mode:'pair',second:'box'},{offset:5},{grams:151},{bias:.25},{mu:.1},{center:25},...['lost','bias','power','one','wet','pulse'].map(fault=>({fault})),{key:'soft',fault:'wet'}])faults.push({...row(p),case:JSON.stringify(p).replaceAll(',',' / ').replaceAll('"','')})
save('faults',faults)
const dual=[]
for(const [key,second] of [['cup','ball'],['box','soft'],['ball','oval'],['taper','cup'],['cup','cup']])
 for(const [kind,height,floor,speed]of [['step',30,'rug',.15],['rail',12,'hard',.15],['bumpy',12,'hard',.15],['step',30,'hard',.12]])dual.push(row({mode:'pair',key,second,kind,height,floor,speed}))
save('pair',dual)
const retry=[]
for(const p of dual.filter(r=>!r.ok)){
 for(const [height,speed] of [[12,.1],[12,.2],[8,.15],[5,.15]])retry.push(row({mode:'pair',key:p.key,second:p.second,kind:p.kind,floor:p.floor,height,speed}))
}
save('retest',retry)
const runs=[]
for(const [kind,height,floor,speed,fault='none']of [['step',30,'rug',.15],['step',30,'hard',.12],['rail',12,'hard',.15],['bumpy',12,'hard',.15],['step',35,'hard',.20],['step',30,'rug',.15,'pulse']]){
 for(const key of keys)for(const mode of ['left','right'])for(const active of [false,true])
  runs.push(row({kind,height,floor,speed,key,mode,active,fault}))
 console.log(kind,height,floor,fault)
}
save('runs',runs)
