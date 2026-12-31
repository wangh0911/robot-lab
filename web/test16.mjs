import { trial } from './rig16.mjs'
import { cases, plan, faults, surfaces, clamp } from './power16.mjs'
import {
  description,
  verdict,
  suite,
  summarize,
  csv,
  columns,
  summaryColumns,
} from './report16.mjs'
import { stand } from './scene16.mjs'
const $ = (id) => document.getElementById(id)
const format = (n, d = 2) => Number(n).toFixed(d)
const gap = (r) => Math.min(r.front, r.rear, r.side)
const fields = {
  grade: ['坡度', '°', -30, 30, 1],
  ground: ['路面', Object.fromEntries(Object.entries(surfaces).map(([k, v]) => [k, v.name]))],
  speed: ['车速', 'm/s', 0.1, 0.5, 0.01],
  step: ['门槛高度', 'mm', 0, 60, 1],
  brake: ['制动', 'm/s²', 0.5, 8, 0.1],
  turn: ['角速度', 'rad/s', 0.2, 2.6, 0.05],
  accel: ['加速', 'm/s²', 0.2, 4, 0.1],
  grams: ['载荷', 'g', 0, 600, 5],
  angle: ['肩角', '°', 0, 65, 1],
  arm: ['单臂质量', 'g', 100, 700, 10],
  side: ['持物侧', { 0: '左臂', 1: '右臂' }],
  force: ['单指夹力', 'N', 0.5, 12, 0.1],
  friction: ['摩擦系数', '', 0.05, 1, 0.01],
  object: ['物品形状', { box: '盒子', cup: '杯子' }],
  minutes: ['时限', 'min', 5, 360, 5],
  duty: ['负载比例', '%', 0, 100, 5],
  base: ['基础功耗', 'W', 5, 40, 1],
  soc: ['初始电量', '%', 22, 100, 1],
  current: ['限流', 'A', 0.5, 5, 0.1],
  fault: ['注入故障', faults],
}
const menus = {
  slope: 'ground grade speed accel grams arm angle current',
  carpet: 'ground grade speed accel grams arm angle current',
  step: 'step speed ground accel grams arm angle current',
  brake: 'speed brake grade ground grams arm angle current',
  turn: 'speed turn side ground grams arm angle current',
  grip: 'object side grams arm force friction accel',
  cycle: 'ground grade speed duty minutes grams base soc current',
  fault: 'fault speed ground grade grams current',
}
const hints = {
  slope: '先试 10° 硬地，再换低附着路面。负角度表示下坡。画面中的刻度沿斜面计量。',
  carpet: '地毯的滚阻系数为 0.14，硬地为 0.045。对比两组试验的驱动电流和耗电量。',
  step: '橙色为刚性直角门槛。试 12 和 20 mm，观察车头抬升与回滑。胶囊体近似履带轮廓。',
  brake:
    '1.80 s 发出制动指令。车速连续 0.16 s 小于 0.008 m/s 时记录距离。负坡度会把重心投影推向前方。',
  turn: '通过不同的左右牵引力改变航向。切换持物侧，对比转弯外侧的支承余量。',
  grip: '先夹紧，再提升、保持、放下。盒与杯的质量可以独立修改。负余力表示有下滑趋势，滑移达 12 mm 即停止。',
  cycle: '每分钟先运行再休息，休息时仍给电控与夹爪供电。按 1 秒步长积分。仅在台架中转动履带。',
  fault: '注入后显示保护信号触发时刻。锁止后只保留最后一帧；重新试验从初始状态开始。',
}
const metrics = {
  speed: ['前进速度', 'm/s'],
  spin: ['转弯角速度', 'rad/s'],
  pitch: ['路面相对俯仰', '°'],
  bank: ['侧倾', '°'],
  margin: ['最小支承余量', 'mm'],
  temp: ['电机温度', '°C'],
  ampL: ['左电机电流', 'A'],
  ampR: ['右电机电流', 'A'],
  torqueL: ['左轴力矩', 'N·m'],
  torqueR: ['右轴力矩', 'N·m'],
  torque: ['肩部力矩', 'N·m'],
  gripN: ['夹持余力', 'N'],
  slipMM: ['物品滑移', 'mm'],
  cyMM: ['重心高度', 'mm'],
  power: ['系统功率', 'W'],
  soc: ['电池余量', '%'],
  voltage: ['母线电压', 'V'],
}
const initial = {
  slope: 'speed',
  carpet: 'ampL',
  step: 'pitch',
  brake: 'speed',
  turn: 'spin',
  grip: 'gripN',
  cycle: 'soc',
  fault: 'ampL',
}
let id = 'slope',
  previewing = false,
  opts,
  run,
  dirty = true,
  running = false,
  index = 0,
  start = 0,
  values = [],
  summary = [],
  timer,
  plotDirty = true
