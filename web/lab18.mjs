import * as T from './vendor/three.module.min.js'
import { makeSoftware } from './software.mjs'
import { makeRobot, poseRobot } from './model.mjs'
import { profiles } from './profile18.mjs'
import { standard, assess, base, light, models, material } from './structure18.mjs'
import { pose18, clearanceProbe, scenarios } from './sweep18.mjs'
import reports from './data18.mjs'
import { csv } from './report16.mjs'
import { dxf } from './plates15.mjs'
const $ = (id) => document.getElementById(id)
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
scene.background = new T.Color(0xd5e5e9)
scene.add(new T.HemisphereLight(0xfffefe, 0xb5d1e0, 1.94))
const sun = new T.DirectionalLight(0xfff5e2, 2.25)
sun.position.set(3, 6, 3)
scene.add(sun)
const canvas = $('robot'),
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
function download(file, s, mime = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([s], { type: mime }))
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
const fmt = (n, d = 2) => n.toFixed(d)
const table = (headers, rows) =>
  '<thead><tr>' +
  headers.map((x) => '<th>' + x + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
  '</tbody>'
const init = { ...standard, pan: 0, tilt: 0, gap: 1 },
  p = { ...init }
const names = {
  armTrack: '双臂与履带',
  armCover: '双臂与机壳',
  armHead: '双臂与云台',
  headLaser: '云台与雷达架',
  headCover: '云台与机壳',
  floor: '夹爪离地',
  height: '整机高度上界',
}
const params = [
  ['grams', '单臂负载', 0, 800, 5, 'g'],
  ['load', '载荷系数', 1, 4, 0.1, '×'],
  ['angle', '双肩抬升', 0, 65, 1, '°'],
  ['slide', '腕部下探', 0, 218, 1, 'mm'],
  ['pan', '头部水平', -95, 95, 1, '°'],
  ['tilt', '头部俯仰', -45, 35, 1, '°'],
]
let id,
  bot,
  nodes,
  model,
  result,
  probe,
  last,
  zoom = 1,
  az = 0.86,
  el = 0.32,
  view = 'heat',
  isolated = null,
  plate = 0,
  tab = 'forces',
  summary = null
const cache = {},
  paint = new Map()
function color(c) {
  if (!paint.has(c)) paint.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.58 }))
  return paint.get(c)
}
const ratio = (r) => Math.max(material.limit / r.factor, r.limit ? r.deflection / r.limit : 0)
const tone = (r) =>
  color(!r.pass ? 0xe34c37 : ratio(r) > 0.8 ? 0xf5ac34 : ratio(r) > 0.45 ? 0x0bb29c : 0x2683b0)
const badge = (ok, yes = '满足', no = '超限') =>
  '<span class="' + (ok ? 'pass' : 'fail') + '">' + (ok ? yes : no) + '</span>'
const mark = (key, val) =>
  document
    .querySelectorAll('[data-' + key + ']')
    .forEach((b) => b.classList.toggle('on', b.dataset[key] === val))
