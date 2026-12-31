import { Trial } from './pick33.mjs'
import { cases } from './flat33.mjs'
import { palette, dist } from './sight33.mjs'
import { api, jpeg } from './open32.mjs'
import { view33 } from './render33.mjs'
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
const view = view33($('room'), $('backend'), () => (changed = true))
for (const [k, [name]] of Object.entries(cases)) $('case').add(new Option(name, k))
const remote = (frame, query, signal) => api('', { query, image: jpeg(frame) }, signal)
const voice = localVoice(
  () => ({ epoch: rev, busy: !!h.task }),
  (text) => {
    if (/^(小[砾丽力])?(停车|紧急停止|急停|停|停止)$/.test(text)) return stop()
    const m = text.match(/^小[砾丽力]授权(?:抓取|拿起|取出)(.{1,60})$/)
    if (!m) return tip('请说“小砾，授权抓取橙色方盒”')
    $('query').value = m[1]
    run()
  },
  '小砾，授权抓取橙色方盒',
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
function reset() {
  voice.cancel()
  rev++
  h?.dispose()
  const k = $('case').value
  h = new Trial(k)
  $('query').value = cases[k][1]
  $('consent').checked = false
  changed = true
  saved = null
  lastFrame = 0
  stamp = 0
  tip('可点选相机下方的物品，或说“小砾，授权抓取橙色方盒”。目标不唯一时请加上左右位置。')
  view.change(false)
  show()
}
function run() {
  if (h.result || h.task) return
  h.query = $('query').value.trim()
  if (!h.query) return tip('请先指定目标')
  if ($('consent').checked && !service?.ready) return tip('请先配置视觉模型，或取消联网授权后离线运行。')
  h.remote = $('consent').checked ? remote : null
  h.start()
  rev++
  changed = true
  tip('本次已授权 · ' + h.query + '　/　按 Esc 可立即停止')
}
function stop() {
  voice.cancel()
  rev++
  h.stop()
  changed = true
  tip('已停止并锁定，重置后需重新授权。')
}
$('case').onchange = reset
$('reset').onclick = reset
$('run').onclick = run
$('stop').onclick = stop
$('overview').onclick = () => view.change(false)
$('near').onclick = () => view.change(true)
$('move').onclick = () => {
  if (h.nudge()) tip('已向橙色物品施加 68 mm 位移，观察位置复核。')
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop()
})
$('download').onclick = () => {
  const {
    kind,
    query,
    state,
    time,
    events,
    history,
    material,
    path,
    trial,
    rise,
    calls,
    replans,
    samples,
    result,
  } = h
  const blob = new Blob(
    [
      JSON.stringify(
        {
          version: 33,
          kind,
          query,
          state,
          time,
          events,
          history,
          material,
          path,
          trial,
          rise,
          calls,
          replans,
          samples,
          result,
        },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  )
  const a = document.createElement('a')
  a.download = 'SIM33-' + h.kind + '.json'
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function image() {
  const c = $('camera').getContext('2d')
  c.putImageData(new ImageData(h.frame.rgba, 640, 400), 0, 0)
  c.font = 'bold 18px Microsoft YaHei'
  c.lineWidth = 3
  $('list').replaceChildren()
  for (const [i, o] of h.hits.entries()) {
    const [x, y, w, d] = o.rect
    const isTarget =
      h.target?.color === o.color &&
      dist(
        o,
        h.lifting
          ? { x: h.target.x - 0.3 * Math.cos(h.path.a), y: h.target.y - 0.3 * Math.sin(h.path.a) }
          : h.target,
      ) < 0.045
    const tint = isTarget ? '#ffdb7c' : '#8af8de'
    c.strokeStyle = tint
    c.strokeRect(x - 2, y - 2, w + 4, d + 4)
    c.fillStyle = '#123b40'
    c.fillRect(x - 2, Math.max(y - 27, 1), 29, 24)
    c.fillStyle = tint
    c.fillText(String(i + 1).padStart(2, '0'), x + 1, Math.max(y - 8, 20))
    const row = document.createElement('div')
    row.className = 'object' + (isTarget ? ' target' : '')
    row.style.setProperty('--clr', '#' + palette[o.color].toString(16).padStart(6, '0'))
    const match = h.hits.filter((t) => o.name === t.name)
    const name = (match.length === 2 ? (match[0] === o ? '左侧' : '右侧') : '') + o.name
    const nodes = ['b', 'i', 'span'].map((tag) => document.createElement(tag))
    nodes[0].textContent = String(i + 1).padStart(2, '0') + '　' + name
    nodes[1].textContent =
      isTarget && h.lifting
        ? '已提起'
        : o.above.length
          ? '上方有物'
          : o.below.length
            ? '堆叠上层'
            : !o.valid
              ? '轮廓不完整'
              : '可见'
    nodes[2].textContent = o.clipped ? '—' : fmt(o.bottom * 1000) + ' mm'
    row.append(...nodes)
    if (!h.task && !h.result) {
      row.setAttribute('role', 'button')
      row.tabIndex = 0
      row.onclick = () => {
        if (h.task || h.result) return
        $('query').value = name
        tip('目标已选中 · ' + name + '。点击授权取物开始。')
      }
      row.onkeydown = (e) => {
        if (e.key === 'Enter') row.click()
      }
    }
    $('list').append(row)
  }
  if (!h.hits.length) write('list', '本帧无有效深度轮廓')
  write('count', h.hits.length + ' 件')
}
function graph() {
  const c = $('graph').getContext('2d')
  c.clearRect(0, 0, 560, 164)
  c.font = '15px monospace'
  c.fillStyle = '#54716e'
  for (let n = 0; n < 3; n++) {
    c.fillText(n, 9, 148 - n * 62)
    c.fillRect(31, 142 - n * 62, 506, 0.6)
  }
  const s = h.samples
  if (!s.length) {
    c.fillText('等待双指建立接触', 196, 113)
    return
  }
  for (const [i, color] of [
    [3, '#c48137'],
    [1, '#2570b4'],
    [2, '#008678'],
  ]) {
    c.strokeStyle = color
    c.lineWidth = i === 1 ? 5 : 2
    c.setLineDash(i === 3 ? [6, 4] : [])
    c.beginPath()
    s.forEach((v, j) => c.lineTo(32 + (j * 504) / Math.max(s.length - 1, 1), 142 - v[i] * 62))
    c.stroke()
  }
  c.fillText('左 / 右指实线　 目标虚线　 ' + fmt(s.at(-1)[0] - s[0][0], 1) + ' s', 120, 161)
}
const labels = ['支承高度', '肩臂角度', '估计质量', '每指夹力', '试抬高度', '净提升']
for (const title of labels) {
  const div = document.createElement('div')
  div.append(title, document.createElement('strong'))
  $('metrics').append(div)
}
function show() {
  const busy = !!h.task && !h.result,
    lock = busy || !!h.result
  for (const id of ['query', 'run', 'consent', 'save', 'clear']) $(id).disabled = lock
  $('case').disabled = busy
  $('move').disabled =
    !busy ||
    !!h.motion ||
    h.grasping ||
    h.probing ||
    !['basic', 'move', 'soft', 'fragile', 'same'].includes(h.kind)
  if (h.result) $('consent').checked = false
  write('time', fmt(h.time, 1) + ' s')
  write('mode', h.remote ? '联网复核 · ' + h.calls + ' / 6' : '离线 · 仅仿真')
  write('status', h.state)
  $('status').className = h.result === 'ok' ? 'ok' : h.result ? 'bad' : ''
  write('material', h.material?.label || '等待接触')
  write('checks', h.views + ' 个观察位　/　重新定位 ' + h.replans + ' 次')
  write('view', '水平 ' + fmt(h.pan) + '°　俯仰 ' + fmt(h.tilt) + '°')
  Array.from($('flow').children).forEach(
    (node, i) =>
      (node.className =
        h.result === 'ok' ? 'done' : h.result ? '' : h.step === i ? 'on' : h.step > i ? 'done' : ''),
  )
  const values = [
    [h.target?.bottom * 1000, 0, ' mm'],
    [h.arms[h.arm || 0].angle, 1, '°'],
    [h.scale?.estimate, 1, ' g'],
    [h.hand?.sensed[0], 2, ' N'],
    [h.trial * 1000, 2, ' mm'],
    [h.rise * 1000, 1, ' mm'],
  ]
  values.forEach(
    ([n, k, u], i) =>
      ($('metrics').children[i].lastChild.textContent = Number.isFinite(n) ? fmt(n, k) + u : '—'),
  )
  if (saved !== h.frame) {
    image()
    saved = h.frame
  }
  graph()
  const list = $('events')
  list.replaceChildren()
  if (!h.events.length)
    list.textContent = '等待授权 · 初始视角已采集。可从遮挡场景开始，观察机器人换位寻找目标。'
  for (const e of h.events.slice().reverse()) {
    const row = document.createElement('div'),
      b = document.createElement('b')
    b.textContent = fmt(e.time, 2) + ' s'
    row.append(b, e.text)
    list.append(row)
  }
}
function frame(now) {
  const busy = h.task && !h.result
  if (busy) {
    const count = Math.min(
      h.pending ? 8 : 90,
      Math.max(1, Math.round((Math.min(120, now - (stamp || now)) * Number($('speed').value)) / 5)),
    )
    for (let n = 0; n < count && !h.result; n++) h.tick()
    if (h.time - lastFrame > 0.26 && !h.result) {
      h.snap()
      lastFrame = h.time
    }
    changed = true
  }
  stamp = now
  if (changed && (now - lastDraw > 45 || !busy || h.result)) {
    view.render(h)
    show()
    lastDraw = now
    changed = false
  }
  requestAnimationFrame(frame)
}
reset()
status()
requestAnimationFrame(frame)
