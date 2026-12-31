// Virtual rear cassette procedure. Steps never authorise a navigation command.
export const procedure=[
 ['停车并撤销行驶授权','确认底盘停稳、双臂落在支承上，清空本次授权。',6],
 ['隔离电源并确认零能量','在模拟断电、储能释放、风扇停转后，挂好后盖系留绳。',18],
 ['松开四个后盖防脱件','按对角线顺序，检查螺钉与挡圈都留在盖上。',21],
 ['拔下带锁风扇插头','沿壳体取出后盖与风扇组合，避免受力拉扯线束。',9],
 ['换装风扇组件','检查扩口、密封环和护网，插头锁止后核对布线。',24],
 ['复位后盖并核对标记','复核四处锁止和系留，检查全机 16 处固定与防松标记。',22],
 ['模拟上电自检','确认风量、温度和锁止反馈，自检结束后等待新授权。',12]
]
const gates=[
 u=>u.stopped&&u.supported&&u.permit===false,
 u=>u.isolated&&u.discharged&&u.fanStopped&&u.tether,
 u=>u.captive===4,
 u=>u.unplugged,
 u=>u.seal&&u.plug&&u.duct,
 u=>u.latched&&u.witness&&u.locks===16,
 u=>u.cfm>=1.05&&Number.isFinite(u.cfm)&&u.temp<56&&u.temp>=0&&Number.isFinite(u.temp)&&u.locks===16&&u.witness&&u.latched&&u.plug&&u.seal&&u.duct
]
export const nominal={stopped:true,supported:true,permit:false,isolated:true,discharged:true,fanStopped:true,tether:true,captive:4,unplugged:true,seal:true,plug:true,duct:true,latched:true,witness:true,locks:16,cfm:3.1,temp:35}
export class Service{
 index=0;time=0;fault=''
 get complete(){return this.index===procedure.length}
 advance(u){
  if(this.complete)return false
  const i=this.index
  if(!u||Object.keys(nominal).some(k=>typeof nominal[k]==='boolean'&&typeof u[k]!=='boolean')||!gates[0](u)||i>=1&&i<=5&&!gates[1](u)||i>=2&&i<=5&&!gates[2](u)||!gates[i](u)){
   this.fault='检查未通过，保持检修锁定';return false
  }
  this.fault='';this.time+=procedure[this.index++][2];return true
 }
}
