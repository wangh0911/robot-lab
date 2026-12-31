import {scan} from './scan32.mjs'
import {installPose} from './pose32.mjs'
import {Base32,profile30,parseOrder} from './profile32.mjs'
import {head} from './eye31.mjs'
import {cargo} from './loads.mjs'
import {check} from './control25.mjs'
export {parseOrder}
export function order31(text){
 const s=text.trim().replace(/^小[砾丽力][，, ]*/,'').replace(/[。！]$/,'').replace(/\s+/g,'')
 const m=s.match(/^(授权)?(?:请)?(?:帮我)?(?:寻找|找到|搜索|找|拿起|抓取)?(?:把|将)?(.{1,80}?)(?:并把它|然后把它|并|然后)?(?:送到|送去|送往|放到|送至|搬到)(客厅|厨房|书房|卧室)$/)
 if(!m||/授权|急停|停车|停止|[，,。；;]/.test(m[2]))return null
 return {authorized:Boolean(m[1]),query:m[2],name:m[3]}
}
export function overlap(box,rect){
 const [x,y,w,h]=rect,[x0,y0,x1,y1]=box.map((v,i)=>v*(i%2?400:640)/999)
 const area=Math.max(0,Math.min(x+w,x1)-Math.max(x,x0))*Math.max(0,Math.min(y+h,y1)-Math.max(y,y0))
 return area/(w*h+(x1-x0)*(y1-y0)-area)
}
export function link(result,hits,near=false){
 const list=result.objects.filter(t=>t.match===true)
 if(!list.length)return null
 if(list.length!==1)throw Error('有多个匹配，请补充颜色或位置')
 const o=list[0]
 if(!Number.isFinite(o.score)||o.score<(near?.86:.76)||o.score>1)throw Error('模型置信不足')
 const candidates=hits.filter(h=>h.score>=(near?.92:.82)&&overlap(o.box,h.rect)>=(near?.38:.25))
 if(candidates.length===1&&!candidates[0].key)throw Error('已识别物品，缺少可验证的物理夹持参数')
 if(candidates.length!==1)throw Error('视觉框缺少唯一可用的深度轮廓')
 return candidates[0]
}
export function jpeg(frame){
 const c=document.createElement('canvas');c.width=frame.w;c.height=frame.h
 c.getContext('2d').putImageData(new ImageData(frame.rgba,frame.w,frame.h),0,0)
 return c.toDataURL('image/jpeg',.91)
}
export async function api(path,data,signal){
 const res=await fetch('/api/vision31'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal}:{signal})
 const obj=await res.json()
 if(!res.ok)throw Error(obj.error||'请用 Start32 启动视觉服务')
 return obj
}
export class Courier extends Base32{
 constructor(data,layout='日常',canvas,chassis=profile30){
  super(data,layout,canvas,chassis)
  const h=this,j=h.job,r=h.r,read=head(h,canvas)
  h.latest=null;h.cloudOrder=null;h.calls=0;h.serial=0;h.pending=null;h.skip=[]
  h.request=async(frame,query,signal)=>api('',{query,image:jpeg(frame)},signal)
  r.vision=()=>{
   const custom=r.catalog31,remote=r.freeVision31
   if(!custom)return h.lastHits=read()
   r.catalog31=false;r.freeVision31=false
   let base
   try{base=read()}finally{r.catalog31=custom;r.freeVision31=remote}
   if(!r.sensor25.valid)return h.lastHits=[]
   const measured=scan(r.raw31)
   const list=measured.filter(s=>{
    if(remote||h.cloudOrder)return true
    const rgb=h.color32,mag=Math.hypot(...s.rgb)*Math.hypot(...rgb)
    return mag>1&&s.rgb.reduce((n,v,i)=>n+v*rgb[i],0)/mag>.958
   }).filter(s=>!base.some(t=>['杯','盒'].includes(t.key)&&t.score>.9&&Math.hypot(t.x-s.x,t.y-s.y)<.04&&t.key===j.key))
   const hits=base.filter(t=>!list.some(s=>Math.hypot(t.x-s.x,t.y-s.y)<.05&&(!['杯','盒'].includes(t.key)||!h.cloudOrder)))
   const unique=list.filter(s=>!hits.some(t=>['杯','盒'].includes(t.key)&&t.score>.9&&Math.hypot(t.x-s.x,t.y-s.y)<.04))
   const all=hits.concat(unique)
   if(canvas){
    const ctx=canvas.getContext('2d')
    const image=r.raw31
    ctx.putImageData(new ImageData(image.rgba,image.w,image.h),0,0)
    for(const s of all){
     if(!['样','杯','盒'].includes(s.key))continue
     const [x,y]=s.rect
     ctx.strokeStyle=s.key==='样'?'#ffba42':'#63f4d7'
     ctx.lineWidth=3;ctx.strokeRect(...s.rect)
     ctx.font='bold 18px Microsoft YaHei'
     const title=s.key==='样'?'深度候选 · '+s.kind:s.key+' · 本地'
     const tx=Math.min(466,x),ty=y>32?y-30:y+2
     ctx.fillStyle='#12393e';ctx.fillRect(tx,ty,165,28)
     ctx.fillStyle='#fff5da';ctx.fillText(title,tx+6,ty+21)
    }
   }
   return h.lastHits=all
  }
  installPose(h)
  const observe=j.observe,verify=j.verify
  j.observe=function(){
   if(!h.cloudOrder)return observe.call(this)
   if(this.step!=='scan'||r.time<this.nextFrame)return false
   this.nextFrame=r.time+.33
   const hits=h.candidates()
   if(!hits.some(a=>!h.skip.some(b=>Math.hypot(b.x-a.x,b.y-a.y)<.07)))return false
   this.brake()
   h.ask(hits,false,hit=>{
    if(!hit){h.skip.push(...hits);return}
    this.key=hit.key;this.label=h.cloudOrder.query+' → '+h.cloudOrder.name
    const vision=r.vision
    r.vision=()=>[hit]
    this.nextFrame=0
    try{
     if(!observe.call(this)&&this.busy)this.finish('定位无法关联到唯一物体')
    }finally{r.vision=vision}
   })
   return true
  }
  j.verify=function(){
   if(h.cloudOrder&&this.alignedAt!=null&&r.time-this.alignedAt>=.16&&h.checkedAt!==this.alignedAt){
    this.brake()
    const hits=h.candidates(),aligned=this.alignedAt
    h.ask(hits,true,hit=>{
     if(!hit||hit.key!==this.key||Math.hypot(hit.x-this.measure.x,hit.y-this.measure.y)>.045)throw Error('近距目标与搜索结果不一致')
     h.checkedAt=aligned
    })
    return
   }
   return verify.call(this)
  }
  const set=j.set
  j.set=function(step){
   if(step==='check')h.checkedAt=null
   if(step==='dock'){
    if(h.cloudOrder&&(this.alignedAt==null||h.checkedAt!==this.alignedAt))return this.finish('未通过联网近距复核')
    if(!this.target||this.key==='样'&&!h.pick32.fit||this.key!=='样'&&
      (this.target.key!==this.key||!(this.target.body.mass()<=.150001)))return this.finish('目标轮廓或载荷未通过复核')
   }
   const result=set.call(this,step)
   if(step==='lower'&&this.key==='样'&&h.cloudOrder&&this.busy&&!h.pending){
    this.brake()
    r.tilt=-46
    r.pan=(this.arm?-1:1)*32
    const hits=h.candidates()
    h.ask(hits,true,hit=>{
     if(!hit||hit.key!=='样'||Math.hypot(hit.x-this.measure.x,hit.y-this.measure.y)>.015||
        Math.abs(hit.peak-this.measure.peak)>.006)throw Error('下探前视觉复核不一致')
     h.pick32.finalFrame=true
     r.pan=0
    })
   }
   return result
  }
 }
 candidates(){
  const r=this.r
  r.freeVision31=true
  let all
  try{all=r.vision().filter(t=>t.score>=.82&&['杯','盒','样'].includes(t.key))}
  finally{r.freeVision31=false}
  const known=all.filter(t=>t.key==='样'||!all.some(o=>o.key==='样'&&Math.hypot(o.x-t.x,o.y-t.y)<.05))
  return known.concat(r.proposals31.filter(p=>!known.some(k=>Math.hypot(k.x-p.x,k.y-p.y)<.12)))
 }
 ask(hits,near,accept){
  const h=this,j=h.job,r=h.r,id=++h.serial
  if(++h.calls>8){j.finish('已达单次任务的 8 帧联网限额');return}
  const abort=new AbortController()
  const timer=setTimeout(()=>abort.abort(),30000)
  const token={id,abort,timer,stage:j.step}
  h.pending=token
  const current=()=>h.pending===token&&id===h.serial&&h.busy&&j.busy&&!j.paused&&!r.lock&&!r.slam.lost&&j.step===token.stage
  token.done=(async()=>{
   try{
    const result=await h.request(r.raw31,h.cloudOrder.query,abort.signal)
    if(!current())return
    if(abort.signal.aborted)throw Error('联网超时')
    h.latest=result
    const hit=link(result,hits,near)
    if(hit&&(!r.sensor25.valid||r.sensor25.fault||check(h.telemetry)))throw Error('深度或控制遥测异常')
    accept(hit)
   }catch(e){
    if(current())j.finish('停止配送 · '+(e.name==='AbortError'?'视觉请求超时':e.message))
   }finally{clearTimeout(timer);if(h.pending===token)h.pending=null}
  })()
 }
 cancelVision(){
  this.serial++
  if(this.pending){clearTimeout(this.pending.timer);this.pending.abort.abort();this.pending=null}
 }
 step(){if(!this.pending)super.step()}
 stop(...args){this.cancelVision();return super.stop(...args)}
 dispose(){this.cancelVision();return super.dispose()}
 command(text,walker=true){
  if(/^(?:小[砾丽力])?(?:急停|紧急停止|停车|停|停止)$/.test(text.replace(/[，,。！？!?\s]/g,'')))this.cancelVision()
  if(!this.busy&&!this.job.busy&&parseOrder(text)){this.cloudOrder=null;this.latest=null}
  return super.command(text,walker)
 }
 placeSample(shape,p){
  const j=this.job,r=this.r
  if(this.busy||j.busy||!this.ready)return r.log('请先结束任务')
  const old=cargo.样
  cargo.样=shape
  const msg=j.place('样',p)
  if(!j.items.some(t=>t.shape===shape)){if(old)cargo.样=old;else delete cargo.样;return msg}
  this.test32=null;this.fault32=''
  this.color32=[shape.hex>>16,(shape.hex>>8)&255,shape.hex&255]
  r.catalog31=true
  r.slam.low.fill(0);r.slam.fields.clear()
  for(let i=0;i<12;i++)r.step(.02)
  this.removeActor();this.latest=null;j.confirmed=j.seen=j.found=null
  return msg
 }
 dispatch31(text,walker=true,cloud=true){
  const order=order31(text),r=this.r,j=this.job
  if(!order)return r.log('请说明目标和目的地')
  if(!order.authorized)return r.log('待授权 · '+order.query+' → '+order.name)
  if(!this.ready||this.busy||j.busy||this.blocked||r.lock||r.slam.lost)return r.log('请先结束任务或重置场景')
  if(!cloud&&(!r.catalog31||cargo.样.name!==order.query))return r.log('没有匹配的示教样品')
  if(j.zoneBusy(j.pads[order.name]))return r.log('收货点已被占用')
  const {tilt,pan}=r,s=r.sensor25,seed=s.seed
  try{r.tilt=-41;r.pan=0;r.vision()}finally{r.tilt=tilt;r.pan=pan;s.seed=seed}
  s.fault=check(this.telemetry)||(s.valid<100?'启动检查未取得有效深度':'')
  if(s.fault)return r.log(s.fault)
  this.stop();this.removeActor();this.contacts=0;this.samples=[];this.min=Infinity
  this.order={...order,key:cloud?'待确认':'样'}
  this.cloudOrder=cloud?order:null;this.calls=0;this.skip=[];this.latest=null;this.checkedAt=null
  j.start(this.order,walker)
  j.label=order.query+' → '+order.name
  return r.log('本次授权 · '+j.label)
 }
}
