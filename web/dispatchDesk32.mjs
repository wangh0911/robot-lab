import {dashboard} from './dashboard32.mjs'
// SIM 30 adapter to the P3 room interface.
import * as T from './vendor/three.module.min.js'
import { Courier, parseOrder, order31, api, jpeg } from './open32.mjs'
import { mapKey, roomOf } from './house13.mjs'
import sample from './example13.mjs'
import { point } from './delivery.mjs'
import { syncLoads } from './eye31.mjs'
import { scene13 } from './scene13.mjs'
import { mapView, localVoice } from './home-controls.mjs'
import { nameOf } from './loads.mjs'

import {stateOf,states} from './express28.mjs'
import { selectProfile } from './bridge30.mjs'
const profile=selectProfile()
document.getElementById('mechanical').textContent='SIM 32　/　开放词汇视觉 + 本地力控'
document.getElementById('mechanical').href='lab32.html'+location.search
import {proxy} from './objects31.mjs'
import {objects} from './hand30.mjs'
import {cargo} from './loads.mjs'
const $ = (id) => document.getElementById(id)
const write = (id, text) => {
  if ($(id).textContent !== String(text)) $(id).textContent = text
}
const note = (s) => write('note', s)
let h,
  dirty = true
const selected = () => $('room').value
const label = () => nameOf($('item').value) + ' → ' + selected()
const draw = mapView()
const voice = localVoice(() => h, issue, '小砾，授权把杯子送到书房')
const scene = scene13(
  $('house'),
  (s) => write('backend', s),
  new URLSearchParams(location.search).has('cpu'),
  (world) => {
    const sync = syncLoads(world, true)
    const pad = new T.Mesh(
      new T.RingGeometry(0.149, 0.193, 48),
      new T.MeshBasicMaterial({ color: 0xf49926, side: T.DoubleSide }),
    )
    pad.rotation.x = -Math.PI / 2
    world.add(pad)
    return (h) => {
      sync(h.job.items)
      const p = h.job.pads[selected()]
      pad.position.set(p.x, 0.015, -p.y)
    }
  },
  profile.geometry,
)
scene.view('auto')
const steps = [
  ['scan', 'explore'],
  ['pick', 'survey'],
  ['check', 'dock', 'aim'],
  ['lower','gauge','unseat','retry','close','lift'],
  ['carry', 'park'],
  ['down', 'open', 'raise', 'back'],
]
function overlay(c) {
  const j = h.job
  const marker = (p, col, size) => {
    c.strokeStyle = col
    c.lineWidth = 6
    c.beginPath()
    c.arc(p.x * 120, 648 - p.y * 120, size, 0, 2 * Math.PI)
    c.stroke()
  }
  for (const item of j.items) marker(point(item), item.key === '杯' ? '#ff6955' : '#65b8ff', 13)
  const z = j.pads[selected()]
  marker(z, '#ffc865', 21)
  const x = z.x * 120,
    y = 648 - z.y * 120
  c.beginPath()
  c.moveTo(x - 13, y)
  c.lineTo(x + 13, y)
  c.moveTo(x, y - 13)
  c.lineTo(x, y + 13)
  c.stroke()
}
function show() {
  const a=h.r.sensor25
  write('readout',a.fault||('ToF 模拟 · '+a.frames+' 帧　有效采样 '+a.valid+' / 10000　'+a.unit+' mm / 级'))
  const j = h.job,
    r = h.r,
    t = h.tracker,
    b = h.busy,
    locked = r.lock || r.slam.lost
  const status = r.lock
    ? '急停锁定'
    : r.slam.lost
      ? '重新定位中'
      : r.yielding
        ? '停车礼让'
        : j.paused
          ? '已暂停 · 需重新授权'
          : b
            ? j.phase
            : j.success
              ? '配送完成'
              : j.finished
                ? '任务已结束'
                : '等待授权'
  write('state', roomOf(r.p) + ' · ' + status)
  $('state').classList.toggle('warn', !!(j.paused || locked || r.yielding))
  const k = steps.findIndex((a) => a.includes(j.step))
  Array.from($('flow').children).forEach((el, i) => {
    const value = j.success || i < k ? 'done' : i === k ? 'active' : ''
    if (el.className !== value) el.className = value
  })
  write('orderInfo', j.busy ? j.label : label())
  write(
    'frame',
    j.confirmed ? '复核帧 · ' + j.frames : j.frames ? '识别帧 · ' + j.frames : '待命画面',
  )
  const obj = j.confirmed || j.found
  write(
    'vision',
    obj
      ? (j.confirmed ? '复核通过' : '初步识别') +
          ' · ' +
          (obj.key==='样'?'深度候选':nameOf(obj.key)) +
          ' · ' +
          roomOf(obj) +
          ' · ' +
          Math.round(obj.dx * 1000) +
          ' × ' +
          Math.round(obj.dy * 1000) +
          ' mm'
      : h.lastHits?.length
        ? '镜头可见 ' + h.lastHits.map((o) => o.key==='样'?'深度候选':nameOf(o.key)).join('、')
        : '本地 RGB-D 识别 · ' + (j.frames ? '本帧未匹配目标' : '等待搜索'),
  )
  write('score', j.confirmed?.key==='样'?'轮廓通过':j.confirmed ? (j.confirmed.score * 100).toFixed(1) + '%' : '—')
  write('fingers', j.target ? j.target.contacts + ' / 2' : '—')
  write('height', j.lifted ? Math.round(j.height * 1000) + ' mm' : '—')
  write('error', j.success ? j.error.toFixed(1) + ' mm' : '—')
  write(
    'avoid',
    h.actor
      ? (t.hold ? '正在礼让' : '礼让 ' + t.count + ' 次') + ' · 绕行 ' + t.detours + ' 次'
      : '碰撞 ' + (r.physics.collisions + h.contacts) + ' 次',
  )
  write('hits', '碰撞 ' + (r.physics.collisions + h.contacts) + ' 次')
  write('time', (h.samples.length * 0.02).toFixed(1) + ' s')
  for (const id of ['walker', 'item', 'room', 'go', 'tool', 'layout'])
    $(id).disabled = !!(locked || j.busy)
  $('restart').disabled = !!(b || r.lock)
  $('reset').hidden = !r.lock
  $('resume').hidden = !j.paused
  $('resume').disabled = !!locked
  $('lost').disabled = !!locked
  $('export').disabled = !j.trace?.length
  const messages = h.messages.slice(0, 6).map((v) => v.t.toFixed(1) + ' s　' + v.msg)
  if ($('events').textContent !== messages.join(''))
    $('events').replaceChildren(
      ...messages.map((s) => {
        const li = document.createElement('li')
        li.textContent = s
        return li
      }),
    )
  draw(h, overlay)
  const state=stateOf(h,$('mic').textContent==='结束')
  r.ui28={state,free:state!=='service'&&!b&&!locked&&!j.paused&&!r.yielding&&!r.armGuard.fault&&!r.sensor25.fault}
  write('face28','表情 · '+states[state][0]+'　/　'+states[state][1]+'　/　'+h.thermal.hot.toFixed(1)+' ℃')
  const hand=h.hand
  r.grip30=[null,null]
  const live=hand&&(j.carrying||j.step==='close')&&!h.released
  if(live)r.grip30[j.arm]=hand.sample()
  write('grip31',h.blocked?h.blocked+' · 请复位后重置场景':h.gripStatus+(live?'　'+(j.arm?'右臂':'左臂')+'　'+hand.sensed.map(n=>n.toFixed(2)).join(' / ')+' N　目标 '+hand.target.toFixed(2)+' N　滑移 '+hand.slip.toFixed(2)+' mm':''))
  $('disconnect').disabled=!(b&&j.carrying&&h.validated&&!locked)
  if(h.blocked)$('resume').disabled=true
  show31()
  display32()
  scene.render(h)
  dirty = false
}
function boot() {
  voice.cancel()
  if (h?.busy || h?.r.lock) return
 if(h){$('analysis').hidden=true;write('sampleState','');tell('场景已重置') }
  const start = (data) => new Courier(data, $('layout').value, $('eye'), profile)
  let next
  try {
    const data = localStorage.getItem(mapKey)
    next = start(data || sample)
    write('source', data ? 'SIM 13 本地存档' : 'SIM 13 示例图')
    note('布局只影响仿真世界，任务从相机观测开始。')
  } catch {
    next = start(sample)
    write('source', 'SIM 13 示例图')
    note('本地地图读取失败，已载入示例。')
  }
  h?.dispose()
  h = next
  bind31()
  h.r.tilt = -15
  h.r.vision()
  $('tool').value = ''
  $('map').style.cursor = 'default'
  write('heard', '点语音说“小砾，授权把杯子送到书房”。省略“授权”只预览任务。')
  dirty = true
}
function issue(text,local=false) {
  const look=text.replace(/^小[砾丽力][，, ]*/,'').trim().match(/^(?:看看|识别一下|找一找|看一下)(.*)$/)
  if(look){
   if(h.busy)return write('heard','任务中不接受新的观察请求')
   $('query').value=/^(面前有什么|这是什么|周围|前面有什么)[？?。]?$/.test(look[1])?'':look[1]
   $('inspect').click();return
  }
  const any=order31(text)
  if(any&&(!parseOrder(text)||!local&&$('consent').checked&&provider.ready)){
   $('query').value=any.query;$('destination').value=any.name
   if(!any.authorized){write('heard','待授权 · '+any.query+' → '+any.name);return}
   if(!$('consent').checked&&h.r.catalog31&&any.query===cargo.样.name)return customOrder(false)
   return customOrder(true)
  }

  const order = parseOrder(text)
  const result = h.command(text, $('walker').checked)
  if (
    order &&
    h.order?.name === order.name &&
    h.order?.key === order.key &&
    (!h.job.busy || h.job.order === h.order)
  ) {
    $('item').value = order.key
    $('room').value = order.name
  }
  if (h.busy) {
    $('tool').value = ''
    $('map').style.cursor = 'default'
  }
  write('heard', text + '　' + (result || h.messages[0].msg))
  dirty = true
}
const on = (id, fn) =>
  ($(id).onclick = () => {
    voice.cancel()
    fn()
    dirty = true
  })
