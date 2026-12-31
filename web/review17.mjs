import * as T from './vendor/three.module.min.js'
import { makeSoftware } from './software.mjs'
import { makeRobot, poseRobot } from './model.mjs'
import { mech as m } from './spec15.mjs'
import { dxf } from './plates15.mjs'
import { plates, hardware, parts, B, plateChecks, belt } from './spec17.mjs'
import { revision } from './model17.mjs'
import { stand } from './scene16.mjs'
import { pair, compare, suite, verdict, exportPairs } from './compare17.mjs'
import { description } from './report16.mjs'
import { cases, plan, clamp } from './power16.mjs'
const $ = (id) => document.getElementById(id)
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
scene.background = new T.Color(0xd5e5e9)
scene.add(new T.HemisphereLight(0xfffefe, 0xb5d1e0, 1.94))
const sun = new T.DirectionalLight(0xfff5e2, 2.25)
sun.position.set(3, 6, 3)
scene.add(sun)
const bot = makeRobot(scene, revision),
  canvas = $('robot'),
  viewport = $('viewport')
let renderer
try {
  const gl =
    !new URLSearchParams(location.search).has('cpu') &&
    canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true })
  if (!gl) throw Error()
  renderer = new T.WebGLRenderer({
    context: gl,
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  })
} catch {
  renderer = makeSoftware(canvas)
}
$('backend').textContent = renderer.software ? '软件 3D' : 'WebGL 2'
const grid = document.createElement('canvas')
grid.width = grid.height = 1536
const ctx = grid.getContext('2d')
ctx.fillStyle = '#d5e5e9'
ctx.fillRect(0, 0, 1536, 1536)
for (let k = 0; k < 61; k++) {
  const d = k * 25.6
  ctx.strokeStyle = k % 5 ? '#7b9ca329' : '#668b984a'
  ctx.beginPath()
  ctx.moveTo(d, 0)
  ctx.lineTo(d, 1536)
  ctx.moveTo(0, d)
  ctx.lineTo(1536, d)
  ctx.stroke()
}
ctx.translate(768, 768)
for (const r of [316, 336]) {
  ctx.strokeStyle = '#36958880'
  ctx.lineWidth = 2
  ctx.setLineDash(r === 316 ? [] : [5, 13])
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, 2 * Math.PI)
  ctx.stroke()
}
const gradient = ctx.createRadialGradient(0, 0, 50, 0, 0, 302)
gradient.addColorStop(0, '#163c5190')
gradient.addColorStop(1, '#163c5100')
ctx.fillStyle = gradient
ctx.fillRect(-320, -320, 640, 640)
const tex = new T.CanvasTexture(grid)
tex.colorSpace = T.SRGBColorSpace
const floor = new T.Mesh(new T.PlaneGeometry(3, 3), new T.MeshBasicMaterial({ map: tex }))
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.002
scene.add(floor)
const arms = [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0 }))
const r = {
  truth: { x: 0, y: 0, a: -Math.PI / 2 },
  physics: { roll: [0, 0], base: { translation: () => ({ y: m.hullY }) } },
  time: 0,
  pan: 0,
  tilt: 0,
  arms,
}

let az = 0.76,
  el = 0.32,
  zoom = 1,
  spin = false,
  dirty = true,
  solo = null
let step = 0,
  direction = 0,
  page = 'bench',
  playing = false,
  elapsed = 0,
  refresh = false
const round = (v) => Math.round(v * 1000),
  num = (v) => v.toFixed(2)
