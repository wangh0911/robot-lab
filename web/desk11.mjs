import { presets, series, labels, colours, deg, dt, csv } from './drive11.mjs'
import { stage } from './stage11.mjs'
const $ = (id) => document.getElementById(id)
const write = (id, str) => {
  $(id).textContent = str
}
const display = stage(
  $('scene'),
  (s) => write('engine', s),
  new URLSearchParams(location.search).has('cpu'),
)
let runs,
  mode = 2,
  frame = 0,
  playing = false,
  at = 0,
  base = 0,
  motor = false,
  busy = false
const active = () => runs[mode]
const number = (v, d = 1) => (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toFixed(d)
const mm = (x) => number(1000 * x)
const side = (o) => (o.side ? '右' : '左')
const units = { rpm: ' rpm', distance: ' m', slip: '%', loss: '%' }
function setFields(o) {
  for (const k in o)
    if (k === 'fault') $(k).checked = o[k]
    else $(k).value = o[k]
  fields()
}
function fields() {
  const o = {}
  for (const k in presets) o[k] = k === 'fault' ? $(k).checked : +$(k).value
  for (const k in units) write(k + 'Out', o[k] + units[k])
  const dirty = runs && Object.keys(o).some((k) => o[k] !== runs[0].o[k])
  $('status').classList.toggle('warn', !!dirty)
  if (runs && !busy)
    write(
      'status',
      dirty
        ? '条件已更改。重新运行后才会更新回放与导出记录。'
        : '三组计算完毕。点击轨迹标签切换回放，可拖动时间轴或在跟随视角旋转镜头。',
    )
  return o
}
function plot() {
  if (!runs) return
  const canvas = $('plot'),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    r = Math.min(devicePixelRatio, 2)
  canvas.width = Math.round(w * r)
  canvas.height = Math.round(h * r)
  const ctx = canvas.getContext('2d')
  ctx.scale(r, r)
  const all = motor ? [active()] : runs
  const maxTime = Math.max(...all.map((x) => x.last.t))
  const tx = (t) => 48 + (t / maxTime) * (w - 68)
  const lines = motor
    ? [0, 1].map((i) => ({
        points: active().frames.map((f) => [f.t, f.rpm[i]]),
        color: [colours[1], colours[2]][i],
      }))
    : runs.map((run) => ({
        points: run.frames.map((f) => [f.t, 1000 * f.y]),
        color: colours[run.mode],
      }))
  const values = lines.flatMap((l) => l.points.map((x) => x[1]))
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values)
  const inc = motor ? 5 : max - min > 400 ? 100 : max - min > 80 ? 20 : 5
  const upper = Math.ceil(max / inc) * inc + inc,
    lower = Math.floor(min / inc) * inc - inc
  const ty = (v) => 13 + ((upper - v) / (upper - lower)) * (h - 40)
  const line = (x, y, x2, y2, col) => {
    ctx.beginPath()
    ctx.strokeStyle = col
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  ctx.font = '11px Consolas, monospace'
  ctx.fillStyle = '#506977'
  ctx.textAlign = 'right'
  for (let i = 0; i <= 4; i++) {
    const v = lower + ((upper - lower) * i) / 4
    line(tx(0), ty(v), tx(maxTime), ty(v), '#dce8ea')
    ctx.fillText(+v.toFixed(1), 39, ty(v) + 4)
  }
  ctx.textAlign = 'center'
  for (let i = 0; i <= 4; i++) {
    const t = (maxTime * i) / 4
    line(tx(t), ty(upper), tx(t), ty(lower), '#e3ecee')
    ctx.fillText(+t.toFixed(1) + 's', tx(t), h - 8)
  }
  line(tx(0), ty(0), tx(maxTime), ty(0), '#6a8794')
  for (const [i, l] of lines.entries()) {
    ctx.strokeStyle = l.color
    ctx.lineWidth = motor || mode === i ? 2.3 : 1.6
    ctx.beginPath()
    for (const [t, v] of l.points) ctx.lineTo(tx(t), ty(v))
    ctx.stroke()
  }
  ctx.lineWidth = 1
  ctx.setLineDash([4, 3])
  const x = tx(frame * dt)
  line(x, ty(upper), x, ty(lower), '#233b50')
}
function draw() {
  const f = active().frames[frame]
  $('timeline').value = frame
  write('time', f.t.toFixed(2) + ' / ' + active().last.t.toFixed(2) + ' s')
  write('liveMode', 'ABC'[mode] + '　' + labels[mode] + '　·　' + number(f.x, 2) + ' m')
  write(
    'zone',
    f.trip ||
      (active().cutAt && f.t >= active().cutAt
        ? '编码器断线'
        : f.sliding
          ? side(active().o) + '侧打滑中'
          : frame === active().frames.length - 1
            ? '已停车'
            : ''),
  )
  for (const [i, k] of ['l', 'r'].entries()) {
    write(k, number(f.rpm[i]))
    write(k + 'Cmd', '目标 ' + number(f.set[i]) + ' · PWM ' + number(f.pwm[i] / 10) + '%')
  }
  write('offset', mm(f.y))
  write('estimate', '估计 ' + mm(f.est) + ' mm')
  write('yaw', number(deg(f.a), 2))
  write('steering', '差速修正 ' + number(f.diff) + ' rpm')
  display.render(runs, f)
  plot()
}
function summary() {
  const o = active().o
  write(
    'conditions',
    (o.dir > 0 ? '前进' : '倒车') +
      '　 /　' +
      o.rpm +
      ' rpm　 /　' +
      o.distance +
      ' m　 /　' +
      side(o) +
      '侧衰减 ' +
      o.loss +
      '% · 打滑 ' +
      o.slip +
      '%' +
      (o.fault ? ' · 断线' : ''),
  )
  $('stats').replaceChildren()
  for (const { last, mode: i, peak, status } of runs) {
    const row = $('stats').insertRow()
    row.classList.toggle('selected', i === mode)
    const b = document.createElement('button')
    b.dataset.mode = i
    b.textContent = 'ABC'[i] + ' ' + labels[i]
    row.insertCell().append(b)
    for (const v of [number(last.x, 3), mm(last.y), mm(peak), number(deg(last.a), 2) + '°'])
      row.insertCell().textContent = v
    row.title = status
  }
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', String(+b.dataset.mode === mode))
  const [, b, c] = runs
  const delta = b.peak - c.peak
  const failures = runs.filter((r) => r.status !== '完成')
  let finding
  if (failures.length)
    finding =
      failures
        .map((r) => 'ABC'[r.mode] + ' ' + r.status + ' · ' + r.last.t.toFixed(2) + ' s')
        .join('　') + '。中断试次不计算改善率。'
  else
    finding =
      '相比双路 PI，加入纠偏后最大横偏' +
      (Math.abs(delta) < 0.0001
        ? '基本不变'
        : (delta > 0 ? '减少 ' : '增加 ') +
          mm(Math.abs(delta)) +
          ' mm' +
          (b.peak > 0.001 ? '（' + number((100 * Math.abs(delta)) / b.peak) + '%）' : '')) +
      '。C 组纵向误差 ' +
      mm(c.last.x - o.distance) +
      ' mm。'
  write('finding', finding)
}
let raf = 0
function pause() {
  cancelAnimationFrame(raf)
  playing = false
  write('play', runs && frame === active().frames.length - 1 ? '▶　重播' : '▶　播放')
}
function tick(now) {
  if (!playing) return
  frame = Math.min(
    active().frames.length - 1,
    base + Math.floor((Math.max(0, now - at) * +$('rate').value) / (dt * 1000)),
  )
  draw()
  if (frame === active().frames.length - 1) pause()
  else raf = requestAnimationFrame(tick)
}
function play() {
  if (!runs || busy) return
  if (playing) {
    pause()
    return
  }
  if (frame === active().frames.length - 1) frame = 0
  base = frame
  at = performance.now()
  playing = true
  write('play', 'Ⅱ　暂停')
  raf = requestAnimationFrame(tick)
}
function choose(i) {
  const current = active()
  const end = frame === current.frames.length - 1
  mode = i
  $('timeline').max = active().frames.length - 1
  frame = end ? active().frames.length - 1 : Math.min(frame, active().frames.length - 1)
  pause()
  summary()
  draw()
}
function calculate(first = false) {
  if (busy) return
  pause()
  const o = fields()
  busy = true
  for (const id of ['run', 'save', 'play']) $(id).disabled = true
  write('status', '正在运行三组独立的物理仿真…')
  setTimeout(() => {
    try {
      runs = series(o)
      frame = first ? Math.floor(runs[2].frames.length * 0.48) : 0
      choose(2)
      busy = false
      fields()
      if (!first) play()
    } catch (e) {
      busy = false
      write('status', '计算失败 · ' + e.message)
      console.error(e)
    } finally {
      for (const id of ['run', 'save', 'play']) $(id).disabled = !runs && id !== 'run'
    }
  }, 25)
}
for (const k in presets) $(k).addEventListener('input', fields)
$('run').onclick = () => calculate()
$('restore').onclick = () => setFields(presets)
$('play').onclick = play
$('reset').onclick = () => {
  if (runs) {
    frame = 0
    pause()
    draw()
  }
}
$('timeline').oninput = () => {
  if (runs) {
    frame = +$('timeline').value
    pause()
    draw()
  }
}
$('rate').onchange = () => {
  base = frame
  at = performance.now()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pause()
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault()
    play()
  }
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.mode && runs && !busy) choose(+b.dataset.mode)
  if (b.dataset.view) {
    for (const v of document.querySelectorAll('[data-view]'))
      v.setAttribute('aria-pressed', v === b)
    display.change(b.dataset.view)
  }
  if (['drift', 'motor'].includes(b.id)) {
    motor = b.id === 'motor'
    $('motor').setAttribute('aria-pressed', motor)
    $('drift').setAttribute('aria-pressed', !motor)
    write('plotTitle', motor ? '转速 · rpm　紫 左 / 绿 右' : '横向偏移 · mm')
    plot()
  }
})
$('save').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv(runs)], { type: 'text/csv;charset=utf-8' }))
  a.download = 'SIM11-双履带-软件仿真.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
new ResizeObserver(plot).observe($('plot'))
setFields(presets)
calculate(true)
