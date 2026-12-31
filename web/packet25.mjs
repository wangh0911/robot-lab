// Local loopback prototype. Camera replies echo an MCU-issued request token.
// One observation only; no opcode or actuator fields. Checksum is for line errors only.
function sum(bytes){
 let c=0xffff
 for(const x of bytes.subarray(0,46)){
  c^=x<<8
  for(let i=0;i<8;i++)c=((c&32768)?(c<<1)^0x1021:c<<1)&65535
 }
 return c
}
export function pack(token,hit){
 const bytes=new Uint8Array(48),v=new DataView(bytes.buffer)
 bytes.set([88,76,25,1,hit.key==='杯'?1:hit.key==='盒'?2:0,48])
 v.setUint32(6,token,true)
 ;[hit.x,hit.y,hit.dx,hit.dy,hit.peak,hit.score,hit.measured?.angle??0].forEach((x,i)=>v.setFloat32(10+i*4,x,true))
 v.setUint16(46,sum(bytes),true)
 return bytes
}
export class Receiver{
 pending=null
 ask(id,now){
  if(!Number.isInteger(id)||id<1||id>4294967295||!Number.isFinite(now)||now<0||id<=(this.last||0))throw Error('invalid request')
  this.last=id;this.pending={id,now}
 }
 take(bytes,now){
  const q=this.pending
  if(!q||!(bytes instanceof Uint8Array)||bytes.length!==48||!Number.isFinite(now)||now<q.now||now-q.now>200)return null
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(bytes[0]!==88||bytes[1]!==76||bytes[2]!==25||bytes[3]!==1||![1,2].includes(bytes[4])||bytes[5]!==48||
   v.getUint32(6,true)!==q.id||bytes.slice(38,46).some(Boolean)||sum(bytes)!==v.getUint16(46,true))return null
  const values=Array.from({length:7},(_,i)=>v.getFloat32(10+i*4,true))
  if(!values.every(Number.isFinite))return null
  const [x,y,dx,dy,peak,score,angle]=values
  if(x<0||x>8||y<0||y>5.4||dx<.026||dy<.026||dx>.136||dy>.136||peak<.029||peak>.14||score<.92||score>1||Math.abs(angle)>Math.PI/4)return null
  this.pending=null
  return {key:bytes[4]===1?'杯':'盒',x,y,dx,dy,peak,score,angle}
 }
}
