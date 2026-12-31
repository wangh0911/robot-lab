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
import audit from './sim19/audit.mjs'
import cad from './sim19/assembly.mjs'
import sweep from './sim19/sweep.mjs'
import cables from './sim19/harness.mjs'
import results from './sim19/results.mjs'
import A01 from './sim19/A01.mjs'
import G01 from './sim19/G01.mjs'
import T06 from './sim19/T06.mjs'
import { drive, fits, thermal } from './engineering19.mjs'
const subtotal = audit.mass.reduce((n, r) => n + Number(r[4]), 0)
const samples = { A01, G01, T06 },
  group = new T.Group()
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
function spin(m, a, y) {
  const t = new T.Matrix4()
  return m
    .premultiply(t.makeTranslation(0, -y, 0))
    .premultiply(t.makeRotationX((-a * Math.PI) / 180))
    .premultiply(t.makeTranslation(0, y, 0))
}
function assemble() {
  const [a, s, width, pan, tilt] =
    tab === 'cad' && view !== 'part'
      ? sweep[num('pose')]
      : tab === 'drive'
        ? [num('angle'), num('stroke'), num('gap'), 0, 0]
        : [0, 0, 128, 0, 0]
  for (const { id, mat, side, joint: j } of cad.instances) {
    const single = view === 'part',
      wire = tab === 'cable'
    if (view === 'mass' && !cad.parts[id].make) continue
    if (single && id !== $('part').value) continue
    if (view === 'in' && /^[CH]/.test(id)) continue
    if (tab === 'drive' && !(side === 1 || (id.startsWith('S') && mat[3] > 0))) continue
    if (view === 'jaw' && !['hand', 'finger1', 'finger-1'].includes(j)) continue
    if (
      wire &&
      (!/^[EPSC]/.test(id) ||
        (id.startsWith('C') && id !== 'C05') ||
        (id.startsWith('S') && id !== 'S08') ||
        id === 'P08' ||
        id === 'P09' ||
        id === 'P07' ||
        id === 'P04' ||
        (view === 'lines' && !['E02', 'E03', 'E04', 'S08', 'C05'].includes(id)))
    )
      continue
    const kg = Number(audit.mass.find((r) => r[0] === id)?.[4])
    const mesh = show(
      stock[id],
      view === 'mass'
        ? kg >= 2
          ? '#ee6435'
          : kg >= 1
            ? '#e9a437'
            : '#619596'
        : wire
          ? '#8199a3'
          : '#' + cad.parts[id].color,
    )
    if (single) break
    const m = mesh.matrix.set(...mat, 0, 0, 0, 1)
    mesh.matrixAutoUpdate = false
    if (j === 'head' || j === 'yaw') {
      if (j === 'head') spin(m, tilt, 535)
      m.premultiply(new T.Matrix4().makeRotationY((pan * Math.PI) / 180))
    } else if (j !== 'fixed') {
      const x = j.startsWith('finger') ? (Number(j.slice(6)) * (width - 128)) / 2 : 0
      const y = j.startsWith('stage')
        ? (-s * Number(j.at(-1))) / 3
        : j === 'hand' || j.startsWith('finger')
          ? -s
          : 0
      m.premultiply(new T.Matrix4().makeTranslation(x, y, 0))
      spin(m, a, 382)
    }
  }
  if (tab === 'cable')
    cables.forEach(({ key, path, d }, i) => {
      if ($('wire').value && key !== $('wire').value) return
      const route = new T.CatmullRomCurve3(path.map((x) => new T.Vector3(...x)))
      show(new T.TubeGeometry(route, 180, d / 2, 8, false), hues[i])
    })
}
function stress() {
  const f = samples[view],
    r = results.filter((x) => x[0] === view).at(-1),
    scale = num('mag'),
    bc = $('bc').checked
  const points = f.pos.map((v, i) => v + scale * f.u[i])
  const buckets = {}
  f.vm.forEach((v, n) => {
    const color =
      bc && f.fix[n]
        ? '#cc25de'
        : bc && f.load[n]
          ? '#fffaf0'
          : palette[Math.min(11, Math.floor((v / r[8]) * 12))]
    const ix = (buckets[color] ??= [])
    for (let j = 0; j < 3; j++) ix.push(f.ix[n * 3 + j])
  })
  for (const [color, ix] of Object.entries(buckets)) show(geom(points, ix), color, true)
  $('legend').innerHTML = '0 <i></i>' + fmt(r[8]) + ' MPa'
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
    yaw =
      tab === 'fea'
        ? view === 'T06'
          ? 1.3
          : -0.15
        : tab === 'drive'
          ? 1.06
          : tab === 'cable'
            ? -0.66
            : view === 'part'
              ? 0.32
              : 0.64
    pitch = tab === 'cable' ? 0.49 : tab === 'fea' ? 0.4 : 0.29
    zoom = tab === 'fea' ? 1.37 : 1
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
function refresh(reset = false) {
  for (const s of document.querySelectorAll('#sliders input[type=range]'))
    $(s.id + 'V').textContent = s.value + ' ' + s.dataset.unit
  if (tab === 'cad') {
    if (view === 'mass') {
      info(
        [
          ['自制件合计', fmt(subtotal) + ' kg', true],
          ['上版轻量目标', '14.00 kg'],
          ['仅自制件已超出', fmt(subtotal - 14) + ' kg', true],
          ['孔边及孔间检查', audit.ligament.reduce((n, r) => n + Number(r[4]), 0) + ' 项'],
          ['最小名义余肉', fmt(Math.min(...audit.ligament.map((r) => Number(r[3])))) + ' mm'],
        ],
        '同图号合计达到 2 kg 用橙红色，1 至 2 kg 用黄色，其余为青色。只显示自制候选件，不含电机、电池、履带及紧固件。',
      )
    } else if (view === 'part') {
      const k = $('part').value,
        p = cad.parts[k],
        keys = Object.keys(cad.parts).filter((id) => cad.parts[id].make)
      info(
        [
          ['图号', k],
          ['每机数量', cad.instances.filter((e) => e.id === k).length],
          ['规格 / mm', p.size.map((n) => +n.toFixed(3)).join(' × ')],
          ['体积', fmt(p.vol / 1000) + ' cm³'],
          ['材料或接口', p.material],
          ['A3 图册', p.make ? '第 ' + (keys.indexOf(k) + 2) + ' 页' : '接口包络'],
        ],
        p.kind === 'round'
          ? '圆件依次标出外径、内径和长度。'
          : '按零件局部坐标查看，尺寸以图纸为准。',
      )
    } else {
      const r = sweep[num('pose')]
      info(
        [
          ['抬肩 / 伸腕', r[0] + '° / ' + r[1] + ' mm'],
          ['夹爪净开口', r[2] + ' mm'],
          ['转头 / 俯仰', r[3] + '° / ' + r[4] + '°'],
          ['指尖离地', fmt(r[6], 1) + ' mm'],
          ['最高点', fmt(r[5], 1) + ' mm', r[5] > 650.1],
          ['已检出实体干涉', cad.hits.length + sweep.reduce((n, v) => n + v[8], 0) + ' 对'],
        ],
        '拖动滑块查看离散姿态。650 mm 是中立高度，抬臂后请检查上方净空。<br>只统计标称刚体的公共体积，未覆盖连续运动、紧固件头部和线束变形。',
      )
    }
    if (view === 'mass')
      reportGrid(
        '自制件质量分解',
        ['图号', '零件', '数量', '假设密度 g/cm³', '合计 kg'],
        [...audit.mass].sort((a, b) => b[4] - a[4]),
        '根据净体积估算。优先复核驱动轮芯与纵梁，旧版制动和越障结果不适用于这份质量分布。',
      )
    else
      reportGrid(
        '装配公差 · 极限尺寸法',
        ['配合', '对象', '孔下限', '孔上限', '轴下限', '轴上限', '最小间隙', '最大间隙'],
        fits.map((r) => r.map((x) => (typeof x === 'number' ? fmt(x, 3) : x))),
        '单位 mm，间隙按直径或总宽度计算。轴承外圈最小间隙为零，需选配并设置独立保持件。双导杆还需控制平行度。',
      )
  } else if (tab === 'drive') {
    const d = drive(cad, num('grams'), num('mu'))
    info(
      [
        ['单臂估重', fmt(d.mass, 3) + ' kg'],
        ['肩部峰值 / 可用', fmt(d.peak) + ' / ' + fmt(d.capacity) + ' N·m', d.peak > d.capacity],
        ['每指最低夹力', fmt(d.force) + ' N', d.force > 8],
        ['丝杠扭矩', fmt(d.clampTorque * 1000, 1) + ' mN·m'],
        ['卷筒扭矩', fmt(d.drum, 3) + ' N·m'],
      ],
      d.plate > 10 || d.force > 8
        ? '已超出至少一项有限元工况的等效力范围，需重新计算。'
        : '伸腕前先放平肩部，抬肩前先收腕。侧栏按全行程最不利角估算，载荷系数取 1.5。',
    )
    reportGrid(
      '传动选型 · 设计假设',
      ['机构', '输入', '输出', '校核量'],
      [
        ['对照传动', '16 / 32 齿', fmt(d.old) + ' N·m', '效率 86%'],
        ['新肩传动', '16 / 48 齿', fmt(d.capacity) + ' N·m', '峰值角 ' + d.angle + '°'],
        ['同步带', '中心距 75 mm', fmt(d.belt) + ' mm', '小轮包角 ' + fmt(d.wrap, 1) + '°'],
        ['双向丝杠', '导程 2 mm', d.seconds + ' s 全程', '300 rpm'],
        [
          '伸缩腕',
          '四管三级伸缩',
          fmt(98 - 0.5 - num('stroke') / 3) + ' mm 最小搭接',
          '卷筒半径 8 mm',
        ],
      ],
      '肩减速电机输出假定为 2.4 N·m。未验证电机持续扭矩、带齿啮合、制动保持及绳索疲劳。',
    )
  } else if (tab === 'fea') {
    const rows = results.filter((r) => r[0] === view),
      r = rows.at(-1)
    const change = (j) => 100 * (r[j] / rows[1][j] - 1)
    info(
      [
        ['细网格 / 自由度', r[3] + ' / ' + r[4]],
        ['最大位移', fmt(r[7], 4) + ' mm'],
        ['等效应力峰值', fmt(r[8]) + ' MPa'],
        ['体积 P99', fmt(r[9]) + ' MPa'],
        [
          '位移 / 峰值变化',
          fmt(change(7), 1) + '% / ' + fmt(change(8), 1) + '%',
          Math.abs(change(8)) > 5,
        ],
      ],
      {
        A01: '根部四孔全约束，末端四孔分摊 10 N 横载。',
        G01: '双孔固定，指垫面承受 8 N 法向力。',
        T06: '侧板覆盖的 4 mm 圆柱面固定，轮心附近加载 65 N。',
      }[view] +
        '<br>颜色表示表面相邻单元的平均 von Mises 应力。峰值仍随网格改变，不能据此认定强度合格。',
    )
    reportGrid(
      '三维静力 · 网格敏感性',
      ['网格上限 mm', '四面体', '自由度', '位移 mm', '峰值 MPa', 'P99 MPa', '残差 N'],
      rows.map((x) => [
        x[1],
        x[3],
        x[4],
        fmt(x[7], 5),
        fmt(x[8], 3),
        fmt(x[9], 3),
        x[10].toExponential(2),
      ]),
      'Gmsh 划分实体，二次四面体位移插值。变形倍率仅影响显示，峰值取全部体单元。紫色为固定面，白色为载荷面。',
    )
  } else {
    const t = thermal(num('power'), num('flow'), num('ambient')),
      w = cables.filter((v) => !$('wire').value || v.key === $('wire').value)
    const points = t.curve
      .map((v, i) => [5 + i * 4.8, 83 - (75 * (v - t.curve[0])) / (t.hot - t.curve[0])].join(','))
      .join(' ')
    $('chart').innerHTML =
      '<svg viewBox="0 0 300 106"><path d="M5 5V84H295" fill="none" stroke="#b6cecf"/><polyline points="' +
      points +
      '" fill="none" stroke="#008375" stroke-width="2.5"/><g font-size="11" fill="#345566"><text x="5" y="101">0 min</text><text x="240" y="101">60 min</text><text x="95" y="60">热点温度　'+fmt(t.curve[0],1)+' → '+fmt(t.curve[60],1)+' °C</text></g></svg>'
    info(
      [
        ['稳态舱温', fmt(t.air, 1) + ' °C'],
        ['热点估计', fmt(t.hot, 1) + ' °C', t.hot >= 80],
        ['所选线路最小净距', fmt(Math.min(...w.map((x) => x.gap)), 1) + ' mm'],
      ],
      '前下进风，后上排风。80 °C 是软件预警假设。固定线段已检查，活动余线仍需动态验证。',
    )
    reportGrid(
      '固定线束 · 标称净距',
      ['编号', '走向', '外径', '弯曲半径', '路径长', '预留长', '最近实体', '净距'],
      cables.map((v) => [
        v.key,
        v.name,
        v.d,
        v.r,
        fmt(v.length),
        Math.ceil(v.length * 1.15 + 30),
        v.part,
        fmt(v.gap),
      ]),
      '单位 mm。显示曲线经平滑处理，计算使用圆角离散中心线。热模型采用有效风量，未模拟流场或风扇压降。',
    )
  }
  draw(reset)
}
const tabs = {
  cad: [
    '01   /   ASSEMBLY',
    '装配与运动包络',
    { all: '整机', in: '内部', part: '零件', mass: '质量' },
  ],
  drive: ['02   /   TRANSMISSION', '肩部与末端传动', { arm: '单臂', jaw: '夹爪' }],
  fea: ['03   /   FINITE ELEMENTS', '三维有限元', { A01: '摇臂', G01: '夹指', T06: '轮轴' }],
  cable: ['04   /   ROUTING', '固定线束与舱温', { lines: '线束', tray: '穿板' }],
}
function switchView(t, v) {
  tab = t
  const [tag, subject, views] = tabs[t]
  view = v || Object.keys(views)[0]
  $('tag').textContent = tag
  $('subject').textContent = subject
  $('legend').hidden = t !== 'fea'
  for (const el of $('versions').children) el.classList.toggle('on', el.dataset.tab === tab)
  $('views').innerHTML = Object.entries(views)
    .map(
      ([k, n]) =>
        '<button data-view="' + k + '" class="' + (view === k ? 'on' : '') + '">' + n + '</button>',
    )
    .join('')
  $('sliders').innerHTML =
    t === 'cad'
      ? view === 'part'
        ? select(
            'part',
            Object.entries(cad.parts).map(([k, p]) => [k, k + '　' + p.name]),
          )
        : slider('pose', '扫掠样本编号', 0, sweep.length - 1, 1, '/ ' + (sweep.length - 1))
      : t === 'drive'
        ? slider('angle', '抬肩角度', 0, 65, 0, '°') +
          slider('stroke', '伸腕行程', 0, 218, 0, 'mm') +
          slider('gap', '夹爪开口', 66, 128, 100, 'mm') +
          slider('grams', '物品质量', 50, 500, 150, 'g', 10) +
          slider('mu', '静摩擦系数', 0.2, 0.8, 0.45, '', 0.05)
        : t === 'fea'
          ? slider(
              'mag',
              '位移显示倍率',
              0,
              view === 'G01' ? 800 : 40,
              view === 'G01' ? 300 : 15,
              '×',
            ) + '<label class="check"><input type="checkbox" id="bc">标出约束与载荷面</label>'
          : select('wire', [
              ['', '全部线路'],
              ...cables.map((x) => [x.key, x.key + '　' + x.name]),
            ]) +
            slider('power', '舱内发热', 5, 35, 18, 'W') +
            slider('flow', '有效风量', 0, 8, 4, 'CFM', 0.5) +
            slider('ambient', '环境温度', 15, 45, 35, '°C') +
            '<div id="chart"></div>'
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
  ['零件图号', Object.keys(cad.parts).length],
  ['自制候选', Object.values(cad.parts).filter((p) => p.make).length],
  ['实体实例', cad.instances.length],
  ['姿态样本', sweep.length],
  ['三维算例', results.length],
  ['最大高度', fmt(Math.max(...sweep.map((r) => r[5])), 1) + ' mm'],
]
  .map(([n, v]) => '<div>' + n + '<strong>' + v + '</strong></div>')
  .join('')
switchView('cad')
