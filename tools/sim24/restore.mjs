// Machine-readable examples from the same interlocked electrical simulator as the UI.
import {Recovery24,failModes,recordHeader} from '../../web/recovery24.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const notes=[['试验','注入前位置°','停后位置°','14秒后V','电池路径','带故障复位','排故后立即','隔离与放电后','再授权前自启','再授权后仿真']]
const history=[['试验',...recordHeader]]
for (const f of failModes) {
 const a=new Recovery24()
 a.start()
 assert.ok(a.motion)
 const at=a.arms[0].angle
 a.interrupt(f)
 assert.ok(!a.motion&&!a.pwr.command.enable&&a.guard.fault)
 a.wait()
 const volts=a.volts.toFixed(4),path=a.route
 a.acknowledge()
 const live=a.last
 assert.equal(live,'拒绝复位')
 a.service()
 a.acknowledge()
 const immediately=a.last
 if(a.pwr.stage==='lock'){a.wait();a.acknowledge()}
 assert.equal(a.pwr.stage,'off')
 const stopped=a.arms[0].angle,ack=a.last
 assert.equal(stopped,at)
 assert.ok(!a.motion&&!a.pwr.command.enable)
 a.start()
 assert.ok(a.motion&&a.arms[0].angle>stopped)
 history.push(...a.log.map(v=>[f,...v]))
 notes.push([f,at.toFixed(3),stopped.toFixed(3),volts,path,live,immediately,ack,'否','重新建立许可'])
}
for(const [name,records]of Object.entries({'recovery':notes,'recovery-trace':history})){
 const row=r=>r.map(c=>'"'+String(c).replaceAll('"','""')+'"').join(',')
 writeFileSync('docs/SIM24/'+name+'.csv','\uFEFF'+records.map(row).join('\n')+'\n')
}
console.log(failModes.length,'cases,',history.length-1,'state records')
