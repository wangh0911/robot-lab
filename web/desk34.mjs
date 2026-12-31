import { Mission } from './mission34.mjs'
import { stations, suites } from './world34.mjs'
import { makeView } from './render34.mjs'
import { roomOf } from './house13.mjs'
import { palette } from './sight33.mjs'
import { api, jpeg } from './open32.mjs'
import { localVoice } from './home-controls.mjs'
const $ = (id) => document.getElementById(id),
  write = (id, v) => {
    if ($(id).textContent !== String(v)) $(id).textContent = v
  }
const fmt = (x, n = 0) => (Number.isFinite(x) ? x.toFixed(n) : '—')
const tip = (v) => write('heard', v)
let h,
  changed = true,
  rev = 0,
  service,
  stamp = 0,
  lastFrame = -1,
  lastDraw = 0,
  saved
const draw = makeView($('room'), (msg) => write('backend', msg))
let view = 'auto',
  lastProof = ''
for (const [key, name] of Object.entries(suites)) $('case').add(new Option(name, key))
for (const btn of document.querySelectorAll('[data-cam]')) {
  btn.classList.toggle('on', btn.dataset.cam === view)
  btn.onclick = () => {
    view = btn.dataset.cam
    for (const q of document.querySelectorAll('[data-cam]')) q.classList.toggle('on', q === btn)
    changed = true
  }
}
const voice = localVoice(
  () => ({ epoch: rev, busy: h.active }),
  (q) => {
    if (/^(小[砾丽力])?(急停|停车|停|停止|紧急停止)$/.test(q)) return stop()
    if (!/^小[砾丽力]授权(执行任务|执行|配送|开始配送)$/.test(q)) return tip('请说“小砾，授权执行任务”')
    run()
  },
  '小砾，授权执行任务',
)
$('mic').onclick = voice.mic
async function status() {
  try {
    service = await api('')
    write('api', service.host + ' / ' + service.model + (service.ready ? ' · 已配置' : ' · 未配置'))
  } catch (e) {
    service = null
    write('api', e.message)
  }
}
async function credential(clear) {
  const key = $('secret').value.trim()
  $('secret').value = ''
  if (!clear && !key) return tip('请在本机输入密钥')
  try {
    await api('/session', { key: clear ? '' : key, workspace: $('workspace').value.trim() })
    await status()
  } catch (e) {
    write('api', e.message)
  }
}
$('save').onclick = () => credential(false)
$('clear').onclick = () => credential(true)
const names = { 蓝: '蓝色方盒', 橙: '橙色软包', 红: '红色方盒', 绿: '绿色圆罐', 紫: '紫色方盒' }
function frameTo(canvas, frame, hits, output) {
  const c = canvas.getContext('2d')
  c.putImageData(new ImageData(frame.rgba, 640, 400), 0, 0)
  c.lineWidth = 3
  c.font = 'bold 19px Microsoft YaHei'
  for (const hit of hits) {
    if (!hit) continue
    const [x, y, w, d] = hit.rect
    const tint = hit.color === h.target?.color ? '#ffda7d' : '#72ffce'
    c.strokeStyle = tint
    c.strokeRect(x - 1, y - 1, w + 2, d + 2)
    const left = Math.min(530, x),
      top = y < 30 ? y + 4 : y - 28
    c.fillStyle = '#123b40'
    c.fillRect(left, top, 111, 27)
    c.fillStyle = tint
    c.fillText(names[hit.color] || hit.name, left + 5, top + 20)
  }
  if (frame.offline) {
    c.fillStyle = 'white'
    c.fillText('无有效深度信号', 240, 200)
  }
}
function proof(label, at, after, hit, ok) {
  if (!after) return
  const key = h.tests.length + ':' + h.frame.aux
  if (lastProof === key) return
  lastProof = key
  const fig = document.createElement('figure'),
    canvas = document.createElement('canvas'),
    cap = document.createElement('figcaption')
  canvas.width = 640
  canvas.height = 400
  frameTo(canvas, h.frame, hit ? [hit] : h.hits)
  fig.className = ok ? 'good' : 'fail'
  cap.textContent =
    fmt(h.time, 1) +
    ' s · ' +
    (h.frame.aux ? '辅助' : '头部') +
    ' · ' +
    (ok ? names[at.color] + ' 匹配' : '证据不足')
  fig.append(canvas, cap)
  $('proof').prepend(fig)
  if ($('proof').children.length > 4) $('proof').lastChild.remove()
}
const metricLabels = ['累计行驶', '取物面高度', '估计质量', '每指夹力', '搬开 / 拾回', '交付进度']
for (const k of metricLabels) {
  const n = document.createElement('div')
  n.append(k, document.createElement('strong'))
  $('metrics').append(n)
}
function row(box, color, title, description, label, cls) {
  const item = document.createElement('article'),
    body = document.createElement('div'),
    dot = document.createElement('i'),
    b = document.createElement('b'),
    em = document.createElement('em'),
    s = document.createElement('span')
  dot.style.background = '#' + palette[color].toString(16).padStart(6, '0')
  b.append(dot, title)
  em.textContent = description
  s.textContent = label
  item.className = cls
  body.append(b, document.createElement('br'), em)
  item.append(body, s)
  box.append(item)
}
let listKey = ''
function show() {
  const busy = h.active,
    lock = busy || h.result
  for (const key of ['case', 'n', 'order']) $(key).disabled = busy
  for (const key of ['save', 'clear', 'run', 'consent']) $(key).disabled = !!lock
  $('pause').disabled = !busy
  write('pause', h.paused ? '继续' : '暂停')
  if (h.result) $('consent').checked = false
  write('mode', h.remote ? '联网复核 ' + h.calls + ' / 6' : '离线仿真')
  write('time', fmt(h.time, 1) + ' s')
  write('status', roomOf(h.p) + ' · ' + (h.paused ? '已暂停' : h.state))
  $('status').className = h.result === 'ok' ? 'ok' : h.result ? 'bad' : ''
  const target = h.target || h.ledger.at(-1)
  const metrics = [
    fmt(h.stats.distance, 1) + ' m',
    target ? fmt(target.bottom != null ? target.bottom * 1000 : target.height) + ' mm' : '—',
    h.scale?.estimate ? fmt(h.scale.estimate, 1) + ' g' : '—',
    h.lifting && h.hand ? fmt(h.hand.sensed[0], 2) + ' N' : '—',
    h.moved + ' / ' + h.recovered,
    h.jobs + ' / ' + h.orders.length,
  ]
  metrics.forEach((t, i) => ($('metrics').children[i].lastChild.textContent = t))
  Array.from($('flow').children).forEach(
    (n, i) =>
      (n.className =
        h.result === 'ok' ? 'done' : h.result ? '' : h.step === i ? 'on' : h.step > i ? 'done' : ''),
  )
  write('view', h.frame.offline ? '信号中断' : '可见 ' + h.hits.length + ' 个轮廓')
  write('lens', h.frame.aux ? '辅助相机' : '头部相机')
  write('occlusion', '本帧自遮挡 ' + fmt((100 * h.frame.masked) / 256000, 1) + '%')
  if (saved !== h.frame) {
    frameTo($('camera'), h.frame, h.hits)
    saved = h.frame
  }
  write('checks', h.physics.world.timestep.toFixed(3) + ' s / 步 · 碰撞 ' + h.bump)
  write('count', h.jobs + ' / ' + h.orders.length)
  write('proofNote', '已通过 ' + h.stats.verify + ' 次 · 辅助视角通过 ' + h.stats.aux + ' 次')
  write('material', '视觉落点偏差 / mm')
  const key = [h.cursor, h.state, h.jobs, h.ledger.length, h.result].join('|')
  if (listKey === key) return
  listKey = key
  const list = $('list')
  list.replaceChildren()
  h.orders.forEach(([c, f, t], i) => {
    const label =
      i < h.jobs ? '已送达' : i === h.cursor - 1 ? (h.result === 'stop' ? '已停止' : '执行中') : '待执行'
    row(
      list,
      c,
      String(i + 1).padStart(2, '0') + '　' + names[c],
      stations[f].name + ' → ' + stations[t].name,
      label,
      i < h.jobs ? 'done' : i === h.cursor - 1 ? 'active' : '',
    )
  })
  if (h.cursor > 2) list.scrollTop = list.children[h.cursor - 2].offsetTop - list.children[0].offsetTop
  const ledger = $('ledger')
  ledger.replaceChildren()
  for (const q of h.ledger.slice(-12).reverse())
    row(
      ledger,
      q.color,
      names[q.color] + ' · ' + q.reason,
      q.to + ' · ' + fmt(q.at, 1) + ' s',
      fmt(q.visual, 2) + ' mm',
      'done',
    )
  $('events').replaceChildren()
  for (const e of h.events.slice(-32).reverse()) {
    const div = document.createElement('div'),
      b = document.createElement('b')
    b.textContent = fmt(e.time, 2) + ' s'
    div.append(b, e.text)
    $('events').append(div)
  }
  if (h.result)
    tip(
      h.result === 'ok'
        ? '已完成本次授权的全部任务。可导出记录，或重置后切换场景。'
        : '已锁定 · ' + h.state + '。重置后需要重新授权。',
    )
}
function reset() {
  rev++
  voice.cancel()
  h?.dispose()
  const mode = $('case').value
  $('seq').hidden = mode !== 'chain'
  $('repeat').hidden = !['patrol', 'soak'].includes(mode)
  document.querySelector('.controls').classList.toggle('single', !['chain', 'patrol', 'soak'].includes(mode))
  $('n').value = String(Math.max(1, Math.min(120, Math.floor(Number($('n').value) || 8))))
  h = new Mission(mode, Number($('n').value))
  if (mode === 'chain') h.orders = Array.from($('order').value, (i) => h.orders[Number(i)])
  h.onFrame = proof
  $('consent').checked = false
  $('proof').replaceChildren()
  listKey = lastProof = ''
  changed = true
  stamp = 0
  lastFrame = 0
  tip('本次授权包含临时移物及一次安全拾回。可说“小砾，授权执行任务”。按 Esc 急停。')
  show()
}
function run() {
  if (h.active || h.result) return
  if ($('consent').checked) {
    if (!service?.ready) return tip('请先在下方配置视觉模型，或取消勾选以离线运行。')
    if (h.orders.length > 6) return tip('联网任务上限为 6 帧，请减少趟数或使用离线模式。')
    h.remote = (f, q, signal) => api('', { image: jpeg(f), query: q }, signal)
  }
  h.start()
  rev++
  changed = true
  show()
  tip('任务已授权 · 橙色圆环为临时区，绿色圆环为收货区。按 Esc 急停。')
}
function stop() {
  voice.cancel()
  rev++
  if (!h.result) h.stop()
  changed = true
  show()
}
$('case').onchange = $('n').onchange = $('order').onchange = $('reset').onclick = reset
$('stop').onclick = stop
$('run').onclick = run
$('pause').onclick = () => {
  if (h.active) {
    h.paused = !h.paused
    changed = true
    show()
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop()
})
$('download').onclick = () => {
  const {
    mode,
    orders,
    state,
    time,
    stats,
    jobs,
    moved,
    drops,
    recovered,
    events,
    routes,
    ledger,
    tests,
    signals,
    result,
  } = h
  const payload = {
    version: 34,
    mode,
    orders,
    state,
    time,
    stats,
    jobs,
    moved,
    drops,
    recovered,
    events,
    routes,
    ledger,
    tests,
    signals,
    result,
  }
  const a = document.createElement('a')
  a.download = 'SIM34-' + mode + '.json'
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1200)
}
function frame(now) {
  if (h.active && !h.paused) {
    const count = Math.min(
      h.pending ? 4 : 320,
      Math.max(1, Math.round((Math.min(100, now - (stamp || now)) * Number($('speed').value)) / 5)),
    )
    for (let n = 0; n < count && h.active; n++) h.tick()
    if (!h.pending && !h.picking && h.time - lastFrame > 0.46 && ![3, 4].includes(h.step)) {
      h.snap()
      lastFrame = h.time
    }
    changed = true
  }
  stamp = now
  if (changed && (now - lastDraw > 42 || !h.active)) {
    draw(h, view)
    show()
    lastDraw = now
    changed = false
  }
  requestAnimationFrame(frame)
}
reset()
status()
requestAnimationFrame(frame)
