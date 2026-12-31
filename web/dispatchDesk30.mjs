// SIM 30 adapter to the P3 room interface.
import * as T from './vendor/three.module.min.js'
import { Courier, parseOrder } from './profile30.mjs'
import { mapKey, roomOf } from './house13.mjs'
import sample from './example13.mjs'
import { point } from './delivery.mjs'
import { syncLoads } from './eye14.mjs'
import { scene13 } from './scene13.mjs'
import { mapView, localVoice } from './home-controls.mjs'
import { nameOf } from './loads.mjs'

import {stateOf,states} from './express28.mjs'
import { selectProfile } from './bridge30.mjs'
const profile=selectProfile()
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
  ['lower', 'close', 'lift'],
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
          nameOf(obj.key) +
          ' · ' +
          roomOf(obj) +
          ' · ' +
          Math.round(obj.dx * 1000) +
          ' × ' +
          Math.round(obj.dy * 1000) +
          ' mm'
      : h.lastHits?.length
        ? '镜头可见 ' + h.lastHits.map((o) => nameOf(o.key)).join('、')
        : '本地 RGB-D 识别 · ' + (j.frames ? '本帧未匹配目标' : '等待搜索'),
  )
  write('score', j.confirmed ? (j.confirmed.score * 100).toFixed(1) + '%' : '—')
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
  write('grip30',h.blocked?h.blocked+' · 请复位后重置场景':h.gripStatus+(live?'　'+(j.arm?'右臂':'左臂')+'　'+hand.sensed.map(n=>n.toFixed(2)).join(' / ')+' N　目标 '+hand.target.toFixed(2)+' N　滑移 '+hand.slip.toFixed(2)+' mm':''))
  $('disconnect').disabled=!(b&&j.carrying&&h.validated&&!locked)
  if(h.blocked)$('resume').disabled=true
  scene.render(h)
  dirty = false
}
function boot() {
  voice.cancel()
  if (h?.busy || h?.r.lock) return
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
  h.r.tilt = -15
  h.r.vision()
  $('tool').value = ''
  $('map').style.cursor = 'default'
  write('heard', '点语音说“小砾，授权把杯子送到书房”。省略“授权”只预览任务。')
  dirty = true
}
function issue(text) {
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
on('go', () => issue('授权把' + nameOf($('item').value) + '送到' + selected()))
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
  a.download = 'SIM30-delivery.csv'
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
    if (h.busy || h.r.slam.lost) {
      carry += Math.min(100, now - last) * Number($('speed').value)
      let steps = 0
      while (carry >= 20 && steps++ < 30 && (h.busy || h.r.slam.lost)) {
        const before = h.job.step
        h.step()
        carry -= 20
        dirty = true
        if (before !== h.job.step) break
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