const stage = stand($('robot'), () => (dirty = true))
const long = () => id === 'cycle' || opts.fault === 'hot'
function toggle(parent, k, val) {
  for (const b of $(parent).children) b.classList.toggle('on', b.dataset[k] === val)
}
function option(map) {
  return Object.entries(map)
    .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
    .join('')
}
$('cases').innerHTML = Object.entries(cases)
  .map(([k, v]) => '<button data-case="' + k + '">' + v + '</button>')
  .join('')
$('metric').innerHTML = option(
  Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, v[0]])),
)
function view(v) {
  stage.view(v)
  toggle('views', 'view', v)
}
$('views').onclick = (e) => {
  if (e.target.dataset.view) view(e.target.dataset.view)
}
$('cases').onclick = (e) => {
  if (e.target.dataset.case) choose(e.target.dataset.case)
}
function settings() {
  const parent = $('params')
  parent.replaceChildren()
  const menu = opts.fault === 'hot' ? 'fault grade speed duty minutes current' : menus[id]
  for (const field of menu.split(' ')) {
    const [name, unit, min, max, step] = fields[field],
      label = document.createElement('label')
    const select = typeof unit === 'object'
    label.className = select
      ? 'drop'
      : 'control' +
        ([
          'grams',
          'angle',
          'arm',
          'current',
          'duty',
          'minutes',
          'base',
          'soc',
          'force',
          'friction',
        ].includes(field)
          ? ' half'
          : '')
    label.innerHTML =
      name +
      (select
        ? '<select id="' + field + '">' + option(unit) + '</select>'
        : '<output></output><input type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" id="' +
          field +
          '">')
    parent.append(label)
    const input = $(field)
    input.value = opts[field]
    const read = () => {
      if (!select) label.querySelector('output').textContent = input.value + ' ' + unit
    }
    read()
    input.oninput = () => {
      if (field === 'fault') {
        choose('fault', { fault: input.value })
        return
      }
      read()
      opts[field] = typeof opts[field] === 'number' ? +input.value : input.value
      if (field === 'object') {
        opts.grams = input.value === 'cup' ? 75 : 90
        settings()
      }
      play(false)
      clearTimeout(timer)
      timer = setTimeout(() => simulate(false), 100)
    }
  }
  $('explain').textContent =
    opts.fault === 'hot'
      ? '散热热阻提高 5 倍，默认模拟 20° 持续爬坡。运行到 75°C 触发仿真保护。'
      : hints[id]
}
function choose(key, params = {}) {
  id = key
  opts = plan(id, params)
  toggle('cases', 'case', id)
  $('metric').value = opts.fault === 'hot' ? 'temp' : initial[id]
  const rates = long() ? [60, 300, 900, 1800] : [0.25, 0.5, 1, 2, 4]
  $('rate').innerHTML = option(Object.fromEntries(rates.map((n) => [n, n + '×'])))
  $('rate').value = long() ? 900 : 1
  view(id === 'grip' ? 'hand' : id === 'turn' ? 'wide' : id === 'slope' ? 'side' : 'track')
  settings()
  simulate(false)
}
function simulate(auto) {
  clearTimeout(timer)
  play(false)
  run = trial(id, opts)
  const last = run.rows.at(-1)
  const val = verdict(run),
    summaryEl = $('summary')
  summaryEl.classList.toggle('warn', !['完成', '达到储备线', '保护触发'].includes(val))
  const a = run
  let line = '用时 ' + format(a.seconds) + ' s　·　前进 ' + format(last.z) + ' m'
  if (id === 'turn')
    line = '侧倾峰值 ' + format(summarize(a).bank) + '°　·　肩峰值 ' + format(a.maxTorque) + ' N·m'
  if (id === 'grip')
    line = '肩峰值 ' + format(a.maxTorque) + ' N·m　·　滑移 ' + format(a.maxSlip * 1000, 1) + ' mm'
  if (id === 'brake' && a.stopDist !== null)
    line =
      '初速 ' + format(a.brakeSpeed) + ' m/s　·　制动距离 ' + format(a.stopDist * 1000, 1) + ' mm'
  if (long()) line = '累计 ' + format(a.seconds / 60, 1) + ' min　·　耗电 ' + format(a.used) + ' Wh'
  if (id === 'fault' && !long())
    line = '终止 ' + format(a.seconds, 3) + ' s　·　单机峰值 ' + format(a.maxCurrent) + ' A'
  summaryEl.innerHTML =
    '<b>' +
    val +
    '　/　' +
    a.message +
    '</b><p>' +
    line +
    '<br>' +
    (id === 'fault' ? '触发帧冻结 · 未模拟停车滑行<br>' : '') +
    (long()
      ? '温度峰值 ' + format(a.maxTemp, 1) + ' °C'
      : '最小支承余量 ' + format(a.minGap, 1) + ' mm') +
    '</p>'
  $('tag').textContent = description(opts)
  $('backend').textContent =
    (id === 'grip' ? '夹持计算' : long() ? '能耗积分' : 'Rapier') +
    '　/　' +
    (stage.software ? '软件 3D' : 'WebGL 2')
  $('seek').max = a.rows.length - 1
  index = auto
    ? 0
    : Math.floor((a.rows.length - 1) * (id === 'step' ? 0.42 : id === 'brake' ? 0.78 : 0.47))
  previewing = !auto
  dirty = plotDirty = true
  if (auto) play(true)
}
function play(on) {
  running = on
  if (on) {
    if (previewing || index >= run.rows.length - 1) index = 0
    previewing = false
    start = performance.now() - (run.rows[index].t * 1000) / Number($('rate').value)
  }
  $('play').textContent = on ? 'Ⅱ 暂停' : '▶ 播放'
  dirty = true
}
$('play').onclick = () => play(!running)
$('rate').onchange = () => play(running)
$('run').onclick = () => simulate(true)
$('reset').onclick = () => choose(id)
$('seek').oninput = () => {
  play(false)
  previewing = false
  index = +$('seek').value
}
$('metric').onchange = () => (dirty = plotDirty = true)
function value(row, k) {
  return k === 'margin'
    ? gap(row)
    : k === 'slipMM'
      ? row.slip * 1000
      : k === 'cyMM'
        ? row.cy * 1000
        : (row[k] ?? 0)
}
const chart = $('plot')
const timeLabel = (t) => (long() ? format(t / 60, 1) + ' min' : format(t, 2) + ' s')
function plot() {
  const width = chart.clientWidth,
    height = chart.clientHeight
  if (!width || !height) return
  if (chart.width !== width * 2 || chart.height !== height * 2) {
    chart.width = width * 2
    chart.height = height * 2
  }
  const c = chart.getContext('2d')
  c.setTransform(2, 0, 0, 2, 0, 0)
  c.clearRect(0, 0, width, height)
  const key = $('metric').value
  if (plotDirty) {
    values = run.rows.map((r) => value(r, key))
    plotDirty = false
  }
  let lo = Math.min(...values),
    hi = Math.max(...values)
  if (hi - lo < 0.04) {
    lo -= 0.025
    hi += 0.025
  }
  const X = (i) => 55 + ((width - 76) * i) / Math.max(1, values.length - 1)
  const Y = (v) => 10 + ((height - 36) * (hi - v)) / (hi - lo)
  c.font = '11px Consolas,monospace'
  c.lineWidth = 1
  for (const v of [hi, (lo + hi) / 2, lo]) {
    c.fillStyle = '#57717a'
    c.fillText(format(v), 0, Y(v) + 3)
    c.strokeStyle = '#d8e4e6'
    c.beginPath()
    c.moveTo(50, Y(v))
    c.lineTo(width - 14, Y(v))
    c.stroke()
  }
  c.strokeStyle = '#068375'
  c.lineWidth = 1.8
  c.beginPath()
  values.forEach((v, i) => {
    if (i) c.lineTo(X(i), Y(v))
    else c.moveTo(X(i), Y(v))
  })
  c.stroke()
  c.strokeStyle = '#e5812c'
  c.beginPath()
  c.moveTo(X(index), 3)
  c.lineTo(X(index), height - 20)
  c.stroke()
  c.fillStyle = '#e5812c'
  c.beginPath()
  c.arc(X(index), Y(values[index]), 4.3, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#56717a'
  c.fillText('0', 50, height - 4)
  c.textAlign = 'right'
  c.fillText(timeLabel(run.seconds), width - 8, height - 4)
  c.textAlign = 'left'
  $('reading').textContent = format(values[index]) + ' ' + metrics[key][1]
}
chart.onpointerdown = (e) => {
  chart.setPointerCapture(e.pointerId)
  seek(e)
}
chart.onpointermove = (e) => {
  if (chart.hasPointerCapture(e.pointerId)) seek(e)
}
function seek(e) {
  play(false)
  previewing = false
  index = Math.round(
    clamp((e.offsetX - 55) / (chart.clientWidth - 76), 0, 1) * (run.rows.length - 1),
  )
}
function draw() {
  const r = run.rows[index]
  stage.draw(opts, r)
  $('seek').value = index
  $('clock').textContent = timeLabel(r.t) + ' / ' + timeLabel(run.seconds)
  $('phase').textContent = r.phase
  const strip = [
    ['当前车速', format(r.speed) + ' m/s'],
    ['重心高度', format(r.cy * 1000, 1) + ' mm'],
    ['支承余量', format(gap(r), 1) + ' mm'],
    ['单侧最大电流', format(Math.max(r.ampL, r.ampR)) + ' A'],
    ['电机温度', format(r.temp, 1) + ' °C'],
    ['剩余电量', format(r.soc, 1) + ' %'],
  ]
  if (id === 'grip')
    strip.splice(
      0,
      6,
      ['腕部下探', format(1000 * r.slide, 1) + ' mm'],
      ['物品中心高度', format(r.objectY * 1000, 1) + ' mm'],
      ['重心高度', format(r.cy * 1000, 1) + ' mm'],
      ['肩部力矩', format(r.torque) + ' N·m'],
      ['夹持余力', format(r.gripN) + ' N'],
      ['累计滑移', format(1000 * r.slip, 2) + ' mm'],
    )
  if (long())
    strip.splice(
      0,
      3,
      ['累计里程', format(r.distance) + ' m'],
      ['系统功率', format(r.power) + ' W'],
      ['母线电压', format(r.voltage) + ' V'],
    )
  $('strip').innerHTML = strip
    .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
    .join('')
  plot()
  dirty = false
}
function tick(t) {
  if (running) {
    const time = ((t - start) * Number($('rate').value)) / 1000
    while (index < run.rows.length - 1 && run.rows[index + 1].t <= time) {
      index++
      dirty = true
    }
    if (index >= run.rows.length - 1) play(false)
  }
  if (dirty) draw()
  requestAnimationFrame(tick)
}
function download(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  a.download = 'SIM16-' + name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
$('download').onclick = () => download(id, csv(run.rows, columns))
$('saveBatch').onclick = () => download('matrix', csv(summary, summaryColumns))
function table() {
  const counts = {}
  $('results').innerHTML = summary
    .map((v, i) => {
      counts[v.result] = (counts[v.result] || 0) + 1
      if ($('filter').value && v.result !== $('filter').value) return ''
      return (
        '<tr><td>' +
        v.name +
        '</td><td>' +
        v.label +
        '</td><td class="' +
        (['失稳风险', '中止', '未达预期'].includes(v.result) ? 'alert' : '') +
        '">' +
        v.result +
        '</td><td>' +
        v.message +
        '</td><td>' +
        format(v.margin, 1) +
        '</td><td>' +
        format(v.amps) +
        '</td><td>' +
        format(v.wh, 3) +
        '</td><td><button data-row="' +
        i +
        '">回放</button></td></tr>'
      )
    })
    .join('')
  $('totals').textContent =
    '共 ' +
    summary.length +
    ' 组　·　' +
    Object.entries(counts)
      .map(([k, v]) => k + ' ' + v)
      .join('　/　')
}
$('filter').onchange = table
$('results').onclick = (e) => {
  const pair = suite[e.target.dataset.row]
  if (!pair) return
  choose(...pair)
  window.scrollTo(0, 0)
  play(true)
}
$('batch').onclick = async () => {
  play(false)
  $('batch').disabled = $('saveBatch').disabled = true
  $('matrix').hidden = false
  summary = []
  $('filter').value = ''
  $('results').innerHTML = ''
  try {
    for (const [key, args] of suite) {
      $('batch').textContent = '计算中 ' + (summary.length + 1) + ' / ' + suite.length
      $('totals').textContent = $('batch').textContent
      if (summary.length % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 5))
      summary.push(summarize(trial(key, args)))
    }
    $('filter').innerHTML =
      '<option value="">全部结果</option>' +
      option(Object.fromEntries([...new Set(summary.map((v) => v.result))].map((x) => [x, x])))
    table()
    $('saveBatch').disabled = false
    $('matrix').scrollIntoView({ behavior: 'smooth' })
  } finally {
    $('batch').disabled = false
    $('batch').textContent = '运行 ' + suite.length + ' 组试验'
  }
}
new ResizeObserver(() => (dirty = true)).observe($('viewport'))
choose('slope')
requestAnimationFrame(tick)