on('go', () => issue('授权把' + nameOf($('item').value) + '送到' + selected(),true))
on('stop', () => issue('停车'))
on('estop', () => issue('急停'))
on('reset', () => write('heard', h.r.reset()))
on('resume', () => issue('授权继续配送'))
on('restart', boot)
on('disconnect',()=>{if(h.job.carrying)h.inject='lost'})
on('lost', () => {
  h.losePosition()
  write('heard', '定位丢失，原授权已取消。恢复后需重新授权。')
})
on('export', () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff', h.csv()], { type: 'text/csv' }))
  a.download = 'SIM32-delivery.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
})
$('order').onsubmit = (e) => {
  e.preventDefault()
  voice.cancel()
  issue($('text').value)
  $('text').value = ''
}
for (const id of ['item', 'room', 'walker', 'layout', 'tool'])
  $(id).onchange = () => {
    voice.cancel()
    dirty = true
    $('map').style.cursor = $('tool').value ? 'crosshair' : 'default'
    if (id === 'layout') note('点「重置场景」应用新布局。')
  }
$('map').onclick = (e) => {
  if (!$('tool').value || h.busy || h.job.busy) return
  voice.cancel()
  const rect = $('map').getBoundingClientRect()
  const p = {
    x: (8 * (e.clientX - rect.left)) / rect.width,
    y: (5.4 * (rect.bottom - e.clientY)) / rect.height,
  }
  note(h.edit($('tool').value, p))
  if ($('tool').value === '收货点') $('room').value = roomOf(p)
  h.r.vision()
  dirty = true
}
for (const el of document.querySelectorAll('[data-view]'))
  el.onclick = () => {
    scene.view(el.dataset.view)
    for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el)
    dirty = true
  }