const toggle = (id, key, value) => {
  for (const e of $(id).querySelectorAll('button'))
    e.classList.toggle('on', e.dataset[key] === String(value))
}
function choice(id, key, fn) {
  $(id).onclick = (e) => {
    const val = e.target.dataset[key]
    if (val == null) return
    toggle(id, key, val)
    fn(val)
    dirty = true
  }
}
$('labels').onchange = () => (dirty = true)
function rotate(v) {
  spin = v
  $('spin').classList.toggle('on', v)
  dirty = true
}
$('spin').onclick = () => rotate(!spin)
$('reset').onclick = () => location.reload()
function scale(amount) {
  zoom = Math.min(3, Math.max(0.55, zoom * amount))
  dirty = true
}
$('plus').onclick = () => scale(1.18)
$('minus').onclick = () => scale(1 / 1.18)
canvas.onwheel = (e) => {
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.001))
}
let last
canvas.onpointerdown = (e) => {
  rotate(false)
  canvas.setPointerCapture(e.pointerId)
  last = [e.clientX, e.clientY]
}
canvas.onpointermove = (e) => {
  if (!last) return
  az -= (e.clientX - last[0]) * 0.009
  el = Math.max(0, Math.min(1.57, el + (e.clientY - last[1]) * 0.008))
  last = [e.clientX, e.clientY]
  toggle('views', 'view', '')
  dirty = true
}
canvas.onlostpointercapture = () => (last = null)
function draw() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!(w && h)) return
  const res = renderer.software ? Math.min(1.35, 1060 / w) : Math.min(1.7, devicePixelRatio)
  if (canvas.width !== Math.round(w * res) || canvas.height !== Math.round(h * res))
    renderer.setSize(Math.round(w * res), Math.round(h * res))
  poseRobot(bot, r)

  const explode = solo ? 0 : Math.min(1, (9 - step) / 2.4)
  for (const { g, key, offset } of bot.modules) {
    const k = units.findIndex((u) => u[0] === key)
    const f = solo ? 0 : clamp(1 + k - step, 0, 1)
    g.position.copy(offset).multiplyScalar(f * f * (3 - 2 * f))
    g.visible = !solo || solo === key
  }
  const focus = new T.Vector3(0, 0.32 + 0.167 * explode, 0.04)
  let span = Math.max(0.96 + explode * 0.54, ((1.06 + explode * 0.69) * h) / w)
  if (solo) {
    const b = new T.Box3()
    for (const { g } of bot.modules) if (g.visible) b.expandByObject(g, true)
    b.getCenter(focus)
    span = b.getSize(new T.Vector3()).length() * 1.32 * Math.max(1, h / w)
  }
  span /= zoom
  cam.left = -(cam.right = (span * w) / h / 2)
  cam.top = -(cam.bottom = -span / 2)
  cam.position.setFromSphericalCoords(4, Math.PI / 2 - el, az).add(focus)
  cam.lookAt(focus)
  cam.updateProjectionMatrix()
  floor.visible = !solo && !explode && el > 0.06
  renderer.render(scene, cam)
  const overlay = $('overlay'),
    labels = []
  if ($('labels').checked && !solo && zoom <= 1.35 && w >= 480) {
    const points = [
      ['laser', '水平雷达', 0, m.laserY, 0, -1],
      ['head', '视觉云台', 0.09, 0.54, 0.04, 1],
      ['arm', '机械臂', 0.24, 0.35, 0.035, 1],
      ['track', '履带轮组', 0.23, 0.08, 0.05, 1],
      ['power', '电池抽屉', -0.1, 0.09, 0.06, -1],
      ['controls', '控制板', -0.08, 0.2, 0.04, -1],
      ['gear', '肩减速座', 0.18, 0.382, 0, 1],
      ['skin', '前面板', -0.08, 0.321, 0.183, -1],
    ]
    const lastY = [46, 46],
      list = []
    for (const [key, title, x, y, z, dir] of points) {
      const g = bot.modules.find((v) => v.key === key).g
      if (!g.visible || (['controls', 'power'].includes(key) && !explode)) continue
      const p = new T.Vector3(x, y, z).add(g.position).project(cam)
      list.push({ title, x: ((1 + p.x) * w) / 2, y: ((1 - p.y) * h) / 2, dir })
    }
    for (const p of list.sort((a, b) => a.y - b.y)) {
      const dir = p.dir,
        i = dir > 0 ? 1 : 0
      const x = i ? w - 25 : 25,
        tx = x - dir * 72,
        y = Math.max(lastY[i] + 38, p.y - 20)
      if (y > h - 50 || p.x < 0 || p.x > w) continue
      lastY[i] = y
      labels.push(
        '<path d="M' +
          p.x +
          ' ' +
          p.y +
          ' L' +
          (tx - dir * 28) +
          ' ' +
          y +
          ' H' +
          tx +
          '" fill="none" stroke="#196965" stroke-width="1.2"/><circle cx="' +
          p.x +
          '" cy="' +
          p.y +
          '" r="4" stroke="white" stroke-width="1.5" fill="#00796c"/><rect x="' +
          (i ? tx : x) +
          '" y="' +
          (y - 14) +
          '" width="72" height="28" rx="6" fill="#153c47"/><text x="' +
          (x - dir * 36) +
          '" y="' +
          (y + 5) +
          '" text-anchor="middle" font-size="13" fill="#fff">' +
          p.title +
          '</text>',
      )
    }
  }
  overlay.innerHTML = labels.join('')
}
new ResizeObserver(() => (dirty = true)).observe(viewport)
let then = 0
function download(file, s, mime = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([s], { type: mime }))
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
$('list').innerHTML = parts
  .map(
    ([name, n, k, , , d]) =>
      '<tr><td>' + name + '</td><td>' + n + '</td><td>' + num(k) + '</td><td>' + d + '</td></tr>',
  )
  .join('')
