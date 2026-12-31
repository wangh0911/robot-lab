import {
  example,
  traceDifference,
  origin,
  replay,
  fit,
  countScale,
  stats,
  csv,
  importRuns,
  simulated,
} from './runs10.mjs'
import { defaults, valid } from './serial10.mjs'
const $ = (id) => document.getElementById(id)
const fixed = (x, n = 2) => (Number.isFinite(x) ? x.toFixed(n) : '—')
const recordName = (r, i) =>
  '#' +
  (i + 1) +
  '　' +
  origin[r.source] +
  ' · ' +
  (r.pi ? 'PI' : '开环') +
  ' ' +
  (r.dir < 0 ? '−' : '') +
  r.target +
  ' rpm · ' +
  r.ff / 10 +
  '%' +
  (r.outcome === 'ok' ? '' : ' · ' + r.outcome)
const params = ['dir', 'target', 'ff', 'kp', 'ki', 'cpr', 'pi']
export function config() {
  const c = Object.fromEntries(params.map((k) => [k, +$(k).value]))
  c.ff = Math.round(c.ff * 10)
  return valid(c) && params.every((k) => $(k).value !== '' && $(k).validity.valid) ? c : null
}
const runs = []
let motorPage = false,
  locked = false,
  proposed,
  session = 0
