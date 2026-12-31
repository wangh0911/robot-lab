// External permit model clocks only qualified comparator outputs; no mechanical timing guarantee.
import { Power24,relays } from '../../web/power24.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const write=(name,rows)=>writeFileSync('docs/SIM24/'+name+'.csv','\ufeff'+rows.map(a=>a.join(',')).join('\n')+'\n')
const health={star:0,independent:0,pack:12.6,temp:35,Ia:0,Ib:0,cmdA:false,cmdB:false,pgA:true,pgB:true,fuseA:true,fuseB:true,
  K0:false,K1:false,Kp:false,stopA:true,stopB:true,coldA:true,coldB:true,chain:true,arm:true,reset:false,disconnected:false}
function boot({u=12.6,R=10,C=.0022,I=.015,offset=0,pole=.012,error='',inject={}}={}){
 const gate=new Power24(),pins={...health,pack:u}
 gate.step({...pins,arm:false},.001)
 let v=0,work=0,top=0,at=null,make=null,rise=0,ms=0,trace=[],age={K0:0,K1:0,Kp:0}
 const dt=.001
 for(;ms<620;ms++){
  const cmd=gate.command
  for(const k of relays){
    if(pins[k]===cmd[k])age[k]=0
    else if((age[k]+=dt)>=pole){pins[k]=cmd[k];age[k]=0}
    if(error===k+'open')pins[k]=false
    if(error===k+'weld'&&pins.K0)pins[k]=true
    if(error===k+'initial')pins[k]=true
  }
  if(pins.K0&&(pins.K1||pins.Kp)) {
    if(pins.K1){
      if(at===null){at=ms;make=Math.abs(u-v)}
      v=u
    }else{
      // Exponential solution with two bleeders and an independently bounded input current.
      const re=1/(1/R+1/1950),v0=v,vinf=Math.max(0,(u/R-I)*re),tau=re*C
      v=vinf+(v0-vinf)*Math.exp(-dt/tau)
      top=Math.max(top,(u-v0)**2/R)
      const A=u-vinf,B=vinf-v0
      work+=(A*A*dt+2*A*B*tau*(1-Math.exp(-dt/tau))+B*B*tau/2*(1-Math.exp(-2*dt/tau)))/R
    }
  }else v*=Math.exp(-dt/(1950*C))
  pins.star=Math.max(0,v+offset);pins.independent=Math.max(0,v-offset)
  const command=gate.step({...pins,...inject},dt)
  trace.push([ms,+v.toFixed(5),+(u-v).toFixed(5),+pins.K0,+pins.K1,+pins.Kp,+command.enable,gate.state,+work.toFixed(7)])
  if(command.enable||gate.err)break
 }
 return {gate,pins,ms,make,at,top,work,trace}
}
const tests=[['方案','电池V','电阻Ω','总容µF','预充负载mA','采样差mV','触点ms','K1合ms','实际压差V','峰功率W','热J','结束ms','状态']]
for(const candidate of [22,10])for(const u of [9.6,11.1,12.6])for(const scale of [.95,1,1.05])
 for(const cap of [1800,2200,3300,4700,6800])for(const mA of [0,10,20,35,70,600])
 for(const mV of [0,50])for(const delay of [8,35]){
  const R=candidate*scale,opt={u,R,C:cap*1e-6,I:mA*.001,offset:mV*.001,pole:delay*.001}
  const a=boot(opt)
  assert(a.gate.err||a.gate.command.enable)
  if(a.gate.command.enable)assert(a.make<=.35)
  if(candidate===10&&mA<=20&&u>=9.6+mV*.001)assert(a.gate.command.enable,JSON.stringify(opt))
  if(u<9.6+mV*.001)assert(!a.gate.command.enable)
  if(mA>=35)assert(!a.gate.command.enable)
  tests.push([candidate===10?'新10Ω':'原22Ω',u,+R.toFixed(3),cap,mA,mV*2,delay,a.at,a.make?.toFixed(6),a.top.toFixed(5),a.work.toFixed(6),a.ms,a.gate.err||'允许'])
 }
