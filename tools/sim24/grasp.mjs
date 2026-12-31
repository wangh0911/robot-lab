// Actual Rapier contacts via the same jaw colliders and cargo as the house.
// Independent short bench path, without attaching or teleporting the load.
import {buildRoom} from '../../web/house13.mjs';
import {profile24} from '../../web/profile24.mjs';
import {gripper,spread} from '../../web/physics.mjs';
import {cargo} from '../../web/loads.mjs';
import {writeFileSync} from 'node:fs';
function trial(key,turned,dx,yaw,mu,g,press=1){
 const r=buildRoom({...profile24,padMu:mu});
 const p=r.physics;
 try {
  const c={...cargo[key],mass:g/1000},start=p.pose()
  const gap=((turned?c.w:c.d)*500-33-press)/31
  const Z=.247-Math.max(.029,c.h/2)
  const {pos}=gripper(start,0,0,dx/1000,0)
  const obj=p.cargo({x:pos.x,y:-pos.z},c)
  const q=yaw*Math.PI/360+(turned?Math.PI/4:0)
  obj.body.setRotation({x:0,y:Math.sin(q),z:0,w:Math.cos(q)},true)
  let count=0,min=2,x=0,max=0,pre=0,post=0
  const first=1, rest=Math.ceil(.30/.005), close=Math.round((1-gap)/(profile24.jawRate*.005))
  const lift=Math.ceil(Z/(profile24.wristSpeed*.005))
  const steps=rest+close+lift+400
  for(let t=0;t<=steps;t++){
   const u=Math.min(1,Math.max(0,(t-rest)/Math.max(close,1))),h=Math.min(1,Math.max(0,(t-rest-close)/lift))
   const slide=Z*(1-h)
   for(const j of p.jaws[0]){
    const {pos,rot}=gripper(start,0,0,j.sign*spread(1+(gap-1)*u),slide)
    if(t===0){j.body.setTranslation(pos,true);j.body.setRotation(rot,true)}
    j.body.setNextKinematicTranslation(pos);j.body.setNextKinematicRotation(rot)
   }
   p.world.step()
   if(t===rest+close)pre=obj.body.translation().y
   if(t===steps-400)post=obj.body.translation().y
   if(t>rest+close&&t%10===0){
    count++
    const n=p.jaws[0].filter(j=>p.touching(j.col,obj.cube)).length
    if(n===2)x++
    if(h>.1)min=Math.min(min,n)
    max=Math.max(max,obj.body.translation().y)
   }
  }
  const end=obj.body.translation().y,slip=(Z-end+pre)*1000,delta=(post-end)*1000
  return [key+(turned?'横':'正'),g,mu,dx,yaw,press,+((x/count)*100).toFixed(2),min,+(max*1000).toFixed(2),+(end*1000).toFixed(2),+slip.toFixed(2),+delta.toFixed(2),end>.19&&Math.abs(slip)<10&&Math.abs(delta)<4&&min===2?'提起保持':'拒绝']
 } finally{p.dispose()}
}
const head=['物品','载荷g','摩擦','偏移mm','偏角deg','单边压入mm','双触占比','最少触点','峰值高度mm','结束高度mm','滑移mm','末2秒滑移mm','结论']
const rows=[],lite=process.argv.includes('--quick')
for(const [key,turned] of [['杯',false],['盒',false],['盒',true]])
 for(const g of [cargo[key].mass*1000,150])
  for(const [x,yaw] of (lite?[[0,0]]:[[0,0],[-3,0],[3,0],[6,0],[0,3],[0,8]]))
   for(const mu of (lite?[.45]:[.25,.45,.7])){
    const row=trial(key,turned,x,yaw,mu,g)
    if(lite||(!x&&!yaw&&mu===.45))console.log(row.join(','))
    rows.push(row)
   }
console.log(rows.length,'pass',rows.filter(x=>x.at(-1)==='提起保持').length)
if(!lite)writeFileSync('docs/SIM24/grasp.csv','\ufeff'+[head,...rows].map(r=>r.join(',')).join('\n')+'\n')
