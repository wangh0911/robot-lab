// Initial state injection only. Render each view through the standard software RGB-D head.
import {Courier} from '../../web/courier24.mjs'
import {cargo} from '../../web/loads.mjs'
import {validBox24,agree24} from '../../web/box24.mjs'
import map from '../../web/example13.mjs'
import {writeFileSync} from 'node:fs'
const h=new Courier(map), r=h.r, body=h.job.items.find(x=>x.key==='盒').body
const rows=['初始偏角deg,视向deg,长轴,置信度,旧框Xmm,旧框Ymm,顶面长mm,顶面宽mm,偏角deg,误差deg,填充度,首帧,双帧']
const f=x=>Number.isFinite(x)?Number(x.toFixed(5)):''
try{
 const pos=body.translation()
 for(const side of [0,1])for(const view of [0,90,180,-90]){
  const a=view*Math.PI/180
  r.truth={x:pos.x-.59*Math.cos(a)-.22*Math.sin(a),y:-pos.z-.59*Math.sin(a)+.22*Math.cos(a),a}
  r.p={...r.truth};r.tilt=-41
  for(const beta of [-25,-16,-14,-12,-8,-6,-3,0,3,6,8,12,14,16,25]){
   const t=(beta+90*side)*Math.PI/360
   body.setRotation({x:0,y:Math.sin(t),z:0,w:Math.cos(t)},true)
   const capture=offset=>{
    r.pan=-Math.atan2(.22,.59)*180/Math.PI+offset
    return r.vision().find(g=>g.key==='盒')
   }
   const hit=capture(0),b=hit?.measured
   const first=validBox24(hit,cargo.盒),second=agree24(hit,capture(2),cargo.盒)
   rows.push([beta,view,side?'Y':'X',...[hit?.score,hit?.dx*1000,hit?.dy*1000,b?.major*1000,b?.minor*1000,b?.angle*180/Math.PI,
      Math.abs(b?.angle*180/Math.PI-beta),b?.fill].map(f),+first,+second].join(','))
  }
 }
 writeFileSync('docs/SIM24/camera.csv','\ufeff'+rows.join('\n')+'\n')
 console.log(rows.slice(5,11),rows.length-1,rows.slice(1).filter(x=>x.endsWith(',1')).length)
}finally{h.dispose()}
