import * as T from './vendor/three.module.min.js'
import { makeSoftware } from './software.mjs'
import { makeRobot, poseRobot } from './model.mjs'
import { mech as m, parts, dryMass } from './spec15.mjs'
import { plates, dxf } from './plates15.mjs'
import { assess } from './design15.mjs'
const $ = (id) => document.getElementById(id)
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
scene.background = new T.Color(0xd5e5e9)
scene.add(new T.HemisphereLight(0xfffefe, 0xb5d1e0, 1.94))
const sun = new T.DirectionalLight(0xfff5e2, 2.25)
sun.position.set(3, 6, 3)
scene.add(sun)
const bot = makeRobot(scene),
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
const units = [
  [
    'head',
    '头部云台',
    '俯仰与水平双轴',
    '镜头距俯仰轴 70 mm，光心随俯仰转动。水平 ±95°，俯仰 −45° 至 +35°。',
  ],
  ['laser', '雷达支架', '水平扫描', '后置悬臂固定雷达，扫描面高 636 mm，不随云台转动。'],
  ['arm', '双臂与夹爪', '独立升降', '肩轴高 382 mm，平放时夹心前伸 350 mm。三级腕部行程 218 mm。'],
  ['skin', '外壳与音频', '前后可拆', '分件打印外壳，前面板预留扬声器、状态灯，背面设散热口。'],
  ['controls', '控制与配电', '上层托盘', '预留控制板、双路驱动及独立降压模块，线束从后部引出。'],
  [
    'frame',
    '主框架',
    '板件与立柱',
    '承板高 171 mm，前后四根 2020 立柱承托肩梁。双侧电机位于后轴。',
  ],
  ['power', '动力电池', '低位抽屉', '电池包络 220 × 76 × 158 mm，目标 1.8 kg，位于两履带之间。'],
  [
    'track',
    '履带总成',
    '驱动与张紧',
    '后轮驱动、前轮导向，双下支重轮、单回程托轮。前轴张紧槽中心行程 8 mm。',
  ],
]
const arms = [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0 }))
const r = {
  truth: { x: 0, y: 0, a: -Math.PI / 2 },
  physics: { roll: [0, 0], base: { translation: () => ({ y: m.hullY }) } },
  time: 0,
  pan: 0,
  tilt: 0,
  arms,
}
const setup = { arms, side: 0, payload: 90, grade: 0, accel: 0.4, watts: 30 }
let hand = 0,
  explode = 0,
  az = 0.62,
  el = 0.32,
  zoom = 1,
  spin = false,
  demo = null,
  dirty = true,
  solo = null
const round = (v) => Math.round(v * 1000),
  num = (v) => v.toFixed(2)
