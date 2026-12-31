import { House, roomOf, mapKey } from './house13.mjs'
import { mapView, localVoice } from './home-controls.mjs'
import { dist } from './sim.mjs'
import { scene13 } from './scene13.mjs'

import { selectProfile } from './profile18.mjs'
const profile = new URLSearchParams(location.search).get('design')==='D23'
 ? selectProfile({... (await import('./profile23.mjs')).profile23,geometry:await import('./model23.mjs')})
 : new URLSearchParams(location.search).get('design')==='D22'
 ? selectProfile({... (await import('./profile22.mjs')).profile22,geometry:await import('./model22.mjs')})
 : new URLSearchParams(location.search).get('design')==='D21'
 ? selectProfile({... (await import('./profile21.mjs')).profile21,geometry:await import('./model21.mjs')})
 : new URLSearchParams(location.search).get('design')==='D20'
 ? selectProfile({... (await import('./profile20.mjs')).profile20,geometry:await import('./model20.mjs')})
 : selectProfile()
const $ = (id) => document.getElementById(id)
function write(id, s) {
  if ($(id).textContent !== String(s)) $(id).textContent = s
}
const note = (s) => write('note', s)
const scene = scene13(
  $('house'),
  (s) => write('backend', s),
  new URLSearchParams(location.search).has('cpu'),
  undefined,
  profile.geometry,
)
let h,
  sample,
  dirty = true,
  selected = '书房',
  ticket = 0
const draw = mapView()
const voice = localVoice(() => h, issue, '小砾，授权去书房')
function show() {
  const r = h.r,
    m = r.slam,
    t = h.tracker,
    b = h.busy,
    l = m.lost
  const state = r.lock
    ? '急停锁定'
    : l
      ? '定位丢失 · 已停车'
      : !b
        ? h.ready
          ? roomOf(r.p) + ' · 等待授权'
          : '等待重新建图'
        : r.yielding
          ? '停车礼让'
          : (h.task?.survey ? '建图' : '导航') + ' → ' + h.destination
  write('state', state)
  $('state').classList.toggle('warn', !!(l || r.lock || r.yielding))
  write(
    'route',
    l
      ? '等待定位'
      : !h.ready
        ? '尚未就绪'
        : roomOf(r.p) + ' → ' + (h.destination || selected) + (b ? ' · 已授权' : ' · 未授权'),
  )
  write(
    'visited',
    h.task?.survey ? '完成 ' + h.visited.length + ' / 4' : h.mapped ? '四房间连通' : '扫描中',
  )
  write('coverage', m.percent.toFixed(1) + '%')
  write('match', l || m.quality == null ? '—' : Math.round(100 * m.quality) + '%')
  write('err', l ? '—' : (1000 * dist(r.p, r.truth)).toFixed(1) + ' mm')
  write('hits', r.physics.collisions + h.contacts)
  write(
    'avoid',
    h.actor
      ? (t.hold ? '正在礼让' : '礼让 ' + t.count + ' 次') + ' · 绕行 ' + t.detours + ' 次'
      : h.task?.survey
        ? '静态扫描'
        : '下一趟生效',
  )
  const n = h.samples.length
  for (const [id, k] of [
    ['odo', 7],
    ['imu', 6],
    ['fusion', 5],
  ]) {
    write(id, n ? Math.sqrt(h.samples.reduce((s, v) => s + v[k] ** 2, 0) / n).toFixed(1) : '—')
  }
  write(
    'summary',
    n
      ? '本次行程 ' +
          (n * 0.02).toFixed(1) +
          ' s · ' +
          n +
          ' 帧' +
          (isFinite(h.min) ? ' · 最小人车中心距 ' + h.min.toFixed(2) + ' m' : '')
      : '行驶后显示本次对照数据',
  )
  write('go', '授权去' + selected)
  for (const el of $('rooms').children) {
    el.disabled = b || !h.ready
    el.setAttribute('aria-pressed', el.textContent === selected)
  }
  $('reset').hidden = !r.lock
  $('go').disabled = b || !h.ready
  $('export').disabled = !n
  $('walker').disabled = b
  for (const id of ['load', 'import', 'restart', 'survey']) $(id).disabled = b || r.lock
  for (const id of ['download', 'save']) $(id).disabled = b || !h.ready
  for (const id of ['move', 'lost']) $(id).disabled = !h.mapped || r.lock
  const logs = h.messages.slice(0, 4).map((v) => v.t.toFixed(1) + ' s　' + v.msg)
  if ($('events').textContent !== logs.join(''))
    $('events').replaceChildren(
      ...logs.map((v) => {
        const li = document.createElement('li')
        li.textContent = v
        return li
      }),
    )
  draw(h)
  scene.render(h)
  dirty = false
}
function replace(next, source) {
  h?.dispose()
  h = next
  write('archive', source)
  selected = '书房'
  dirty = true
}
function boot() {
  write('heard', '')
  try {
    const data = localStorage.getItem(mapKey)
    replace(
      new House(data || sample, profile),
      data ? '浏览器存档' : sample ? '示例图' : '起点扫描',
    )
    note(
      data
        ? '已载入本地地图，重启后需重新授权。'
        : '当前为预扫描示例。建图从客厅重新开始，保存会更新本地存档。',
    )
  } catch {
    replace(new House(sample, profile), '示例图')
    note('本地存档不可用，已载入示例图。')
  }
  if (h.ready) h.command('去书房')
}
const clean = (s) => s.replace(/[，,。！？!?\s]/g, '')
function issue(text) {
  const q = clean(text).replace(/^小[砾丽力]/, '')
  if (q === '授权全屋建图' && !h.busy && !h.r.lock) {
    replace(new House(null, profile), '工作图')
    note('正在从客厅重新扫描。完成后点保存，刷新才会读入本次地图。')
  }
  const result = h.command(text, $('walker').checked)
  if (h.destination) selected = h.destination
  write('heard', text + '　' + (result || h.messages[0].msg))
  dirty = true
}
function cancel() {
  ticket++
  voice.cancel()
  dirty = true
}
function action(fn) {
  return async (e) => {
    e?.preventDefault()
    cancel()
    try {
      await fn(ticket)
    } catch (err) {
      note('操作失败 · ' + err.message)
    }
    dirty = true
  }
}
const on = (id, fn) => ($(id).onclick = action(fn))
on('go', () => issue('授权去' + selected))
on('survey', () => issue('授权全屋建图'))
on('stop', () => issue('停车'))
on('estop', () => issue('急停'))
on('reset', () => {
  h.r.reset()
  write('heard', '')
})
on('lost', () => {
  write('heard', '已撤销授权，恢复定位后需重新授权')
  h.stop()
  h.r.losePosition()
  h.retry = h.r.time + 0.32
})
on('move', () => {
  h.moveTo($('spawn').value)
  write('heard', '已模拟搬动，原授权已取消')
})
on('restart', boot)
for (const el of $('rooms').children) el.onclick = action(() => issue('去' + el.textContent))
for (const el of document.querySelectorAll('[data-view]'))
  el.onclick = () => {
    scene.view(el.dataset.view)
    dirty = true
    for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el)
  }