write('precharge',tests)
const traces=[['情景','ms','母线V','压差V','K0','K1','Kp','许可','状态','预充J']]
for(const [name,R,I]of[['标称',10,.015],['高容低温',10.5,.020],['负载过高',10,.070],['原设计',22,.020]]){
 const a=boot({R,I,C:name==='标称'?.0022:.0068,pole:.035,offset:.05})
 for (const r of a.trace)traces.push([name,...r])
}
write('prechargeTrace',traces)
const faults=[['阶段','注入','软件处置','驱动允许','自动重启','带电复位','双路无电且人工复位','边界']]
function close(gate,pins,phase,key){
 assert(gate.err&&!gate.command.enable,key)
 assert(relays.every(r=>!gate.command[r]))
 const msg=gate.err
 const sys={...health,star:.3,independent:.3,arm:true}
 for(let i=0;i<100;i++)gate.step(sys,.001)
 assert(gate.err)
 gate.step({...sys,arm:false,reset:true},.001)
 assert(gate.err)
 gate.step({...sys,disconnected:true,arm:false,reset:false},.001)
 gate.step({...sys,disconnected:true,arm:false,reset:true},.001)
 assert.equal(gate.stage,'off')
 assert(!gate.command.enable)
 faults.push([phase,key,msg,'禁止','禁止','禁止','回到断态','须重新授权'])
}
for(const error of ['K0open','K1open','Kpopen','K1weld','Kpweld','K0initial','K1initial','Kpinitial']){
 const a=boot({error});close(a.gate,a.pins,'启动',error)
}
for(const [key,patch]of Object.entries({断电:{disconnected:true},欠压:{pack:9.5},电压过高:{pack:13},
  主触点破坏:{K1:false},第一触点破坏:{K0:false},预充粘连:{Kp:true},
  热触点A:{coldA:false},热触点B:{coldB:false},过热:{temp:71},急停A:{stopA:false},急停B:{stopB:false},
  过压:{star:14.8,independent:14.8},实际欠压:{star:9.5,independent:9.5},命令丢失:{cmdA:undefined},
  熔丝A:{fuseA:false},熔丝B:{fuseB:false},电源A:{pgA:false},电源B:{pgB:false},
  粘管A:{Ia:6.391},粘管B:{Ib:6.391},失效A:{cmdA:true},失效B:{cmdB:true},
  授权信号丢失:{arm:undefined},复位信号丢失:{reset:undefined},运行误复位:{reset:true},隔离状态丢失:{disconnected:null},外部链断:{chain:false},采样偏差:{independent:11.9},非数:{Ia:NaN},开路反馈:{K0:undefined},超时:{}})){
 const {gate,pins}=boot()
 assert(gate.command.enable)
 gate.step({...pins,...patch},key==='超时'?.0051:.001)
 close(gate,pins,'运行',key)
}
write('power-faults',faults)
const weld=[['K0粘连','K1粘连','Kp粘连','驱动许可','电池物理路径','星点估算V','结论']]
for(const k0 of [0,1])for(const k1 of [0,1])for(const p of [0,1]){
 const path=k0&&(k1||p)
 const v=path?12.6*(k1?1:1950/1960):0
 weld.push([k0,k1,p,'硬线撤销',path?(k1?'直通':'经预充'):'断路',v.toFixed(4),path?'双故障仍带电，须独立隔离':'复位仍须检测残压及粘连'])
}
write('weld',weld)
const drain=[['初压V','总容µF','泄放通路数','1V以下估计秒','单只初功率W','判据']]
for(const start of [12.6,14.8,17.8])for(const uF of [2200,4700,6800])for(const n of [2,1,0]){
 const t=n?3900*1.01/n*uF*1e-6*Math.log(start):Infinity
 drain.push([start,uF,n,n?t.toFixed(3):'无法保证',n?(start**2/(3900*.99)).toFixed(6):0,'禁止按估算时间自动恢复'])
}
write('bleed',drain)
console.log('start',tests.length-1,'faults',faults.length-1,'weld',weld.length-1)
