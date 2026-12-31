// Local simulation only. A perception packet cannot carry an actuator command.
export const nominal=Object.freeze({bus:11.1,temperature:35,calibrated:true,heartbeatMs:15,latencyMs:160,baud:921600,hz:8})
export function check(s){
 if(!s||![s.bus,s.temperature,s.heartbeatMs,s.latencyMs,s.baud,s.hz].every(Number.isFinite))return '状态数据缺失'
 if(s.calibrated!==true)return '标定缺失'
 if(s.bus<10.5||s.bus>12.6)return '电压超出试算范围'
 if(s.temperature>=70||s.temperature<10)return '感知模组温度越界'
 if(s.heartbeatMs>100||s.heartbeatMs<0)return '感知心跳中断'
 if(s.latencyMs>200||s.latencyMs<0)return '测量过期'
 if(s.hz<=0||s.baud<=0||s.hz*10032*10>s.baud*.9)return '深度链路超载'
 return ''
}
export function link(baud,hz,compute,bytes=10032){
 const tx=bytes*10000/baud
 // Pipelined I/O with one bounded inference slot, no queue of old images.
 const latency=tx+compute+48*10000/115200+5
 return {baud,hz,compute,bytes,tx,latency,load:tx*hz/1000,
   ok:hz>0&&compute>0&&tx*hz<=900&&compute*hz<=900&&latency<=200}
}
