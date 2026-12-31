import {Courier,profile28} from '../../web/profile28.mjs'
import sample from '../../web/example13.mjs'
import {auditPose} from '../../web/design15.mjs'
import {writeFileSync} from 'node:fs'
const [mode='normal',n='2']=process.argv.slice(2)
const tests={normal:{},clean:{noise:0,drop:0},stress:{noise:8,drop:.18,bias:4},blind:{drop:1}}
const orders=['杯子送到书房','盒子送到客厅','杯子送到厨房','盒子送到卧室']
const out=[];const begin=Number(process.argv[4]||0)
for(let i=begin;i<+n;i++){
 const h=new Courier(sample,'日常',undefined,{...profile28,sensor:{...tests[mode],seed:i+25}}),r=h.r,j=h.job
 const order='授权把'+orders[i%4]
 if(i>=4){const a=(i<8?12:-12)*Math.PI/360;j.items.find(t=>t.key==='盒').body.setRotation({x:0,y:Math.sin(a),z:0,w:Math.cos(a)},true)}

 const observe=r.vision
 r.vision=()=>{const hits=observe();if(process.env.TRACE&&hits.length)console.log(j.step,JSON.stringify(hits).slice(0,420));return hits}
 h.command(order,true)
 let gap=Infinity,t=0,dist=0,raised=false
 if(!h.busy&&mode!=='blind')throw Error('授权未生效')
 while(h.busy&&t<15500){
  const x=r.truth.x,y=r.truth.y;h.step();t++
  dist+=Math.hypot(r.truth.x-x,r.truth.y-y)
  raised||=!!j.lifted
  gap=Math.min(gap,auditPose(r,h.actor)*1000)
 }
 const row={hot:h.thermal.hot,fanWh:h.thermal.energy,mass:profile28.mass,mode,i,cupChecks:h.cupChecks,order,success:!!j.success&& !h.busy,raised,t:t/50,dist,frames:r.sensor25.frames,contacts:h.contacts+r.physics.collisions,gap:Number.isFinite(gap)?gap:null,error:Number.isFinite(j.error)?j.error:null,state:r.sensor25.fault||(h.busy?'测试超时':j.phase),guard:r.armGuard.fault}
 console.log(i,row.t,row.state,row.error,row.cupChecks.length)
 out.push(row)
}
writeFileSync('docs/SIM28/'+mode+(process.env.SIM28_SLICE||'')+'.json',JSON.stringify(out,null,2))