function info(s, warn = false) {
  $('dataNote').textContent = s
  $('dataNote').classList.toggle('warn', warn)
}
function options(a, b) {
  for (const [id, r] of [
    ['a', a],
    ['b', b],
  ]) {
    const sel = $(id)
    sel.replaceChildren(...runs.map((x, i) => new Option(recordName(x, i), i)))
    sel.value = String(Math.max(0, runs.indexOf(r)))
  }
  compare()
  calibrate()
}
const pick = (id) => runs[+$(id).value]
function append(list, a, b) {
  runs.push(...list)
  if (runs.length > 180) runs.splice(0, runs.length - 180)
  options(a, b)
}
function compare() {
  const a = pick('a'),
    b = pick('b')
  if (!a || !b) return
  draw(a, b)
  const s = stats(a),
    t = stats(b)
  const score = $('scores')
  score.replaceChildren()
  function row(...values) {
    for (const value of values) {
      const cell = document.createElement('span')
      cell.textContent = value
      score.append(cell)
    }
  }
  row('指标', 'A', 'B')
  row('末段 rpm', fixed(s.tail), fixed(t.tail))
  row('末段误差', fixed(s.tailError), fixed(t.tailError))
  row('全段 MAE', fixed(s.mae), fixed(t.mae))
  row('全段 RMSE', fixed(s.rmse), fixed(t.rmse))
  row('超调 rpm', fixed(s.over), fixed(t.over))
  row('峰值 A', fixed(s.peak / 1000, 3), fixed(t.peak / 1000, 3))
  row('母线 V', fixed(s.bus / 1000), fixed(t.bus / 1000))
  row('触顶占比', fixed(100 * s.sat, 0) + '%', fixed(100 * t.sat, 0) + '%')
  let warn = ''
  if (a === b) warn = '请选择两条不同记录。'
  else if ([a, b].some((r) => r.outcome === 'legacy'))
    warn = '旧版记录无设定值和准确起点，目标取导入时设定。仅供参考。'
  else if (!s.complete || !t.complete) warn = '记录含中断、故障或缺帧，不作改善率评价。'
  else if (a.dir !== b.dir || a.target !== b.target || a.cpr !== b.cpr)
    warn = '方向、目标或编码器规格不同。请选相同条件。'
  else if (simulated(a) !== simulated(b)) {
    const model = simulated(a) ? a : b
    const error = traceDifference(a, b)
    if (model.loss || a.pi !== b.pi || a.ff !== b.ff || (a.pi && (a.kp !== b.kp || a.ki !== b.ki)))
      warn = '仿真与实板控制条件不同，建议用实板记录 A 重新仿真。'
    else
      warn =
        '实板记录与仿真基线。末段均速差 B − A 为 ' +
        fixed(t.tail - s.tail) +
        ' rpm，曲线间 RMSE ' +
        fixed(error.rmse) +
        ' rpm（' +
        error.n +
        ' 点）。请核对负载与供电。'
  } else if (a.session !== b.session) warn = '来自不同采集批次，请核对工况。'
  else if (
    a.ff !== b.ff ||
    a.loss !== b.loss ||
    Math.abs(s.bus - t.bus) > 300 ||
    a.source !== b.source
  )
    warn = '来源、前馈、衰减或电压条件不同。仅供观察。'
  const diff = s.tailError - t.tailError
  $('finding').textContent =
    warn ||
    'B 末段误差比 A ' +
      (Math.abs(diff) < 0.005
        ? '基本相同'
        : (diff > 0 ? '减少 ' : '增加 ') +
          fixed(Math.abs(diff)) +
          ' rpm' +
          (s.tailError > 0.01
            ? '（' + fixed((100 * Math.abs(diff)) / s.tailError, 1) + '%）'
            : '')) +
      '。'
  $('finding').classList.toggle('warn', !!warn)
}
function draw(a, b) {
  const c = $('pairPlot'),
    w = c.clientWidth,
    h = c.clientHeight,
    d = Math.max(1, window.devicePixelRatio || 1)
  c.width = w * d
  c.height = h * d
  const g = c.getContext('2d')
  g.scale(d, d)
  const x = (t) => 33 + ((w - 53) * t) / 500
  const metric = $('trace').value
  const read = (p) => (metric === 'duty' ? p.duty / 10 : p[metric])
  const values = [...a.points, ...b.points]
    .map(read)
    .concat(metric === 'rpm' ? [0, a.target * a.dir, b.target * b.dir] : [0])
  const unit = metric === 'ma' ? 100 : 5
  const top = Math.ceil((Math.max(...values) + 1) / unit) * unit,
    bot = Math.min(0, Math.floor(Math.min(...values) / unit) * unit)
  const y = (v) => 12 + ((top - v) / (top - bot)) * (h - 40)
  g.fillStyle = '#ffffff0e'
  g.fillRect(x(300), 12, x(500) - x(300), h - 40)
  g.font = '11px Consolas, monospace'
  const line = (x1, y1, x2, y2, color) => {
    g.strokeStyle = color
    g.beginPath()
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  g.fillStyle = '#bdd5df'
  g.textAlign = 'right'
  for (let i = 0; i <= 4; i++) {
    const v = bot + ((top - bot) * i) / 4
    line(x(0), y(v), x(500), y(v), '#345464')
    g.fillText(+v.toFixed(1), 27, y(v) + 4)
  }
  g.textAlign = 'center'
  for (let t = 0; t <= 500; t += 100) {
    line(x(t), 12, x(t), h - 28, '#254455')
    g.fillText(t, x(t), h - 9)
  }
  const loss = Math.max(a.loss, b.loss)
  if (loss) {
    g.setLineDash([2, 4])
    line(x(180), 10, x(180), h - 28, '#eaa354')
    g.fillStyle = '#ffd294'
    g.fillText('衰减', x(180), 10)
  }
  g.setLineDash([6, 4])
  if (metric === 'rpm')
    for (const r of [a, b]) line(x(0), y(r.dir * r.target), x(500), y(r.dir * r.target), '#bbd4e5')
  g.setLineDash([])
  for (const r of [a, b]) {
    g.strokeStyle = r === a ? '#ffbe68' : '#5be4c9'
    g.lineWidth = 2.5
    g.lineJoin = 'round'
    g.beginPath()
    let prev
    for (const p of r.points) {
      if (!prev || p.t - prev.t > (r.legacy ? 90 : 35)) g.moveTo(x(p.t), y(read(p)))
      else g.lineTo(x(p.t), y(read(p)))
      prev = p
    }
    g.stroke()
  }
  $('legend').textContent =
    metric === 'rpm'
      ? '虚线为目标 · 横轴 ms'
      : metric === 'ma'
        ? '瞬时采样 · 横轴 ms'
        : '带方向 · 横轴 ms'
  $('caption').textContent =
    [a, b]
      .map(
        (r, i) =>
          (i ? 'B' : 'A') +
          ' ' +
          origin[r.source] +
          ' · ' +
          (r.pi ? 'PI ' + r.kp + ' / ' + r.ki : '开环') +
          ' · ' +
          r.cpr +
          ' CPR' +
          (r.loss ? ' · 衰减 ' + r.loss + '%' : ''),
      )
      .join('　｜　') + '　·　阴影为末段 300–500 ms'
}
function calibrate() {
  const source = $('fitFrom').value,
    c = config()
  const last = runs.findLast((r) => r.source === source)
  const available = runs.filter(
    (r) =>
      (source !== 'MOTOR' || r.session === session) &&
      r.session === last?.session &&
      r.dir === c?.dir &&
      r.cpr === c?.cpr &&
      r.source === source &&
      !r.pi &&
      !r.loss &&
      stats(r)?.complete,
  )
  $('bins').replaceChildren()
  for (const ff of [100, 150, 200]) {
    const r = available.findLast((r) => r.ff === ff)
    const bin = document.createElement('div')
    bin.textContent = ff / 10 + '% PWM'
    const label = document.createElement('b')
    label.textContent = (r ? fixed(stats(r).tail) : '—') + ' rpm'
    bin.append(label)
    $('bins').append(bin)
  }
  proposed = null
  try {
    if (!c) throw Error('请检查台架参数')
    const fitLine = fit(available)
    proposed = fitLine.predict(c.target)
    $('fitMsg').textContent =
      '|rpm| = ' +
      fixed(fitLine.slope * 10, 3) +
      ' × PWM% ' +
      (fitLine.intercept < 0 ? '− ' : '+ ') +
      fixed(Math.abs(fitLine.intercept)) +
      '　R² ' +
      fixed(fitLine.r2, 3) +
      '。' +
      c.target +
      ' rpm 建议前馈 ' +
      proposed / 10 +
      '%。'
  } catch (e) {
    $('fitMsg').textContent = e.message
  }
  $('fitMsg').classList.toggle('warn', !proposed)
  $('useFit').disabled = !proposed || locked || (motorPage && source !== 'MOTOR')
}
function demo() {
  const { calibration, pair } = example(+$('dir').value)
  $('fitFrom').value = 'DEMO'
  append([...calibration, ...pair], ...pair)
  info(
    '演示仿真 · 12 rpm，180 ms 时响应衰减 25%。末段误差为 300–500 ms 的平均绝对误差。只保留最近 180 条试次。',
  )
}
export function addRecord(r) {
  if (!r) return
  r.session = session
  const other = runs.findLast(
    (x) =>
      x.session === session &&
      x.source === r.source &&
      x.target === r.target &&
      x.dir === r.dir &&
      x.ff === r.ff &&
      x.loss === r.loss &&
      x.pi !== r.pi &&
      x.cpr === r.cpr &&
      stats(x).complete,
  )
  const ref = other || replay(r, 0)
  $('fitFrom').value = r.source
  append(other ? [r] : [ref, r], other ? (r.pi ? other : r) : r, other ? (r.pi ? r : other) : ref)
  info(
    '已记录 ' +
      origin[r.source] +
      ' · ' +
      r.points.length +
      ' 点。' +
      (other ? '已匹配同条件的另一模式。' : '已配对无衰减的仿真基线。') +
      ' 结束状态 ' +
      r.outcome,
  )
}
export function setupCompare() {
  $('trace').onchange = compare
  $('a').onchange = $('b').onchange = compare
  $('fitFrom').onchange = calibrate
  for (const k of params) $(k).oninput = calibrate
  $('demo').onclick = demo
  $('quickFit').onclick = () => {
    const c = config()
    if (!c) return
    const a = pick('a'),
      b = pick('b')
    $('fitFrom').value = 'DEMO'
    append(
      [100, 150, 200].map((ff) => replay({ ...c, ff, pi: 0 }, 0, 'DEMO')),
      a,
      b,
    )
  }
  $('useFit').onclick = () => {
    if (proposed && !locked) {
      $('ff').value = proposed / 10
      $('fitMsg').textContent += ' 已填入台架，尚未授权。'
    }
  }
  $('setCpr').onclick = () => {
    try {
      if (locked) return
      $('cpr').value = countScale(+$('counted').value, +$('turns').value)
      $('cprNote').textContent = '已填入 ' + $('cpr').value + ' 计数/转，先重新做开环。'
      calibrate()
    } catch (e) {
      $('cprNote').textContent = e.message
    }
  }
  for (const b of document.querySelectorAll('[data-ff]'))
    b.onclick = () => {
      $('pi').value = 0
      $('ff').value = b.dataset.ff
      $('loss').value = 0
      calibrate()
    }
  $('defaults').onclick = () => resetFields()
  $('baseline').onclick = () => {
    const a = pick('a'),
      b = replay(a, 0)
    append([b], a, b)
    info('仿真基线使用 A 的参数，固定 11 V 标称模型，不复制实际负载。')
  }
  $('import').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const f = $('file').files[0]
    if (!f) return
    try {
      if (f.size > 2500000) throw Error('CSV 超出 2.5 MB')
      const list = importRuns(await f.text(), +$('target').value)
      if (locked) throw Error('请在点动结束后重新导入')
      const a = list.findLast((x) => x.source === 'FILE') || list.at(-1),
        b = replay(a, 0)
      $('fitFrom').value = a.source
      append([...list, b], a, b)
      info(
        '已导入 ' +
          list.length +
          ' 组，A 优先选取末次实板标记记录，B 为按 A 参数计算的仿真基线。来源由文件声明，未独立核验。',
      )
    } catch (e) {
      info(e.message, true)
    }
    $('file').value = ''
  }
  $('save').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv(runs)], { type: 'text/csv' }))
    a.download = 'SIM10-M1.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  }
  new ResizeObserver(() => {
    if (runs.length) draw(pick('a'), pick('b'))
  }).observe($('pairPlot'))
  demo()
}
function resetFields() {
  for (const k of params)
    $(k).value = k === 'ff' ? (motorPage ? 10 : defaults.ff / 10) : defaults[k]
  if (motorPage) {
    $('kp').value = 2
    $('ki').value = 0
  }
  $('loss').value = 0
  calibrate()
}
export function locks(busy, physical) {
  if (physical !== motorPage) {
    motorPage = physical
    session++
    $('fitFrom').value = physical ? 'MOTOR' : 'SIM'
    resetFields()
    if (physical) $('ff').value = '10'
  }
  if (busy === locked && $('quickFit').disabled === (physical || busy)) return
  locked = busy
  for (const k of [
    ...params,
    'setCpr',
    'defaults',
    'loss',
    'import',
    'baseline',
    'fitFrom',
    'save',
  ])
    $(k).disabled = busy
  for (const b of document.querySelectorAll('[data-ff]')) b.disabled = busy
  $('demo').disabled = $('quickFit').disabled = busy || physical
  $('lossLabel').hidden = physical
  calibrate()
}