$('order').onsubmit = action(() => {
  issue($('text').value)
  $('text').value = ''
})
function download(text, name, type) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
on('export', () => download('\ufeff' + h.csv(), 'SIM13-trip.csv', 'text/csv'))
on('download', () => download(h.save(), 'SIM13-map.json', 'application/json'))
on('save', () => {
  localStorage.setItem(mapKey, h.save())
  write('archive', '浏览器存档')
  note('已保存到此浏览器，刷新会自动加载并定位。')
})
function load(data, source) {
  if (!data) throw Error('还没有保存地图')
  const ok = h.load(data)
  write('archive', source)
  write('heard', '')
  note(ok ? '地图已读入，已定位。需重新授权。' : '已读入，等待匹配定位。')
}
on('load', () => load(localStorage.getItem(mapKey), '浏览器存档'))
on('import', () => $('file').click())
$('file').onchange = action(async (id) => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  if (file.size > 500000) throw Error('地图文件过大')
  const data = await file.text()
  if (id === ticket && !h.busy && !h.r.lock) load(data, '导入图')
})

function leave() {
  cancel()
  if (h?.busy) {
    h.stop('离开页面，已取消行驶授权')
    write('heard', '已停车，请重新授权')
  }
}
window.addEventListener('blur', leave)
window.addEventListener('pagehide', leave)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leave()
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && h) {
    cancel()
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
  const active = h.busy || (h.mapped && h.r.slam.lost)
  if (active) {
    carry += Math.min(100, now - last) * Number($('speed').value)
    let steps = 0
    while (carry >= 20 && steps++ < 28 && (h.busy || (h.r.slam.lost && h.mapped))) {
      h.step()
      carry -= 20
      dirty = true
    }
    carry = Math.min(carry, 350)
  } else carry = 0
  last = now
  if (dirty && (!active || now - paint > 40)) {
    show()
    paint = now
  }
  requestAnimationFrame(frame)
}
try {
  sample = await import('./example13.mjs').then((m) => m.default).catch(() => null)
  boot()
  if (!sample) note('未找到示例图，点击授权全屋建图开始。')
  show()
  requestAnimationFrame(frame)
  const status = await fetch('/api/status')
    .then((r) => r.json())
    .catch(() => ({}))
  if (status.local && navigator.mediaDevices?.getUserMedia) {
    $('mic').disabled = false
    $('mic').onclick = voice.mic
  } else write('heard', '本地语音服务未启用，可输入相同文字。')
} catch (e) {
  write('state', '加载异常')
  note(e.message)
  console.error(e)
}
