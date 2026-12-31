// This simulator uses idealized monitored contacts and a lumped RC link.
// It never addresses a GPIO, an external service, Web Serial or an actuator.
import {Power24,relays} from './power24.mjs'
import {Guard24} from './interlock24.mjs'
export const failModes=['K0 与 K1 粘连','K0 与 Kp 粘连','三个触点粘连','单个 K1 粘连','急停通道断开','突然失去电池','泄放管短路','母线采样不符','过温保护','复位键卡住']
export const recordHeader=['仿真 ms','操作或事件','许可链','K0','K1','Kp','母线 V','电池路径','肩部位置 °','动作许可','原因']
const contacts={stopA:true,stopB:true,coldA:true,coldB:true,chain:true,fuseA:true,fuseB:true,pgA:true,pgB:true}
const rest=()=>({angle:0,target:0,slide:0,extension:0})
export class Recovery24 {
 constructor() {
  this.pwr=new Power24()
  this.guard=new Guard24()
  this.arms=[rest(),rest()]
  this.ms=0;this.volts=0;this.isolated=true;this.arm=false;this.reset=false
  this.fault='';this.weld=[];this.log=[];this.last='';this.motion=false
  this.actual={K0:false,K1:false,Kp:false}
  this.delay={K0:0,K1:0,Kp:0}
  this.mark('初始隔离')
 }
 get battery(){return !this.isolated && this.fault!=='突然失去电池'}
 get route(){
  const {K0,K1,Kp}=this.actual
  return !this.battery||!K0||!(K1||Kp)?'断开':K1?'主支路':'经预充'
 }
 mark(reason){
  this.last=reason
  const row=[this.ms,reason,this.pwr.state,...relays.map(k=>+this.actual[k]),this.volts.toFixed(4),this.route,
     this.arms[0].angle.toFixed(3),this.motion?'允许':'撤销',this.pwr.err||this.guard.fault||'—']
  this.log.push(row)
 }
 tick(){
  const f=this.fault,cmd=this.pwr.command,prev=this.pwr.stage
  const io=this.actual
  this.ms++
  for(const k of relays){
   if(this.weld.includes(k))io[k]=true
   if(io[k]===cmd[k])this.delay[k]=0
   else if(++this.delay[k]>=12){this.delay[k]=0;if(!this.weld.includes(k))io[k]=cmd[k]}
  }
  // 3S source, two 3.9 kΩ bleed paths, 2200 μF, isolated loads.
  // Include the small precharge load only while the 10 Ω contact is commanded.
  if(this.route==='主支路')this.volts=12.6
  else if(this.route==='经预充'){
   const r=1/(1/10+1/1950),vinf=(12.6/10-(cmd.Kp?.015:0))*r
   this.volts=vinf+(this.volts-vinf)*Math.exp(-.001/(r*.0022))
  }else this.volts*=Math.exp(-.001/(1950*.0022))
  const req=this.pwr.step({...contacts,...io,star:this.volts,independent:this.volts+(f==='母线采样不符'?.26:0),
    pack:this.battery?12.6:0,temp:f==='过温保护'?71:32,Ia:f==='泄放管短路'?6.39:0,Ib:0,cmdA:false,cmdB:false,
    stopA:!f.includes('粘连')&&f!=='急停通道断开',reset:this.reset||f==='复位键卡住',arm:this.arm,disconnected:this.isolated},.001)
  if(!req.enable){
   this.motion=false
   if(this.pwr.stage==='lock'&&!this.guard.fault){
    this.guard.io.permitsHealthy=false
    this.guard.step(this.arms,.02)
    // Discard old setpoints so reset cannot resume a motion.
    for(const a of this.arms)a.target=a.angle
   }
  }else if(this.ms%20===0){
   this.guard.io.bus=this.volts
   const a=this.arms[0]
   this.motion=this.guard.step(this.arms,.02)[0]===1
   if(this.motion)a.angle+=Math.sign(a.target-a.angle)*Math.min(.016,Math.abs(a.target-a.angle))
  }
  if(prev!==this.pwr.stage)this.mark(this.pwr.state)
 }
 advance(n){for(let i=0;i<n;i++)this.tick()}
 start(){
  if(this.pwr.stage!=='off'||this.fault||this.guard.fault||this.volts>=1)return this.mark('拒绝再次授权')
  this.isolated=false
  this.advance(2)
  this.arm=true;this.arms[0].target=this.arms[0].angle>63?0:this.arms[0].angle+1
  this.advance(1);this.arm=false
  this.advance(1017)
  this.mark(this.pwr.command.enable?'转肩进行中':'授权未通过')
 }
 interrupt(mode){
  if(!failModes.includes(mode)||this.pwr.stage!=='run')return this.mark('须先授权仿真')
  this.fault=mode
  this.weld=mode==='三个触点粘连'?[...relays]:mode.includes('粘连')?relays.filter(k=>mode.includes(k)):[]
  this.advance(120)
  this.mark(mode)
 }
 service(){
  if(this.pwr.stage!=='lock')return this.mark('当前未锁停')
  this.isolated=true;this.fault='';this.weld=[]
  this.advance(100);this.mark('模拟隔离并排故')
 }
 wait(){
  if(this.pwr.stage!=='lock')return this.mark('仅限锁停后计时')
  this.advance(14000);this.mark('经过 14 秒')
 }
 acknowledge(){
  if(this.pwr.stage!=='lock')return this.mark('未处于故障状态')
  this.reset=false;this.advance(2)
  this.reset=true;this.advance(1);this.reset=false;this.advance(2)
  if(this.pwr.stage==='off'){
   this.guard.io.permitsHealthy=true
   if(!this.guard.reset())return this.mark('机械联锁仍未复位')
   this.mark('已复位，待新授权')
  }else this.mark('拒绝复位')
 }
}