$('bom').onclick = () =>
  download(
    'SIM17-质量预算.csv',
    '\ufeff组件,数量,单件kg,中心高m,前偏m,说明\r\n' + parts.map((a) => a.join(',')).join('\r\n'),
    'text/csv',
  )
$('plate').innerHTML = plates
  .map((p, i) => '<option value="' + i + '">' + p.id + '　' + p.name + '</option>')
  .join('')
$('plate').onchange = () => {
  const p = plates[+$('plate').value]
  $('plateView').setAttribute(
    'viewBox',
    [-p.w / 2 - 15, -p.h / 2 - 15, p.w + 30, p.h + 30].join(' '),
  )
  $('coords').innerHTML = table(
    ['#', '横', '纵', '直径', '槽长'],
    p.holes.map(([x, y, d, f = 0], i) => [i + 1, x, y, d, f || '—']),
  )
  const c = plateChecks(p)
  $('edge').textContent =
    '外缘最小净距 ' + num(c.edge) + ' mm　/　孔槽间最小净距 ' + num(c.web) + ' mm'
  $('plateView').innerHTML =
    '<rect x="' +
    -p.w / 2 +
    '" y="' +
    -p.h / 2 +
    '" width="' +
    p.w +
    '" height="' +
    p.h +
    '" fill="#3a6371" stroke="#9bdad1" stroke-width="2"/><path d="M0 -180v360 M-190 0h380" stroke="#8aa9b3" stroke-dasharray="5 5"/>' +
    p.holes
      .map(
        ([x, y, d, s = 0]) =>
          '<rect x="' +
          (x - (s + d) / 2) +
          '" y="' +
          (-y - d / 2) +
          '" width="' +
          (s + d) +
          '" height="' +
          d +
          '" rx="' +
          d / 2 +
          '" fill="#153543" stroke="#ffce85" stroke-width="1.5"/>',
      )
      .join('')
  $('plateNote').textContent =
    p.w +
    ' × ' +
    p.h +
    ' × ' +
    p.t +
    ' mm，' +
    p.holes.length +
    ' 处孔槽。中心原点，DXF 毫米制。仅为方案评审图。'
  $('drawing').onclick = () => download(p.id + '.dxf', dxf(p), 'application/dxf')
}
$('plate').onchange()
function table(headers, rows) {
  return (
    '<thead><tr>' +
    headers.map((x) => '<th>' + x + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + row.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
    '</tbody>'
  )
}
const headings = ['位置', '规格', '数量', '设计接口']
$('fix').innerHTML = table(headings, hardware)
$('hardware').onclick = () =>
  download(
    'XL650-B-紧固件.csv',
    '\ufeff' + [headings, ...hardware].map((a) => a.join(',')).join('\r\n'),
    'text/csv',
  )
const units = [
  [
    'frame',
    '框架与后驱',
    'B01 · B02 · B04',
    '校对上下立柱和电机轴线。后驱轴高 80 mm，轴心后移至 −165 mm。',
  ],
  ['track', '左右履带', 'B03 × 2', '前支点 +150 mm，导轮轴高 60 mm。张紧槽中心调节 ±4 mm。'],
  ['power', '电池抽屉', '低位前抽', '电池中心高 90 mm，前后偏置 −19 mm。抽屉沿机身前方取出。'],
  [
    'controls',
    '控制与配电',
    'B05 · 14 mm 托柱',
    '托板中心高 189 mm。三组孔位用于板卡转接，板边需预留线束空间。',
  ],
  [
    'gear',
    '肩部减速座',
    'B06 × 4',
    '每侧用两块轴承板夹持同步带轮。16 齿驱动 32 齿，中心距暂取 60 mm。',
  ],
  [
    'arm',
    '双梁机械臂',
    '300 g / 侧',
    '双侧 12 × 8 × 1 mm 空心梁，夹爪前伸 350 mm。驱动和腕部拉索需复核。',
  ],
  [
    'skin',
    '外壳与音频',
    '分件面板',
    '侧板上缘降低，为双支承肩座让位。前置状态灯和扬声器，后盖预留通风区。',
  ],
  ['head', '视觉云台', '双轴转动', '相机俯仰轴高 535 mm。检查镜头视场与肩部动作范围。'],
  [
    'laser',
    '雷达支架',
    '扫描面 636 mm',
    '顶部雷达独立于云台。平臂高度 650 mm，抬臂后另计上方净空。',
  ],
]
for (const u of bot.modules) {
  if (u.key === 'frame') u.offset.set(0, 0.086, 0)
  if (u.key === 'controls') u.offset.set(0, 0.13, 0.21)
  if (u.key === 'gear') u.offset.set(Math.sign(u.offset.x) * 0.16, 0.045, 0)
  if (u.key === 'arm') u.offset.set(Math.sign(u.offset.x) * 0.37, 0.145, 0.084)
}
$('groups').innerHTML = units
  .map(
    ([k, label, tag], i) =>
      '<button data-part="' +
      k +
      '"><span>0' +
      (i + 1) +
      '　' +
      label +
      '</span><small>' +
      tag +
      '</small></button>',
  )
  .join('')
function position(v, key = null, dir = 0) {
  step = clamp(v, 0, 9)
  solo = key
  direction = dir
  const focus = solo ?? units[Math.min(8, Math.floor(step))][0]
  toggle('groups', 'part', focus)
  $('progress').value = step
  $('count').textContent = solo ? '单件查看' : Math.floor(step) + ' / 9'
  $('info').textContent =
    solo || direction || step % 1
      ? units.find((x) => x[0] === focus)[3]
      : step === 9
        ? 'B 版已组装。点击上方分组单独查看，再次点击返回。'
        : '点击分组查看细节，拖动下方滑块拆装，或播放逐步装配。'
  $('go').textContent = direction ? '暂停' : '逐步装配'
  dirty = true
}
$('groups').onclick = (e) => {
  const key = e.target.closest('button')?.dataset.part
  if (key) {
    zoom = 1
    position(step, solo === key ? null : key)
  }
}
$('progress').oninput = (e) => position(+e.target.value)
$('whole').onclick = () => position(9)
$('split').onclick = () => position(0)
$('go').onclick = () => (direction ? position(step) : position(step >= 9 ? 0 : step, null, 1))
$('back').onclick = () => position(step <= 0 ? 9 : step, null, -1)
choice('views', 'view', (v) => {
  ;[az, el] = { iso: [0.76, 0.32], left: [Math.PI / 2, 0], front: [0, 0], top: [0, 1.569] }[v]
  rotate(false)
  zoom = 1
})
position(0)
poseRobot(bot, r)
const size = new T.Box3().setFromObject(bot.root, true).getSize(new T.Vector3())
$('strip').innerHTML = [
  ['平臂高度', round(size.y) + ' mm'],
  ['整机宽度', round(size.x) + ' mm'],
  ['前后全长', round(size.z) + ' mm'],
  ['纵向支承', '315 mm'],
  ['前段倾角', belt.approach.toFixed(1) + '°'],
  ['空载预算', num(B.fixed + (2 * B.arm) / 1000) + ' kg'],
]
  .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
  .join('')
$('changes').innerHTML = [
  [
    '01　越障底盘',
    '前方改为斜面履带，后驱轴后移 25 mm。履带中心线周长 ' +
      belt.length.toFixed(1) +
      ' mm，按每侧 56 节展示。',
  ],
  ['02　肩部传动', '双薄壁梁搭配 2∶1 同步带。单臂按 300 g 估算，高于 A 版原定的 180 g。'],
  [
    '03　低位布置',
    '电池中心降低 25 mm、后移 37 mm，电控托盘降低 28 mm。支承区前后分别延长 10、25 mm。',
  ],
]
  .map(([a, b]) => '<p><b>' + a + '</b><br>' + b + '</p>')
  .join('')
let scenes,
  runs,
  side = true,
  duration,
  list = []
$('cases').innerHTML = suite
  .map(([id, opt], i) => {
    const p = plan(id, opt)
    return (
      '<option value="' +
      i +
      '">' +
      String(i + 1).padStart(2, '0') +
      '　' +
      cases[id] +
      ' · ' +
      description(p).replace(' · 臂 180 g', '') +
      '</option>'
    )
  })
  .join('')
function play(on) {
  playing = on
  $('run').textContent = on ? '暂停' : '播放'
}
function load(i) {
  if (!scenes)
    scenes = ['before', 'after'].map((id, k) =>
      stand($(id), () => (refresh = true), k ? revision : null),
    )
  runs = pair(i)
  $('cases').value = i
  duration = Math.max(...runs.map((a) => a.seconds))
  elapsed = runs[0].p.id === 'step' ? Math.min(runs[0].seconds, duration * 0.55) : duration * 0.5
  play(false)
  orient()
  $('hintAB').textContent =
    '按相同仿真时间回放，先结束的一侧停在末帧。' +
    (duration > 120 ? '耐久回放压缩至约 12 秒。' : '') +
    '单臂预算 A ' +
    runs[0].p.arm +
    ' g、B ' +
    runs[1].p.arm +
    ' g。支承余量为全程最小值，驱动端峰值按各自结束前的数据计算。'
}
function orient() {
  scenes.forEach((s) => s.view(runs[0].p.id === 'grip' && side ? 'hand' : side ? 'side' : 'track'))
  $('side').textContent = side ? '立体' : '侧视'
  refresh = true
}
function replay() {
  for (const [i, a] of runs.entries()) {
    const r = a.rows.find((v) => v.t >= elapsed) ?? a.rows.at(-1)
    scenes[i].draw(a.p, r)
    const end = elapsed >= a.seconds
    $(i ? 'right' : 'left').innerHTML =
      '<b>' +
      verdict(a) +
      ' · ' +
      a.message +
      '</b>　' +
      (end ? '末帧' : r.phase) +
      '　' +
      num(r.t) +
      ' s<br>最小余量 ' +
      num(a.minGap) +
      ' mm　·　驱动端峰值 ' +
      num(a.maxTorque) +
      ' N·m'
  }
  $('clock').textContent = num(elapsed) + ' s'
  $('seek').value = (elapsed * 1000) / duration
}
$('side').onclick = () => {
  side = !side
  orient()
}
$('cases').onchange = (e) => load(+e.target.value)
$('run').onclick = () => {
  if (elapsed >= duration) elapsed = 0
  play(!playing)
}
$('seek').oninput = (e) => {
  play(false)
  elapsed = (duration * e.target.value) / 1000
  refresh = true
}
document.querySelectorAll('[data-page]').forEach(
  (button) =>
    (button.onclick = () => {
      page = button.dataset.page
      for (const key of ['bench', 'compare', 'details']) $(key).hidden = key !== page
      toggle('pages', 'page', page)
      play(false)
      direction = 0
      position(step, solo)
      rotate(false)
      if (page === 'compare') {
        if (!runs || !button.closest('#pages')) load(30)
        refresh = true
      }
      window.scrollTo(0, 0)
    }),
)
new ResizeObserver(() => (refresh = true)).observe($('before'))
function filter(f = '全部') {
  toggle('filters', 'filter', f)
  $('results').innerHTML = table(
    ['序号', '试验', '条件（按 A 版）', 'A 版', 'B 版', '对照', '操作'],
    list
      .filter((r) => f === '全部' || r.change === f)
      .map(({ index, a, b, change }) => [
        index + 1,
        a.name,
        a.label,
        a.result + ' · ' + a.message,
        b.result + ' · ' + b.message,
        change,
        '<button data-i="' + index + '">回放</button>',
      ]),
  )
}
$('filters').onclick = (e) => {
  if (e.target.dataset.filter) filter(e.target.dataset.filter)
}
$('results').onclick = (e) => {
  if (e.target.dataset.i) {
    load(+e.target.dataset.i)
    elapsed = 0
    play(true)
    window.scrollTo(0, 0)
  }
}
$('batch').onclick = async () => {
  play(false)
  list = []
  $('batch').disabled = $('out').disabled = true
  $('filters').hidden = true
  $('results').innerHTML = ''
  try {
    for (let i = 0; i < suite.length; i++) {
      list.push(compare(i))
      $('status').textContent = '计算中　' + (i + 1) + ' / ' + suite.length
      if (i % 2 === 0) await new Promise((r) => setTimeout(r, 0))
    }
    $('status').textContent = '已完成 93 组对照。动作完成、达到储备线或预期保护触发均算该项达标。'
    $('filters').innerHTML = ['全部', '改善', '退步', '均达标', '均未达标']
      .map(
        (k) =>
          '<button data-filter="' +
          k +
          '">' +
          k +
          ' ' +
          list.filter((v) => k === '全部' || v.change === k).length +
          '</button>',
      )
      .join('')
    $('filters').hidden = false
    filter()
    $('out').disabled = false
  } finally {
    $('batch').disabled = false
  }
}
$('out').onclick = () => download('XL650-AB.csv', exportPairs(list), 'text/csv')
function loop(t) {
  const delta = Math.min(140, t - then) / 1000
  if (page === 'bench') {
    if (spin) {
      az += delta * 0.55
      dirty = true
    }
    if (direction) {
      const v = step + direction * delta * 0.83
      position(v, null, v <= 0 || v >= 9 ? 0 : direction)
    }
    if (dirty) {
      draw()
      dirty = false
    }
  }
  if (page === 'compare' && runs) {
    if (playing) {
      elapsed = Math.min(duration, elapsed + delta * Math.max(1, duration / 12))
      if (elapsed >= duration) play(false)
      refresh = true
    }
    if (refresh) {
      replay()
      refresh = false
    }
  }
  then = t
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