const toggle = (id, key, value) => {
  for (const e of $(id).querySelectorAll('button'))
    e.classList.toggle('on', e.dataset[key] === String(value))
}
function range(parent, id, name, min, max, step, v, suffix, fn) {
  $(parent).insertAdjacentHTML(
    'beforeend',
    '<label class="control">' +
      name +
      '<output id="' +
      id +
      'Out"></output><input type="range" id="' +
      id +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      v +
      '"></label>',
  )
  const update = (v) => {
    $(id).value = v
    $(id + 'Out').textContent = $(id).value + ' ' + suffix
  }
  $(id).oninput = () => {
    stopDemo()
    update($(id).value)
    fn(+$(id).value)
    dirty = true
  }
  update(v)
  return update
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
const slider = range('explodeControl', 'explode', '分离距离', 0, 100, 1, 0, '%', (v) => {
  explode = v / 100
  toggle('modes', 'mode', v ? 'split' : 'solid')
})
for (const [key, name, note, desc] of units) {
  const div = document.createElement('div')
  div.className = 'treeRow'
  div.innerHTML =
    '<input id="show-' +
    key +
    '" type="checkbox" checked aria-label="显示' +
    name +
    '"><button id="only-' +
    key +
    '">' +
    name +
    '<span>' +
    note +
    '</span></button>'
  $('tree').append(div)
  $('show-' + key).onchange = () => {
    solo = null
    updateGroups()
    dirty = true
  }
  $('only-' + key).onclick = () => {
    solo = solo === key ? null : key
    if (solo) $('show-' + key).checked = true
    updateGroups()
    dirty = true
  }
}
function updateGroups() {
  for (const [key] of units) $('only-' + key).classList.toggle('on', key === solo)
  $('description').textContent = solo
    ? units.find((x) => x[0] === solo)[3] + ' 再点名称返回。'
    : '点击名称单独查看，勾选控制显隐。拆解和隐藏不改变整机计算。'
}
function mode(name) {
  solo = null
  explode = name === 'split' ? 0.85 : 0
  slider(100 * explode)
  zoom = 1
  for (const [key] of units) $('show-' + key).checked = name !== 'inside' || key !== 'skin'
  toggle('modes', 'mode', name)
  updateGroups()
}
choice('modes', 'mode', mode)
choice('tabs', 'panel', (id) => {
  stopDemo()
  for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id
  if (id !== 'parts') mode('solid')
})
choice('views', 'view', (v) => {
  ;[az, el] = { iso: [0.62, 0.32], front: [0, 0], left: [Math.PI / 2, 0], top: [0, Math.PI / 2] }[v]
  zoom = 1
  rotate(false)
})
const angle = range('armControls', 'lift', '肩部抬升', 0, m.lift, 1, 0, '°', (v) => {
  arms[hand].angle = v
  if (v) {
    arms[hand].slide = 0
    stroke(0)
  }
})
const stroke = range('armControls', 'slide', '腕部下探', 0, round(m.stroke), 1, 0, 'mm', (v) => {
  arms[hand].slide = v / 1000
  if (v) {
    arms[hand].angle = 0
    angle(0)
  }
})
const gap = range('armControls', 'gap', '两指净开口', 66, 128, 1, 128, 'mm', (v) => {
  arms[hand].gap = (v - 66) / 62
})
const pan = range('headControls', 'pan', '水平旋转', -m.pan, m.pan, 1, 0, '°', (v) => (r.pan = v))
const tilt = range('headControls', 'tilt', '俯仰', -m.down, m.up, 1, 0, '°', (v) => (r.tilt = v))
$('center').onclick = () => {
  stopDemo()
  pan(0)
  tilt(0)
  r.pan = r.tilt = 0
  dirty = true
}
function follow() {
  const a = arms[hand]
  angle(a.angle)
  stroke(round(a.slide))
  gap(Math.round(66 + 62 * a.gap))
}
choice('hands', 'hand', (v) => {
  stopDemo()
  hand = +v
  follow()
})
function stopDemo() {
  demo = null
  $('demo').textContent = '演示取放'
}
$('demo').onclick = () => {
  if (demo !== null) {
    stopDemo()
    return
  }
  demo = performance.now()
  $('demo').textContent = '暂停演示'
}
function preview(t) {
  const a = arms[hand]
  const segment = (start, d) => Math.min(1, Math.max(0, (t - start) / d))
  a.angle = 0
  a.slide = 0.189 * (segment(0, 1.4) - segment(2.3, 1.4) + segment(4.5, 1.4) - segment(6.7, 1.4))
  a.gap = 1 - (52 / 62) * (segment(1.4, 0.8) - segment(5.9, 0.8))
  follow()
  if (t >= 8.2) stopDemo()
}
for (const [key, label, max, step, unit] of [
  ['payload', '附加载荷', 600, 5, 'g'],
  ['grade', '上坡角度', 25, 1, '°'],
  ['accel', '向前加速度', 3, 0.1, 'm/s²'],
  ['watts', '平均电功率', 100, 1, 'W'],
])
  range(
    'loadControls',
    key,
    label,
    key === 'watts' ? 5 : 0,
    max,
    step,
    setup[key],
    unit,
    (v) => (setup[key] = v),
  )
$('side').onchange = () => {
  setup.side = +$('side').value
  dirty = true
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
  // Measure assembled geometry before applying display-only transforms.
  for (const { g } of bot.modules) g.position.set(0, 0, 0)
  const bounds = new T.Box3().setFromObject(bot.root, true),
    size = bounds.getSize(new T.Vector3())
  for (const { g, key, offset } of bot.modules) {
    g.visible = solo ? key === solo : $('show-' + key).checked
    if (!solo) g.position.copy(offset).multiplyScalar(explode)
  }
  const focus = new T.Vector3(0, 0.32 + 0.21 * explode, 0.04)
  let span = Math.max(0.98 + explode * 0.66, ((0.99 + explode * 0.68) * h) / w)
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
  const result = assess(setup),
    j = assess({ ...setup, side: hand })
  const { x, y, z, longitudinal, lateral, drive, peak, runtime, warnings } = result
  $('strip').innerHTML = [
    ['当前总高', round(bounds.max.y) + ' mm'],
    ['最大宽度', round(size.x) + ' mm'],
    ['前后全长', round(size.z) + ' mm'],
    ['轴间距', round(m.trackSpan) + ' mm'],
    ['履带中心距', round(m.track) + ' mm'],
    ['空载质量预算', num(dryMass) + ' kg'],
  ]
    .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
    .join('')
  $('numbers').innerHTML = [
    ['总质量', num(result.mass) + ' kg'],
    ['重心高度', round(y) + ' mm'],
    ['纵向余量', round(longitudinal) + ' mm'],
    ['横向余量', round(lateral) + ' mm'],
    ['单侧驱动需求', num(drive) + ' N·m'],
    ['肩部峰值', num(peak) + ' N·m'],
    ['附着系数需求', num(result.traction)],
    ['估算续航', Math.round(runtime) + ' min'],
  ]
    .map(([k, v]) => '<div>' + k + '<b>' + v + '</b></div>')
    .join('')
  $('status').className = 'note' + (warnings.length ? ' warn' : '')
  $('status').textContent =
    (warnings.join(' · ') || '支承余量为正，肩部未超仿真阈值') +
    '。重心左偏 ' +
    round(x) +
    ' mm，前偏 ' +
    round(z) +
    ' mm。驱动力矩待选型复核。'
  const high = bounds.max.y > m.height + 0.0001
  $('jointInfo').classList.toggle('warn', high)
  $('jointInfo').textContent =
    (high ? '注意，上举超出标称高度，当前总高 ' + round(bounds.max.y) + ' mm。' : '') +
    '夹心离地 ' +
    round(j.grip.y) +
    ' mm，前伸 ' +
    round(j.grip.z) +
    ' mm。伸腕时自动放平肩部，抬肩时收回腕部。此处为运动预览。'
  const overlay = $('overlay'),
    labels = []
  if ($('labels').checked && !solo && zoom <= 1.35 && w >= 480) {
    const points = [
      ['laser', '水平雷达', 0, m.laserY, 0, -1],
      ['head', '视觉云台', 0.09, 0.54, 0.04, 1],
      ['arm', '机械臂', 0.24, 0.35, 0.035, 1],
      ['track', '履带轮组', 0.23, 0.08, 0.05, 1],
      ['power', '电池抽屉', -0.1, 0.112, 0.1, -1],
      ['controls', '控制板', -0.08, 0.23, 0.04, -1],
      ['skin', '前面板', -0.08, 0.321, 0.183, -1],
    ]
    const lastY = [46, 46],
      list = []
    for (const [key, title, x, y, z, dir] of points) {
      const g = bot.modules.find((v) => v.key === key).g
      if (!g.visible || (['controls', 'power'].includes(key) && !explode && $('show-skin').checked))
        continue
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
function loop(t) {
  if (spin) {
    az += Math.min(80, t - then) * 0.00052
    dirty = true
  }
  if (demo !== null) {
    preview((t - demo) / 1000)
    dirty = true
  }
  if (dirty) {
    draw()
    dirty = false
  }
  then = t
  requestAnimationFrame(loop)
}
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
    'SIM15-质量预算.csv',
    '\ufeff组件,数量,单件kg,中心高m,前偏m,说明\r\n' + parts.map((a) => a.join(',')).join('\r\n'),
    'text/csv',
  )
$('report').onclick = () =>
  download(
    'SIM15-设计工况.json',
    JSON.stringify(
      {
        units: 'SI, angle degrees, payload grams, runtime minutes',
        spec: m,
        setup,
        result: assess(setup),
        pan: r.pan,
        tilt: r.tilt,
      },
      null,
      2,
    ),
  )
$('plate').innerHTML = plates
  .map((p, i) => '<option value="' + i + '">' + p.id + '　' + p.name + '</option>')
  .join('')
$('plate').onchange = () => {
  const p = plates[+$('plate').value]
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
requestAnimationFrame(loop)
