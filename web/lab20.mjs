import * as T from './vendor/three.module.min.js'
import { makeSoftware } from './software.mjs'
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
import { transform } from './model20.mjs'
import cad from './sim20/cad.mjs'
import b from './sim20/balance.mjs'
import results from './sim20/data.mjs'
import frame from './sim20/frame.mjs'
import air from './sim20/air.mjs'
import { transmission } from './profile20.mjs'
const group = new T.Group()
scene.add(group)
group.scale.setScalar(0.001)
let tab = 'cad',
  view = 'all',
  yaw,
  pitch,
  zoom,
  drag,
  span,
  target,
  dataRows
const palette = [
  '#173283',
  '#15549f',
  '#0875b3',
  '#0698b6',
  '#19ae98',
  '#58ba6d',
  '#b8ca55',
  '#f2cf55',
  '#f49a39',
  '#eb642d',
  '#cc3626',
  '#a71224',
]
const hues = ['#fc7c2c', '#127eeb', '#10b297', '#9735b5', '#d84b82', '#ffb11b', '#b64e19']
function geom(p, idx) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  if (idx) g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const stock = Object.fromEntries(Object.entries(cad.parts).map(([k, p]) => [k, geom(p.pos, p.idx)]))
const materials = new Map()
function show(g, color, flat = false) {
  const key = color + flat
  if (!materials.has(key))
    materials.set(
      key,
      new (flat ? T.MeshBasicMaterial : T.MeshStandardMaterial)({ color, side: T.DoubleSide }),
    )
  const mesh = new T.Mesh(g, materials.get(key))
  group.add(mesh)
  return mesh
}
function render() {
  const w = viewport.clientWidth,
    h = viewport.clientHeight
  if (!w || !h || !target) return
  const res = renderer.software ? 1 : Math.min(2, devicePixelRatio)
  if (canvas.width !== Math.floor(w * res) || canvas.height !== Math.floor(h * res))
    renderer.setSize(Math.floor(w * res), Math.floor(h * res), false)
  const y = (span / zoom / 2) * Math.max(1, h / w),
    x = (y * w) / h
  Object.assign(cam, { left: -x, right: x, bottom: -y, top: y })
  cam.position.setFromSphericalCoords(3, Math.PI / 2 - pitch, yaw).add(target)
  cam.lookAt(target)
  cam.updateProjectionMatrix()
  renderer.render(scene, cam)
}
function draw(reset = false) {
  for (const m of group.children)
    if (!Object.values(stock).includes(m.geometry)) m.geometry.dispose()
  group.clear()
  floor.visible = tab === 'cad' && view !== 'part'
  if (tab === 'fea') stress()
  else if (tab === 'cable') temperature()
  else assemble()
  const box = new T.Box3().setFromObject(group, true)
  target = box.getCenter(new T.Vector3())
  const size = box.getSize(new T.Vector3())
  span = Math.max(size.x, size.y, size.z) * 1.42
  if (floor.visible) {
    target.set(0, 0.32, 0.045)
    span = 0.93
  }
  if (reset) {
    yaw = tab === 'drive' ? 1.05 : tab === 'cable' ? 0 : 0.65
    pitch = tab === 'cable' ? 0 : 0.29
    zoom = tab === 'cable' ? 1.12 : 1
  }
  render()
}
function magnify(n) {
  zoom = Math.max(0.45, Math.min(8, zoom * n))
  render()
}
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY]
  canvas.setPointerCapture(e.pointerId)
}
canvas.onlostpointercapture = () => (drag = null)
canvas.onpointermove = (e) => {
  if (!drag) return
  yaw -= (e.clientX - drag[0]) * 0.009
  pitch = Math.max(-1.51, Math.min(1.51, pitch + (e.clientY - drag[1]) * 0.009))
  drag = [e.clientX, e.clientY]
  render()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  magnify(Math.exp(-e.deltaY * 0.001))
}
$('plus').onclick = () => magnify(1.24)
$('minus').onclick = () => magnify(0.8)
$('reset').onclick = () => draw(true)
new ResizeObserver(render).observe(viewport)
const num = (id) => Number($(id).value)
const slider = (id, name, min, max, v, unit, step = 1) =>
  '<label>' +
  name +
  '<output id="' +
  id +
  'V"></output><input id="' +
  id +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  v +
  '" data-unit="' +
  unit +
  '"></label>'