function events(key, fn) {
  document
    .querySelectorAll('[data-' + key + ']')
    .forEach((b) => (b.onclick = () => fn(b.dataset[key])))
}
function draw() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h || !bot) return
  const res = renderer.software ? Math.min(1.4, 1100 / w) : Math.min(1.6, devicePixelRatio)
  if (canvas.width !== Math.round(w * res) || canvas.height !== Math.round(h * res))
    renderer.setSize(Math.round(w * res), Math.round(h * res))
  const isPlate = view === 'plate' && !isolated,
    heat = view === 'heat' && !isolated
  const focus = new T.Vector3(0, 0.323, 0.044)
  let span = Math.max(0.9, (1.07 * h) / w)
  poseRobot(bot, pose18(isolated ? {} : p))
  bot.root.updateMatrixWorld(true)
  const bounds = new T.Box3()
  for (const [i, n] of nodes.entries()) {
    const { o, key, original, index } = n
    o.material = original
    o.visible = true
    if (isolated) {
      o.visible = i === isolated[0] || i === isolated[1]
      if (o.visible) {
        o.material = color(i === isolated[0] ? 0xe0502b : 0x148d96)
        bounds.expandByObject(o, true)
      }
    } else if (isPlate) {
      o.visible = index === plate
      if (o.visible) {
        bounds.expandByObject(o, true)
        o.material = tone(result.sheets[plate])
      }
    } else if (view === 'open') o.visible = key !== 'skin'
    else if (heat) {
      if (index >= 0) o.material = tone(result.sheets[index])
      else if (key === 'arm') o.material = tone(result.arm)
      else if (key === 'gear') o.material = tone(result.joints[0])
      else if (
        key === 'track' &&
        o.geometry.parameters?.radiusTop &&
        o.geometry.parameters.radiusTop <= 0.02
      )
        o.material = tone(result.joints[1])
      else if (key === 'skin') o.visible = false
      else if (!['head', 'laser', 'track'].includes(key)) o.material = color(0x849da6)
    }
  }
  if (isolated || isPlate) {
    bounds.getCenter(focus)
    span = bounds.getSize(new T.Vector3()).length() * 1.28 * Math.max(1, h / w)
  }
  span /= zoom
  cam.left = -(cam.right = (span * w) / h / 2)
  cam.top = -(cam.bottom = -span / 2)
  cam.position.setFromSphericalCoords(4, Math.PI / 2 - el, az).add(focus)
  cam.lookAt(focus)
  cam.updateProjectionMatrix()
  floor.visible = !isPlate && !isolated
  $('legend').hidden = !(heat || isPlate)
  $('caption').textContent = isolated
    ? '静态交叠　#' + isolated[0] + ' × #' + isolated[1]
    : isPlate
      ? model.sheets[plate].id + '　' + model.sheets[plate].name
      : '拖动旋转　·　滚轮缩放'
  renderer.render(scene, cam)
}
function camera() {
  az = 0.86
  el = 0.32
  zoom = 1
  if (view === 'plate' && !isolated) {
    az = [2, 5].includes(plate) ? 1.52 : 0
    el = [2, 5].includes(plate) ? 0.14 : 1.35
  }
  draw()
}
canvas.onpointerdown = (e) => {
  last = [e.clientX, e.clientY]
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!last) return
  az -= (e.clientX - last[0]) * 0.01
  el = Math.max(-1.56, Math.min(1.56, el + (e.clientY - last[1]) * 0.01))
  last = [e.clientX, e.clientY]
  draw()
}
canvas.onlostpointercapture = () => (last = null)
function scale(v) {
  zoom = Math.min(4, Math.max(0.55, v * zoom))
  draw()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.001))
}
$('plus').onclick = () => scale(1.2)
$('minus').onclick = () => scale(1 / 1.2)
$('reset').onclick = camera
function mode(v) {
  view = v
  isolated = null
  mark('view', v)
  camera()
}
function show(t) {
  tab = t
  mark('tab', t)
  for (const key of ['forces', 'clearance', 'weight', 'missions']) $(key).hidden = t !== key
  if (isolated) mode('heat')
}
events('tab', show)
events('view', (v) => {
  mode(v)
  if (v === 'plate') show('weight')
})
function update() {
  isolated = null
  for (const [key, , , , , unit] of params) {
    $(key).value = p[key]
    $(key + 'Out').textContent = p[key] + ' ' + unit
  }
  result = assess(model, p)
  const a = result.arm,
    gaps = probe(p),
    bad = result.all.filter((r) => !r.pass).map((r) => r.name)
  if (a.drive > 1.25) bad.push('肩驱动越限')
  else if(a.drive>1.25*.95)bad.push('肩驱动余量不足 5%')
  if (gaps.floor < 3) bad.push('夹指近地')
  if (gaps.height > 650.1) bad.push('超出 650 mm 限高')
  $('result').className = 'note' + (bad.length ? ' warn' : '')
  $('result').textContent =
    (bad.length ? '关注　' + bad.join('、') : '当前截面与驱动端均满足筛查值') +
    '。肩驱动 ' +
    fmt(a.drive, 3) +
    ' / 1.25 N·m。'
  $('strip').innerHTML = [
    ['复算空载', fmt(model.mass) + ' kg'],
    ['臂端挠度', fmt(a.deflection) + ' mm'],
    ['支重轴屈服比', fmt(result.joints[1].factor)],
    ['主板挠度', fmt(result.sheets[0].deflection) + ' mm'],
    ['夹指离地', fmt(gaps.floor, 1) + ' mm'],
    ['高度上界', fmt(gaps.height, 1) + ' mm'],
  ]
    .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
    .join('')
  $('strength').innerHTML = table(
    ['构件', '应力 MPa', '屈服比 ≥ 2', '挠度 / 限值 mm', '判定'],
    result.all.map((r) => [
      r.name,
      fmt(r.stress),
      fmt(r.factor),
      r.limit ? fmt(r.deflection, 3) + ' / ' + r.limit : '—',
      badge(r.pass),
    ]),
  )
  $('reactions').textContent =
    '肩关节力矩 ' +
    fmt(a.moment / 1000) +
    ' N·m，带轮有效拉力差 ' +
    fmt(result.belt) +
    ' N，肩外轴承估算反力 ' +
    fmt(result.R) +
    ' N。图中左右臂采用同一试算载荷，整机只计单臂持物。轴承额定寿命未校核。'
  $('gaps').innerHTML = table(
    ['检查项', '当前 mm', '扫描极值 mm', '复现'],
    Object.entries(names).map(([key, name]) => {
      const v = summary?.[key],
        print = (x) => (x >= 30 && !['height', 'floor'].includes(key) ? '≥30' : fmt(x))
      return [
        name,
        print(gaps[key]),
        v ? print(v[key]) : '—',
        v ? '<button data-sample="' + key + '">定位姿态</button>' : '—',
      ]
    }),
  )
  draw()
}
$('gaps').onclick = (e) => {
  const k = e.target.dataset.sample
  if (k) {
    const { angle, slide, pan, tilt, gap } = summary[k]
    Object.assign(p, { angle, slide, pan, tilt, gap })
    mode('whole')
    update()
    $('viewport').scrollIntoView({ block: 'center' })
  }
}
$('sliders').innerHTML = params
  .map(
    ([key, title, min, max, step]) =>
      '<label>' +
      title +
      '<output id="' +
      key +
      'Out"></output><input id="' +
      key +
      '" type="range" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '"></label>',
  )
  .join('')
