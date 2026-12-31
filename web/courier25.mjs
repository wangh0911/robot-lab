import {Courier as P3,profileP3} from './pickupP3.mjs'
import {head} from './eye25.mjs'
import {sensor} from './tof25.mjs'
import {nominal,check} from './control25.mjs'
import {mass} from './power25.mjs'
export {parseOrder} from './pickupP3.mjs'
export const profile25={...profileP3,mass,label:'SIM 25 · RGB + ToF'}
export class Courier extends P3{
 constructor(data,layout,canvas,chassis=profile25){
  super(data,layout,canvas,chassis)
  const r=this.r,read=head(this,canvas)
  r.armGuard.io.bodyMass=chassis.mass
  this.telemetry={...nominal,...chassis.telemetry}
  r.sensor25=sensor(chassis.sensor)
  r.vision=()=>{const hits=read();return this.lastHits=hits}
 }
 command(text,walker=true){
  if(text.includes('授权')){
   const r=this.r,s=r.sensor25
   // Separate pre-flight read looking at the floor. Do not reuse it for target selection.
   const tilt=r.tilt,pan=r.pan,seed=s.seed
   try{r.tilt=-41;r.pan=0;r.vision()}finally{r.tilt=tilt;r.pan=pan;s.seed=seed}
   s.fault=check(this.telemetry)||(s.valid<100?'启动检查未取得有效深度':'')
   if(s.fault){this.stop(s.fault);return r.log(s.fault)}
  }
  return super.command(text,walker)
 }
 step(){
  const s=this.r.sensor25
  if(this.busy){
   const msg=check(this.telemetry)
   if(msg){s.fault=msg;this.stop(msg);return}
  }
  const n=s.frames
  super.step()
  if(this.busy&&s.frames>n&&!s.valid&&this.r.tilt<=-38){
   s.fault='近距深度丢失';this.stop(s.fault)
  }
 }
}