const select = (id, opts) =>
  '<select aria-label="选择对象" id="' +
  id +
  '">' +
  opts.map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('') +
  '</select>'
function info(items, note) {
  $('metrics').innerHTML = items
    .map(
      ([k, v, bad]) => '<div>' + k + '<b class="' + (bad ? 'fail' : '') + '">' + v + '</b></div>',
    )
    .join('')
  $('remark').innerHTML = note
}
function reportGrid(title, head, rows, note) {
  $('heading').textContent = title
  dataRows = [head, ...rows]
  $('data').innerHTML = table(head, rows)
  $('note').textContent = note
}
$('save').onclick = () =>
  download(
    'XL650-' + tab + '.csv',
    '\ufeff' + dataRows.map((r) => r.join(',')).join('\r\n'),
    'text/csv',
  )
const tabs = {
  cad: ['01　/　DESIGN', '轻量化设计', { all: '整机', inside: '内部', part: '分件' }],
  drive: ['02　/　ACTUATORS', '助力肩与夹爪', { arm: '单臂', jaw: '夹爪' }],
  fea: ['03　/　STRUCTURE', '整机空间梁有限元', { load: '截面受力', shift: '节点位移' }],
  cable: ['04　/　THERMAL', '电控舱温度切片', { bridge: '托板导热', bare: '原布置' }],
  road: ['05　/　TRIALS', '底盘与配送复测', { base: '底盘', nav: '导航', orders: '配送' }],
  cost: ['06　/　COST', '分阶段预算', { steps: '阶段', list: '明细' }],
}
function assemble() {
  const [a, s, w, pan, tilt] =
    tab === 'cad' && view !== 'part'
      ? results.sweep[num('pose') + 1].map(Number)
      : tab === 'drive'
        ? [num('angle'), num('stroke'), num('width'), 0, 0]
        : [0, 0, 128, 0, 0]
  const single = view === 'part'
  for (const e of cad.instances) {
    const { id, side, joint: j } = e
    if (single && id !== $('part').value) continue
    if (tab === 'drive' && !(side === 1 || (id.startsWith('S') && e.mat[3] > 0))) continue
    if (view === 'jaw' && !(j === 'hand' || j.startsWith('finger'))) continue
    if (view === 'inside' && /^[CH]/.test(id)) continue
    const p = cad.parts[id],
      hot = tab === 'cost' && view === 'list'
    const m = show(stock[id], hot ? (p.make ? '#5c858f' : '#ec9346') : '#' + p.color)
    if (single) break
    transform(m.matrix, e, a, s, w, pan, tilt)
    m.matrixAutoUpdate = false
  }
}
function shade(f) {
  return palette[Math.min(11, Math.max(0, Math.floor(f * 12)))]
}
function stress() {
  const c = frame.cases[num('case')],
    sc = num('mag'),
    u = view === 'shift'
  const points = frame.points.map(
    (p, i) => new T.Vector3(...p.map((x, j) => x + c.disp[i][j] * sc)),
  )
  const top = u ? c.maxu : c.peak
  for (const [i, j, name, s] of c.bars) {
    const a = points[i],
      b = points[j],
      d = b.clone().sub(a)
    const value = u ? Math.max(...[i, j].map((k) => Math.hypot(...c.disp[k]))) : s
    const m = show(new T.CylinderGeometry(6, 6, d.length(), 12), shade(value / top))
    m.position.copy(a).lerp(b, 0.5)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
  }
  points.forEach((p, i) =>
    show(
      new T.SphereGeometry(8, 10, 8),
      u ? shade(Math.hypot(...c.disp[i]) / top) : '#587684',
    ).position.copy(p),
  )
  $('legend').innerHTML = '0 <i></i>' + fmt(top) + (u ? ' mm' : ' MPa')
}
function selected() {
  return air.find(
    (q) =>
      q.row[3] === num('flow') &&
      q.row[1] === num('ambient') &&
      q.row[11] === Number(view === 'bridge'),
  )
}
function temperature() {
  const { field, row } = selected(),
    map = field.map((a) => a.map((b) => b[num('slice')]))
  const max = Math.max(...map.flat()),
    min = row[1],
    cell = 306 / map.length,
    h = 224 / map[0].length
  map.forEach((line, i) =>
    line.forEach((t, j) => {
      const tile = show(
        new T.BoxGeometry(cell * 0.995, h * 0.995, 4),
        shade((t - min) / (max - min)),
        true,
      )
      tile.position.set(cell * i, h * j, 0)
    }),
  )
  $('legend').innerHTML = min + ' °C <i></i>' + fmt(max, 1) + ' °C'
}
function sheet(title, k, note, rows) {
  const data = results[k]
  reportGrid(title, data[0], rows ?? data.slice(1), note)
}
function refresh(reset = false) {
  for (const s of document.querySelectorAll('#sliders input[type=range]'))
    $(s.id + 'V').textContent = s.value + ' ' + s.dataset.unit
  if (tab === 'cad') {
    if (view === 'part') {
      const k = $('part').value,
        p = cad.parts[k]
      info(
        [
          ['数量', cad.instances.filter((e) => e.id === k).length],
          ['规格 mm', p.size.map((x) => +x.toFixed(2)).join(' × ')],
          ['图号', k],
          ['状态', p.make ? '自制候选' : '接口包络'],
          ['净体积', fmt(p.vol / 1000) + ' cm³'],
        ],
        p.pocket
          ? '轮毂直径、轮缘厚度、腹板厚度分别为 ' + p.pocket.join(' / ') + ' mm。'
          : '切换图号查看单件。评审以 D20 的 STEP 和工序表为准。',
      )
    } else {
      const r = results.sweep[num('pose') + 1]
      info(
        [
          ['自制件', fmt(b.made) + ' kg'],
          ['同口径减重', fmt(results.oldMass - b.made) + ' kg'],
          ['整机估重', fmt(b.total[0]) + ' kg'],
          ['空载重心高度', fmt(b.total[2], 1) + ' mm'],
          ['最高点 / 指尖离地', fmt(+r[5], 1) + ' / ' + fmt(+r[6], 1) + ' mm'],
          [
            '标称及扫掠干涉',
            cad.hits.length + results.sweep.slice(1).reduce((v, a) => v + Number(a[8]), 0) + ' 对',
          ],
        ],
        '轮组双面车槽，纵梁保留孔座和腹板，盖板采用薄壁加筋。整机仍比 14 kg 目标重 ' +
          fmt(b.total[0] - 14) +
          ' kg。',
      )
    }
    sheet(
      '自制件质量 · 从重到轻',
      'mass',
      '按净体积与设计密度估算。外购件、线缆和装配预留另计。',
      results.mass.slice(1).sort((a, b) => b[4] - a[4]),
    )
  } else if (tab === 'drive') {
    const d = transmission(num('angle'), num('stroke') / 1000, num('grams'), num('mu'))
    info(
      [
        ['肩电机需求', fmt(d.required, 3) + ' N·m', d.required > 0.98],
        ['助力矩', fmt(d.spring) + ' N·m'],
        ['卷筒需求', fmt(d.drum * 1000, 1) + ' mN·m', d.drum > 0.0647],
        ['最小单指夹力', fmt(d.clamp) + ' N', d.clamp > 5],
        ['丝杠驱动需求', fmt(d.screw * 1000, 1) + ' mN·m'],
      ],
      '选用 4756 配 3∶1 同步带和助力卷簧。3044 驱动 2 倍率绳组与双向丝杠。卷簧曲线为目标值，未实测。',
    )
    sheet(
      '全行程校核 · 每 5° 摘录',
      'transmission',
      '按载荷系数 1.5 和肩电机 0.98 N·m 上限筛查。表中为固定试验矩阵。',
      results.transmission.slice(1).filter((v) => +v[1] % 5 === 0),
    )
  } else if (tab === 'fea') {
    const c = frame.cases[num('case')]
    info(
      [
        ['空间节点 / 梁单元', frame.points.length + ' / ' + c.bars.length],
        ['最大位移', fmt(c.maxu, 3) + ' mm'],
        ['控制截面', c.critical],
        ['截面指标', fmt(c.peak) + ' MPa'],
        ['最大支反力 Y', fmt(c.maxRy) + ' N'],
        ['平衡残差', c.residual.toExponential(1) + ' N'],
      ],
      '各节点有 6 个自由度。圆轴显示弯扭组合应力，矩形梁显示正应力上界。放大倍率只改变显示。未求解螺栓接触及孔边峰值。',
    )
    sheet('整机载荷组合', 'FE', '支重轴端限制三向平移，转角自由。单轮悬空工况释放左前支承。')
  } else if (tab === 'cable') {
    const r = selected().row
    info(
      [
        ['切片位置 Z', fmt(-153 + ((num('slice') + 0.5) * 306) / 24, 1) + ' mm'],
        ['舱内均温', fmt(r[4], 1) + ' °C'],
        ['75 °C 对应耗散',r[3] ? fmt((75-r[1])*r[2]/(r[9]-r[1]),1)+' W':'风量故障',r[9]>=75],
        ['驱动板热点', fmt(r[6], 1) + ' °C', r[6] >= 80],
        ['电源热点', fmt(r[7], 1) + ' °C', r[7] >= 80],
        ['主控热点', fmt(r[8], 1) + ' °C', r[8] >= 80],
      ],
      '截面显示空气温度。侧栏热点另计局部热阻，按温升线性折算耗散预算。80 °C 预警，75 °C 为设计目标。零风量只提示失效趋势。',
    )
    sheet(
      '三维通风热网络 · 精细网格',
      'thermal',
      '24 × 17 × 24 个控制体。未做风扇实测和湍流 CFD。',
      results.thermal.slice(1).filter((v) => v[0] === '24'),
    )
  } else if (tab === 'road') {
    const orders = results.D20配送汇总.slice(1),
      ok = orders.filter((r) => r[14].startsWith('配送完成'))
    const road = results.road.slice(1)
    info(
      [
        ['底盘试验与故障注入', road.length + ' 组'],
        [
          '正常通过 / 触发保护',
          road.filter((r) => r[2] === '通过').length +
            ' / ' +
            road.filter((r) => r[2] === '触发保护').length,
        ],
        ['边界未通过', road.filter((r) => r[2] === '未通过').length],
        ['授权导航', results.D20导航.length - 1 + ' 站'],
        ['配送完成 / 缺货', ok.length + ' / ' + (orders.length - ok.length)],
        ['最大落点误差', fmt(Math.max(...ok.map((x) => +x[13])), 2) + ' mm'],
      ],
      '0.28 m/s 下，硬地 6° 上坡通过，7° 超时。20 mm 门槛通过，30 mm 未通过。可从顶部进入 D20 全屋环境。',
    )
    const k = { base: 'road', nav: 'D20导航', orders: 'D20配送汇总' }[view]
    sheet(
      '软件试验记录',
      k,
      '失败和缺货记录均保留。配送运行使用平面接触和速度控制，独立底盘试验使用电机力矩与电流限制。',
    )
  } else {
    const sum = (i) => results.sums.reduce((a, r) => a + r[i], 0)
    const rate = num('extra')
    info(
      [
        ...results.sums.map(([n, l, h]) => [n, l + ' – ' + h + ' 元']),
        [
          '含预留总额',
          Math.ceil((sum(1) * (100 + rate)) / 100) +
            ' – ' +
            Math.ceil((sum(2) * (100 + rate)) / 100) +
            ' 元',
        ],
      ],
      '按单台估算，明细为人民币计划区间，未询价、未下单。台架的首台电机和驱动器将复用于底盘。',
    )
    sheet(
      '分阶段采购估算 · 未含预留',
      view === 'list' ? 'budget' : 'phases',
      '预留只计入侧栏总额。不含人工、返工、专用设备和运费税费。',
    )
  }
  draw(reset)
}
function switchView(t, v) {
  tab = t
  const [tag, title, opts] = tabs[t]
  view = v || Object.keys(opts)[0]
  $('tag').textContent = tag
  $('subject').textContent = title
  $('legend').hidden = !['fea', 'cable'].includes(tab)
  for (const el of $('versions').children) el.classList.toggle('on', el.dataset.tab === tab)
  $('views').innerHTML = Object.entries(opts)
    .map(
      ([k, n]) =>
        '<button data-view="' + k + '" class="' + (k === view ? 'on' : '') + '">' + n + '</button>',
    )
    .join('')
  const values = Object.fromEntries(
    [...$('sliders').querySelectorAll('select,input')].map((x) => [x.id, x.value]),
  )
  $('sliders').innerHTML =
    t === 'cad'
      ? view === 'part'
        ? select(
            'part',
            Object.entries(cad.parts).map(([k, p]) => [k, k + '　' + p.name]),
          )
        : slider('pose', '运动样本', 0, 121, 1, '/ 121')
      : t === 'drive'
        ? slider('angle', '抬肩角', 0, 65, 0, '°') +
          slider('stroke', '伸腕', 0, 218, 0, 'mm') +
          slider('width', '净开口', 66, 128, 100, 'mm') +
          slider('grams', '载荷', 0, 500, 250, 'g', 10) +
          slider('mu', '静摩擦系数', 0.2, 0.8, 0.45, '', 0.05)
        : t === 'fea'
          ? select(
              'case',
              frame.cases.map((c, i) => [i, c.label]),
            ) + slider('mag', '位移显示倍率', 0, 40, 12, '×')
          : t === 'cable'
            ? select('ambient', [
                [35, '常规　35 °C / 18 W'],
                [40, '高温高负载　40 °C / 26 W'],
              ]) +
              select(
                'flow',
                [6, 9, 4, 2, 0].map((v) => [v, '有效风量　' + v + ' CFM']),
              ) +
              slider('slice', '前后切片', 0, 23, 9, '/ 23')
            : t === 'cost'
              ? slider('extra', '额外预留', 0, 30, 10, '%', 5)
              : ''
  for (const [id, value] of Object.entries(values)) if ($(id)) $(id).value = value
  refresh(true)
}
$('sliders').oninput = (e) => {
  if (e.target.id === 'angle' && num('angle')) $('stroke').value = 0
  if (e.target.id === 'stroke' && num('stroke')) $('angle').value = 0
  refresh(e.target.id === 'part')
}
$('versions').onclick = (e) => {
  if (e.target.dataset.tab) switchView(e.target.dataset.tab)
}
$('views').onclick = (e) => {
  if (e.target.dataset.view) switchView(tab, e.target.dataset.view)
}
$('strip').innerHTML = [
  ['装配实体', cad.instances.length],
  ['自制件减重', fmt(100 * (1 - b.made / results.oldMass), 1) + '%'],
  ['运动样本', results.sweep.length - 1],
  ['载荷工况', frame.cases.length],
  ['热算例', results.thermal.length - 1],
  ['配送场景', results.D20配送汇总.length - 1],
]
  .map(([n, v]) => '<div>' + n + '<strong>' + v + '</strong></div>')
  .join('')
switchView('cad')