function leave() {
  voice.cancel()
  if (h?.busy) {
    h.cancelVision()
    h.stop('离开页面，配送已暂停')
    write('heard', '已暂停，请重新授权')
    dirty = true
  }
}
window.addEventListener('blur', leave)
window.addEventListener('pagehide', leave)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leave()
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && h) {
    voice.cancel()
    issue('急停')
  }
})
new ResizeObserver(() => {
  dirty = true
}).observe(document.querySelector('.surface'))
let last = 0,
  carry = 0,
  paint = 0
function frame(now) {
  try {
    if (h.pending){carry=0;dirty=true}
    else if (h.busy || h.r.slam.lost) {
      carry += Math.min(100, now - last) * Number($('speed').value)
      let steps = 0
      while (carry >= 20 && steps++ < 30 && (h.busy || h.r.slam.lost)) {
        const before = h.job.step
        h.step()
        carry -= 20
        dirty = true
        if (before !== h.job.step||h.pending) break
      }
      carry = Math.min(400, carry)
    } else carry = 0
    last = now
    if ((dirty || !h.busy && now-paint>125) && (!h.busy || now - paint > 40)) {
      show()
      paint = now
    }
    requestAnimationFrame(frame)
  } catch (e) {
    h.emergency()
    write('state', '仿真异常，已锁定')
    write('heard', e.message)
    console.error(e)
  }
}
let provider={},photo=null,activeRequest=null,review=0
const tell=m=>write('status31',m)
function renderProvider(o){
 provider=o;$('workspace').disabled=!o.workspaces
 write('provider',(o.ready?'已配置':'未配置')+' · '+o.model+' / '+o.host)
}
async function configure(method){
 if(h?.busy||activeRequest)return
 try{
  const key=method==='clear'?'':$('secret').value.trim()
  if(method==='save'&&!key)return tell('请填写百炼密钥')
  const o=await api(method?'/session':'',method?{key,workspace:$('workspace').disabled?'':$('workspace').value.trim()}:null)
  renderProvider(o)
  if(method){$('consent').checked=false;tell(o.ready?'设置已更新，尚未发起识别。':'临时密钥已清除')}
 }catch(e){write('provider','设置不可用');tell(e.message);provider={}}
 finally{$('secret').value=''}
}
$('settingsBtn').onclick=()=>{$('settings').hidden=!$('settings').hidden}
$('save').onclick=()=>configure('save')
$('clear').onclick=()=>configure('clear')
function permitted(){
 if(!provider.ready){$('settings').hidden=false;tell('请先配置视觉模型。可离线体验下方示教与杯盒配送。');return false}
 if(!$('consent').checked){tell('请先允许将图片与目标发给所示服务');return false}
 return true
}
function present(image,answer,title){
 const c=$('result'),ctx=c.getContext('2d')
 c.width=image.width;c.height=image.height;ctx.drawImage(image,0,0)
 write('imageTitle',title)
 $('analysis').hidden=false;$('labels').replaceChildren()
 $('inspectPhoto').hidden=title!=='本地照片预览'
 write('description',answer?.scene||(!answer?'未发送。点击下方按钮才会上传当前图片。':'未识别到物品。'))
 if(!answer)return
 let i=0
 for(const o of answer.objects){
  const [x,y,a,b]=o.box.map((v,k)=>v*(k%2?c.height:c.width)/999)
  const size=Math.max(16,Math.round(c.width/36))
  ctx.strokeStyle=o.match?'#39ffc0':'#ffc451';ctx.lineWidth=Math.max(2,size/8)
  ctx.strokeRect(x,y,a-x,b-y)
  ctx.fillStyle='#103739';ctx.fillRect(x,y,size*1.6,size*1.3)
  ctx.fillStyle='#fffde8';ctx.font='bold '+size+'px sans-serif';ctx.fillText(++i,x+2,y+size)
  const btn=document.createElement('button')
  btn.textContent=i+' · '+o.color+' '+o.name+' '+Math.round(o.score*100)+'%'
  btn.className=o.match?'hit':''
  btn.onclick=()=>{$('query').value=(o.color+o.name).slice(0,80);tell('已选为搜索描述。配送仍需单独授权。')}
  $('labels').append(btn)
 }
}
function canvasFrame(frame){
 const c=document.createElement('canvas')
 c.width=frame.w;c.height=frame.h
 c.getContext('2d').putImageData(new ImageData(frame.rgba,frame.w,frame.h),0,0)
 return c
}
function bind31(){
 const current=h
 current.request=async(frame,query,signal)=>{
  if(!permitted())throw Error('未授权上传')
  const cv=canvasFrame(frame)
  const res=await api('',{image:cv.toDataURL('image/jpeg',.91),query},signal)
  if(current===h&&!signal.aborted&&current.busy)present(cv,res,'头部相机 · 联网复核')
  return res
 }
}
function show31(){
 const busy=h.busy,waiting=!!h.pending
 for(const id of ['query','send','inspect','filepick','inspectPhoto','place','bed','spot','teach','save','clear','destination'])$(id).disabled=!!(busy||activeRequest||h.job.busy)
 if(waiting)write('state','等待视觉判断 · 仿真暂停')
 if(h.cloudOrder){
  write('usage','本次已发 '+h.calls+' / 8 帧')
  if(busy)tell(waiting?'正在复核“'+h.cloudOrder.query+'”，等待期间不推进仿真。':'联网任务 · '+h.job.label+'　'+h.job.phase)
  else if(h.job.finished)tell(h.job.phase)
 }else write('usage','单次配送最多 8 帧')
}
async function inspect(cv){
 if(!cv||!permitted()||activeRequest||h.busy)return
 const ctrl=activeRequest=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000),token=++review
 tell('正在请求视觉模型…');show31()
 try{
  const answer=await api('',{query:$('query').value.trim(),image:cv.toDataURL('image/jpeg',.9)},ctrl.signal)
  if(token!==review||ctrl.signal.aborted)return
  present(cv,answer,'仅识别 · 未授权运动')
  tell('返回 '+answer.objects.length+' 个物品。数字对应图片框，点击标签可填入搜索描述。')
 }catch(e){tell(ctrl.signal.aborted?'识别已取消或超时':e.message)}
 finally{clearTimeout(timer);activeRequest=null;dirty=true}
}
$('consent').onchange=()=>{
 if(!$('consent').checked){activeRequest?.abort();if(h.cloudOrder&&h.busy){h.stop('联网许可已撤销');dirty=true}}
}
$('inspect').onclick=()=>{
 if(!permitted())return
 h.r.vision();inspect(canvasFrame(h.r.raw31))
}
$('filepick').onclick=()=>$('photo').click()
$('photo').onchange=async()=>{
 const file=$('photo').files[0];$('photo').value=''
 if(!file)return
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15000000)return tell('请选 15 MB 以内的 JPEG、PNG 或 WebP 照片')
 try{
  const src=await createImageBitmap(file),k=Math.min(1,1100/Math.max(src.width,src.height))
  photo=document.createElement('canvas');photo.width=Math.max(1,Math.round(src.width*k));photo.height=Math.max(1,Math.round(src.height*k))
  photo.getContext('2d').drawImage(src,0,0,photo.width,photo.height);src.close()
  present(photo,null,'本地照片预览');tell('已在本机载入照片，尚未上传。')
 }catch{tell('照片解码失败')}
}
$('inspectPhoto').onclick=()=>inspect(photo)
$('close31').onclick=()=>{$('analysis').hidden=true;photo=null;review++;activeRequest?.abort()}
for(const [k,o] of Object.entries(objects))$('family').add(new Option(o.name,k))
$('family').value='box'
function place31(p){
 try{
  const s=proxy($('alias').value,$('family').value,+$('width31').value,+$('h31').value,+$('grams').value,parseInt($('paint').value.slice(1),16))
  const msg=h.placeSample(s,p)
  if(h.job.items.some(a=>a.shape===s)){h.fault32='';h.test32=null;$('query').value=s.name;h.r.vision()}
  write('sampleState',msg);dirty=true
 }catch(e){write('sampleState',e.message)}
}
$('place').onclick=()=>place31({x:6.91,y:1.38})
$('bed').onclick=()=>place31({x:1.46,y:3.17})
$('spot').onclick=()=>{$('tool').value='样';$('map').style.cursor='crosshair';$('map').scrollIntoView({block:'center'});note('点空地放置自定义样品')}
function customOrder(online){
 $('cloudPanel').open=true
 if(online&&!permitted())return
 if(activeRequest)return tell('请等待当前识别结束')
 const target=online?$('query').value.trim():(h.r.catalog31&&cargo.样?.name)
 if(!target)return tell(online?'请填写要寻找的物品':'请先放置示教样品')
 const name=$('destination').value
 $('room').value=name
 const msg=h.dispatch31('授权把'+target+'送到'+name,$('walker').checked,online)
 write('heard',msg);tell(msg)
 if(h.busy){$('tool').value='';$('map').style.cursor='default';$('analysis').hidden=true}
 dirty=true
}
$('send').onclick=()=>customOrder(true)
$('teach').onclick=()=>customOrder(false)
configure()

const display32=dashboard(()=>h,()=>dirty=true,boot)
try {
  boot()
  show()
  requestAnimationFrame(frame)
  const status = await fetch('/api/status')
    .then((r) => r.json())
    .catch(() => ({}))
  if (status.local && navigator.mediaDevices?.getUserMedia) {
    $('mic').disabled = false
    $('mic').onclick = voice.mic
  } else write('heard', '本地语音服务未启动，支持同样的文字指令。')
} catch (e) {
  write('state', '初始化失败')
  write('heard', e.message)
  console.error(e)
}
