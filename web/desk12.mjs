import { stage } from './stage11.mjs'
import { experiment, defaults, names, deg } from './motion12.mjs'
import { trajectory } from './report12.mjs'
const $ = (id) => document.getElementById(id)
const write = (id, v) => {
  $(id).textContent = v
}
const fixed = (n, k = 2) => (Math.abs(n) < 0.5 * 10 ** -k ? 0 : n).toFixed(k)
const mm = (n) => fixed(n * 1000, 2)
const xy = (p) => fixed(p.x, 3) + ' / ' + fixed(p.y, 3)
const display = stage(
  $('scene'),
  (s) => write('engine', s),
  new URLSearchParams(location.search).has('cpu'),
)
display.change('wide')
let current,
  layout,
  kind = defaults.kind,
  mode = 'fusion',
  frame = 0,
  base = 0,
  start = 0,
  playing = false,
  raf = 0
function prepare(r) {
  const horiz = r.o.kind === 'eight'
  const rotate = (p) => (horiz ? { x: p.y, y: -p.x, a: p.a - Math.PI / 2 } : p)
  const points = r.path.map(rotate)
  const bounds = (k) => {
    const nums = points.map((p) => p[k]),
      lo = Math.min(...nums),
      hi = Math.max(...nums)
    return [(lo + hi) / 2, (hi - lo) / 2 + 0.52]
  }
  const [cx, sx] = bounds('x'),
    [cy, sy] = bounds('y')
  function position(p) {
    const q = rotate(p)
    return { x: q.x - cx + 1, y: q.y - cy, a: q.a }
  }
  function floor() {
    const c = document.createElement('canvas')
    c.width = 2400
    c.height = 2000
    const g = c.getContext('2d')
    g.fillStyle = '#e0ebef'
    g.fillRect(0, 0, c.width, c.height)
    g.translate(800, 1000)
    g.scale(400, 400)
    for (let i = -25; i <= 40; i++) {
      g.fillStyle = i % 5 ? '#d1e0e6' : '#b4cbd6'
      g.fillRect(i * 0.1, -2.5, 0.003, 5)
      g.fillRect(-2, i * 0.1, 6, 0.003)
    }
    function paint(points, color, width, dash = []) {
      g.beginPath()
      g.lineJoin = 'round'
      g.lineCap = 'round'
      g.lineWidth = width
      g.strokeStyle = color
      g.setLineDash(dash)
      for (const p of points) {
        const q = position(p)
        g.lineTo(q.x, -q.y)
      }
      g.stroke()
      g.setLineDash([])
    }
    if (r.o.kind === 'turn') {
      const ring = Array.from({ length: 121 }, (_, i) => ({
        x: 0.54 * Math.cos((r.end.a * i) / 120),
        y: 0.54 * Math.sin((r.end.a * i) / 120),
      }))
      paint(ring, '#2c5367', 0.022, [0.04, 0.028])
      for (const [a, col] of [
        [0, '#ea9024'],
        [r.end.a, '#008873'],
      ])
        paint(
          [
            { x: 0, y: 0 },
            { x: 0.69 * Math.cos(a), y: 0.69 * Math.sin(a) },
          ],
          col,
          0.027,
        )
    }
    paint(r.path, '#ffffff', 0.128)
    paint(r.path, '#26465a', 0.076, [0.066, 0.041])
    paint(r.path, '#ffffff', 0.05)
    paint(
      r.frames.map((f) => f.truth),
      '#008c78',
      0.028,
    )
    if ($('showRaw').checked)
      paint(
        r.frames.map((f) => f.raw),
        '#db721c',
        0.021,
        [0.05, 0.025],
      )
    for (const [p, i] of [
      [r.path[0], 0],
      [r.end, 1],
    ]) {
      const q = position(p)
      g.beginPath()
      g.arc(q.x, -q.y, i ? 0.047 : 0.085, 0, Math.PI * 2)
      g.fillStyle = i ? '#ff942f' : '#1f4659'
      g.fill()
    }
    return c
  }
  return { sx, sy, position, floor }
}
function plot() {
  if (!current) return
  const c = $('plot'),
    w = c.clientWidth,
    h = c.clientHeight,
    d = Math.min(devicePixelRatio, 2)
  c.width = w * d
  c.height = h * d
  const g = c.getContext('2d')
  g.scale(d, d)
  const frames = current.frames,
    heading = mode === 'heading'
  const series = heading ? [[(f) => deg(f.yaw), '#087e77']] : [[(f) => f.err * 1000, '#008675']]
  if (mode === 'both') series.unshift([(f) => f.rawErr * 1000, '#d87923'])
  const max = Math.max(0.05, ...series.flatMap(([v]) => frames.map((f) => Math.abs(v(f))))) * 1.1
  const x = (t) => 52 + (t / current.last.t) * (w - 75),
    y = (v) => 13 + ((1 - v / max) * (h - 40)) / (heading ? 2 : 1)
  const line = (x1, y1, x2, y2, color) => {
    g.beginPath()
    g.strokeStyle = color
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  g.font = '11px Consolas, monospace'
  g.fillStyle = '#547381'
  for (let i = 0; i < 5; i++) {
    const v = max * (1 - ((heading ? 2 : 1) * i) / 4),
      t = (current.last.t * i) / 4
    line(52, y(v), w - 23, y(v), '#d4e2e8')
    g.textAlign = 'right'
    g.fillText(fixed(v, max > 100 ? 0 : max > 10 ? 1 : 2), 45, y(v) + 4)
    g.textAlign = 'center'
    g.fillText(+t.toFixed(1) + 's', x(t), h - 9)
  }
  for (const [v, color] of series) {
    g.strokeStyle = color
    g.lineWidth = 2
    g.beginPath()
    for (const f of frames) g.lineTo(x(f.t), y(v(f)))
    g.stroke()
  }
  g.setLineDash([3, 3])
  const marker = x(frames[frame].t)
  line(marker, 10, marker, h - 27, '#20364c')
}
function draw() {
  const f = current.frames[frame],
    p = layout.position(f.truth)
  display.render(layout, { ...p, t: f.t, roll: f.roll })
  write('liveMode', names[current.o.kind] + '　·　第 ' + f.i + ' / ' + current.parts.length + ' 段')
  $('timeline').value = frame
  write('time', fixed(f.t) + ' / ' + fixed(current.last.t) + ' s')
  write('xy', xy(f.truth))
  write('estimate', '估计 ' + xy(f.pose))
  write('angleLive', fixed(deg(f.turn)))
  write('yaw', '航向误差 ' + fixed(deg(f.yaw), 3) + '°')
  write('err', mm(f.err))
  write('raw', '纯编码器 ' + mm(f.rawErr) + ' mm')
  write('speeds', f.rpm.map((v) => fixed(v, 1)).join(' / '))
  write('power', 'PWM ' + f.pwm.map((v) => fixed(v / 10, 1) + '%').join(' / '))
  plot()
}
function summarize() {
  const r = current,
    o = r.o
  write('route', names[o.kind] + '回放')
  const desc = {
    line: o.distance + ' m',
    turn: o.angle + '°',
    arc: 'R ' + o.radius + ' m · ' + o.angle + '°',
    s: 'R ' + o.radius + ' m',
    rectangle: '1.6 × 1.0 m',
    eight: 'R ' + o.radius + ' m',
  }
  write(
    'conditions',
    names[o.kind] +
      ' · ' +
      desc[o.kind] +
      '　/　衰减 ' +
      o.loss +
      '%' +
      (o.kind === 'turn' ? '' : '　/　滑移 ' + o.slip + '%'),
  )
  $('stats').replaceChildren()
  for (const vals of [
    ['纯编码器', r.rawRms, Math.max(...r.frames.map((f) => f.rawErr)), r.last.rawErr],
    ['编码器 + IMU', r.rmse, r.peak, r.last.err],
  ]) {
    const row = $('stats').insertRow()
    vals.forEach((v, i) => (row.insertCell().textContent = i ? mm(v) + ' mm' : v))
  }
  const closed = Math.hypot(r.end.x, r.end.y) < 0.001
  write(
    'finding',
    (r.finished ? '完成' : '超时停止') +
      '　·　' +
      (closed ? '回到起点的偏差 ' : '终点偏差 ') +
      mm(r.endpoint) +
      ' mm　 ·　 累计转角误差 ' +
      fixed(deg(r.heading), 3) +
      '°',
  )
  write(
    'outcome',
    '目标坐标 ' +
      xy(r.end) +
      ' m，实际 ' +
      xy(r.last.truth) +
      ' m。目标累计转角 ' +
      fixed(deg(r.end.a), 1) +
      '°，实际 ' +
      fixed(deg(r.turn)) +
      '°。',
  )
}
function pause() {
  cancelAnimationFrame(raf)
  playing = false
  write('play', current && frame === current.frames.length - 1 ? '▶　重播' : '▶　播放')
}
function tick(t) {
  if (!playing) return
  frame = Math.min(
    current.frames.length - 1,
    base + Math.floor((Math.max(0, t - start) * +$('rate').value) / 20),
  )
  draw()
  if (frame === current.frames.length - 1) pause()
  else raf = requestAnimationFrame(tick)
}
function play() {
  if (!current) return
  if (playing) return pause()
  if (frame === current.frames.length - 1) frame = 0
  playing = true
  base = frame
  start = performance.now()
  write('play', 'Ⅱ　暂停')
  raf = requestAnimationFrame(tick)
}
function settings() {
  const o = { ...defaults, kind }
  for (const id of ['distance', 'angle', 'radius', 'speed', 'slip', 'loss']) {
    if (!$(id).parentElement.hidden) o[id] = +$(id).value / (id === 'speed' ? 100 : 1)
  }
  return o
}
function fields() {
  for (const b of document.querySelectorAll('[data-kind]'))
    b.setAttribute('aria-pressed', b.dataset.kind === kind)
  $('lengthRow').hidden = kind !== 'line'
  $('angleRow').hidden = !['turn', 'arc'].includes(kind)
  $('radiusRow').hidden = !['arc', 's', 'eight'].includes(kind)
  $('speedRow').hidden = kind === 'turn'
  $('slip').parentElement.hidden = kind === 'turn'
  write(
    'hint',
    {
      line: '正数前进，负数后退。绝对值 0.05–3 m。',
      turn: '正数左转，负数右转。绝对值 1–360°。',
      arc: '向前画弧，正角向左，负角向右。',
      s: '左 60° → 右 120° → 左 60°',
      rectangle: '1.6 × 1.0 m，四次左转 90°。',
      eight: '先左转一圈，再右转一圈回到起点。',
    }[kind],
  )
  for (const id of ['speed', 'slip', 'loss'])
    write(id + 'Out', $(id).value + (id === 'speed' ? ' cm/s' : '%'))
  const changed = current && JSON.stringify(settings()) !== JSON.stringify(current.o)
  $('status').classList.toggle('warn', !!changed)
  write(
    'status',
    changed ? '参数已更改，运行后更新回放及导出数据。' : '纯软件计算 · 每 20 ms 记录一次。',
  )
}
function restore() {
  kind = defaults.kind
  for (const k in defaults) if (k !== 'kind') $(k).value = defaults[k] * (k === 'speed' ? 100 : 1)
  fields()
}
function run(first = false) {
  pause()
  for (const e of document.querySelectorAll('#spec input'))
    if (!e.parentElement.hidden && !e.reportValidity()) return
  try {
    current = experiment(settings())
    layout = prepare(current)
    frame = first ? Math.floor(current.frames.length * 0.074) : 0
    $('timeline').max = current.frames.length - 1
    $('save').disabled = $('play').disabled = false
    fields()
    summarize()
    draw()
    if (!first) play()
  } catch (e) {
    write('status', e.message)
    $('status').classList.add('warn')
  }
}
for (const b of document.querySelectorAll('[data-kind]'))
  b.onclick = () => {
    kind = b.dataset.kind
    fields()
  }
for (const b of document.querySelectorAll('[data-view]'))
  b.onclick = () => {
    for (const v of document.querySelectorAll('[data-view]'))
      v.setAttribute('aria-pressed', v === b)
    display.change(b.dataset.view)
  }
for (const k of ['fusion', 'both', 'heading'])
  $(k).onclick = () => {
    mode = k
    for (const other of ['fusion', 'both', 'heading'])
      $(other).setAttribute('aria-pressed', other === k)
    write(
      'plotTitle',
      { fusion: '融合定位误差 · mm', both: '橙 码盘 / 绿 融合 · mm', heading: '融合航向误差 · °' }[
        k
      ],
    )
    plot()
  }
document.querySelector('.inputs').oninput = fields
$('restore').onclick = restore
$('showRaw').onchange = () => {
  layout = prepare(current)
  draw()
}
$('run').onclick = () => run()
$('play').onclick = play
$('reset').onclick = () => {
  frame = 0
  pause()
  draw()
}
$('timeline').oninput = () => {
  frame = +$('timeline').value
  pause()
  draw()
}
$('rate').onchange = () => {
  base = frame
  start = performance.now()
}
$('save').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([trajectory(current)], { type: 'text/csv;charset=utf-8' }))
  a.download = 'SIM12-' + names[current.o.kind] + '-软件轨迹.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pause()
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault()
    play()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
new ResizeObserver(plot).observe($('plot'))
restore()
run(true)