for (const [key] of params)
  $(key).oninput = (e) => {
    p[key] = +e.target.value
    if (key === 'angle') p.slide = 0
    if (key === 'slide') p.angle = 0
    update()
  }
function preset(o) {
  Object.assign(p, init, o)
  mode('heat')
  update()
}
events('p', (v) =>
  preset(
    {
      cup: { grams: 75, slide: 189, gap: 10 / 62 },
      box: { grams: 90, slide: 218, gap: 2 / 62 },
      raise: { angle: 65 },
      impact: { load: 3 },
    }[v],
  ),
)
$('default').onclick = () => preset({})
$('scan').onclick = async () => {
  show('clearance')
  const version = id,
    steps = scenarios(),
    out = {},
    read = probe
  $('scan').disabled = true
  try {
    for (let i = 0; i < steps.length; i++) {
      if (version !== id) return
      const row = { ...steps[i], ...read(steps[i]) }
      for (const k in names)
        if (!out[k] || (k === 'height' ? row[k] > out[k][k] : row[k] < out[k][k])) out[k] = row
      if (i % 60 === 0) {
        $('scanStatus').textContent = '正在计算 ' + i + ' / ' + steps.length
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    summary = out
    $('scanStatus').textContent =
      steps.length +
      ' 个组合完成。高度取最大值，其余取最小值。≥30 表示已超出 30 mm 查询范围。可定位到极值姿态。'
    update()
  } finally {
    $('scan').disabled = false
  }
}
$('save').onclick = () =>
  download(
    id + '-结构校核.csv',
    csv(
      result.all.map((r) => ({
        ...p,
        ...r,
        pass: r.pass ? '满足' : '排除',
        drive: result.arm.drive,
      })),
      {
        name: '构件',
        grams: '负载g',
        load: '载荷系数',
        angle: '肩角deg',
        slide: '下探mm',
        stress: '应力MPa',
        factor: '屈服比',
        deflection: '挠度mm',
        limit: '挠度限值mm',
        pass: '截面判定',
        drive: '肩驱动Nm',
      },
    ),
    'text/csv',
  )
function select(k) {
  id = k
  model = models[k]
  mark('id', id)
  summary = null
  isolated = null
  const profile = profiles[k],
    data = reports[k]
  for (const [n, href] of [
    ['home', 'home13.html'],
    ['delivery', 'dispatch14.html'],
  ])
    $(n).href = href + '?design=' + id + (location.search.includes('cpu') ? '&cpu=1' : '')
  if (bot) bot.root.visible = false
  if (!cache[k]) {
    const b = makeRobot(scene, profile.geometry),
      list = []
    for (const { g, key } of b.modules)
      g.traverse((o) => {
        if (o.isMesh)
          list.push({
            o,
            key,
            group: g.name,
            original: o.material,
            index: model.sheets.findIndex((p) => p.id === o.name),
          })
      })
    cache[k] = { bot: b, nodes: list, probe: clearanceProbe(b) }
  }
  ;({ bot, nodes, probe } = cache[k])
  bot.root.visible = true
  const across = data.pairs.filter((x) => x[3]).length
  $('cad').textContent =
    profile.label +
    '共 ' +
    nodes.length +
    ' 个实体。跨组交叠 ' +
    across +
    ' 对，组内交叠 ' +
    (data.pairs.length - across) +
    ' 对。组内仍含实心示意件与嵌套层，需逐一判断。'
  $('pair').innerHTML = data.pairs
    .map(
      ([i, j, v, c], n) =>
        '<option value="' +
        n +
        '">' +
        (c ? '跨组' : '组内') +
        '　' +
        nodes[i].group +
        ' #' +
        i +
        ' × ' +
        nodes[j].group +
        ' #' +
        j +
        '　' +
        fmt(v, 1) +
        ' mm³</option>',
    )
    .join('')
  $('scanStatus').textContent = '运行姿态扫描，核对双臂、夹爪、头部和雷达架的运动净距。'
  $('reduction').textContent =
    '复算 B 版 ' +
    fmt(base.mass, 3) +
    ' kg → 轻量版 ' +
    fmt(light.mass, 3) +
    ' kg，减少 ' +
    fmt((base.mass - light.mass) * 1000, 0) +
    ' g（' +
    fmt(100 * (1 - light.mass / base.mass), 1) +
    '%）。原 12.44 kg 为旧分组预算，不参与差值。'
  $('budget').innerHTML = table(
    ['当前板件', 'B 单件 g', '轻量单件 g', '净边 mm', '当前选择'],
    model.sheets.map((v, i) => [
      v.id + ' ' + v.name,
      fmt(base.data[i].kg * 1000, 1),
      fmt(light.data[i].kg * 1000, 1),
      fmt(Math.min(model.data[i].edge, model.data[i].web)),
      '<button data-sheet="' + i + '">查看 ' + v.id + '</button>',
    ]),
  )
  $('navtable').innerHTML = table(
    ['目的地', '时长 s', '停车偏差 mm', '外廓余量 mm', '接触次数'],
    data.nav,
  )
  $('jobtable').innerHTML = table(
    ['布局', '口令', '复核 %', '提升 mm', '绕行', '接触', '偏差 mm', '结果'],
    data.jobs.map((r) => [r[0], r[1], r[5] || '—', r[7], r[10], r[12], r[13] || '—', r[14]]),
  )
  update()
  camera()
}
$('budget').onclick = (e) => {
  if (e.target.dataset.sheet != null) {
    plate = +e.target.dataset.sheet
    mode('plate')
    $('viewport').scrollIntoView({ block: 'center' })
  }
}
$('dxf').onclick = () =>
  download(model.sheets[plate].id + '.dxf', dxf(model.sheets[plate]), 'application/dxf')
$('isolate').onclick = () => {
  isolated = reports[id].pairs[+$('pair').value]
  camera()
  $('viewport').scrollIntoView({ block: 'center' })
}
$('restore').onclick = () => mode('whole')
$('report').onclick = () =>
  download(
    id + '-交叠.csv',
    csv(
      reports[id].pairs.map(([i, j, v, c]) => ({
        i,
        j,
        a: nodes[i].group,
        b: nodes[j].group,
        v,
        c: c ? '跨组' : '组内',
      })),
      { i: '索引1', a: '组1', j: '索引2', b: '组2', v: '公共体积mm3', c: '范围' },
    ),
    'text/csv',
  )
events('id', select)
show(tab)
mark('view', view)
select(new URLSearchParams(location.search).get('design') === 'B' ? 'B' : 'L')
new ResizeObserver(draw).observe(viewport)
