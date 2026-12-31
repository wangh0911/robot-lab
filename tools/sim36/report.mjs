// Regenerate the reader-facing summary directly from the raw solver traces.
import { readFileSync, writeFileSync } from 'node:fs'
import { Battery, powerConfig, thresholds } from '../../web/energy36.mjs'
const folder = 'docs/SIM36/'
const read = (k) => JSON.parse(readFileSync(folder + k + '.json'))
const long = read('long'),
  demo = read('demo'),
  dock = read('dock'),
  faults = read('faults')
const suite = [long, ...demo, ...dock, ...faults]
const round = (n) => Number(n.toFixed(4))
const forecast = []
for (const health of [100, 80])
  for (const watts of [14, 22, 28]) {
    const p = new Battery(powerConfig({ soc: 85, health }))
    for (let i = 0; i < 330; i++) p.consume(watts, 1)
    const prediction = p.duration,
      startPct = round(100 * p.soc)
    let time = 0
    try {
      while (p.soc > thresholds.critical) {
        p.consume(watts, 1)
        time++
      }
    } catch (e) {
      if (!e.message.includes('过低')) throw e
    }
    forecast.push({
      health,
      watts,
      startPct,
      predictedMin: round(prediction),
      actualMin: round(time / 60),
      errorPct: round(((prediction * 60) / time - 1) * 100),
      endPct: round(p.soc * 100),
    })
  }
const summary = {
  version: 'SIM 36',
  simulationOnly: true,
  deliveries: { tasks: demo.length, finished: demo.filter((r) => r.status === 'ok').length },
  dock: {
    tests: dock.length,
    success: dock.filter((r) => r.status === 'docked').length,
    first: dock.filter((r) => r.attempts === 1 && r.resumed === 1).length,
    ...Object.fromEntries(['maxMm', 'maxDeg', 'maxGap'].map((k) => [k, Math.max(...dock.map((r) => r[k]))])),
  },
  faults: {
    runs: faults.length,
    recovered: faults.filter((r) => r.status === 'docked').length,
    isolated: faults.filter((r) => r.status === 'stop' && r.isolated && !r.on).length,
  },
  long: {
    ...Object.fromEntries(
      [
        'orders',
        'jobs',
        'seconds',
        'distance',
        'physicsSteps',
        'cycles',
        'resumed',
        'collisions',
        'wrong',
        'peakLoad',
        'lowV',
        'maxTemp',
        'closing',
      ].map((k) => [k, long[k]]),
    ),
    afterJob: long.visits.map((v) => v.completed),
  },
  totals: {
    scenarios: suite.length,
    unsafeChargeSteps: suite.reduce((n, r) => n + r.illegal, 0),
    chargingSteps: suite.reduce((n, r) => n + r.chargingSteps, 0),
  },
  forecast,
}
writeFileSync(folder + 'summary.json', JSON.stringify(summary, null, 2) + '\n')
const x = (t) => +(84 + (t / long.seconds) * 938).toFixed(2),
  y = (s) => +(352 - s * 3.1).toFixed(2)
const path =
  long.profile.map(([t, s]) => x(t) + ',' + y(s)).join(' ') +
  ' ' +
  x(long.seconds) +
  ',' +
  y(long.closing.soc)
const times = Array.from({ length: Math.ceil(long.seconds / 1800) }, (_, i) => i * 1800)
const label = (a, b, t, more = '') => '<text x="' + a + '" y="' + b + '" ' + more + '>' + t + '</text>'
const lines = (arr) => arr.join('\n')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="492" viewBox="0 0 1100 492">
<title>小砾连续配送电量与回桩记录</title>
<rect width="1100" height="492" rx="19" fill="#f5f7f3"/>
<g font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="15" fill="#305353">
${label(40, 46, 'SIM 36　/　连续配送电量曲线', 'font-size="24" font-weight="700"')}
${label(1040, 46, long.jobs + ' 趟　·　' + (long.seconds / 3600).toFixed(2) + ' 小时　·　' + long.distance.toFixed(1) + ' m', 'text-anchor="end" font-size="19"')}
${lines(long.visits.map((v) => '<rect x="' + x(v.connected) + '" y="84" width="' + (x(v.finished) - x(v.connected)) + '" height="268" fill="#fce8c5"/>' + label((x(v.connected) + x(v.finished)) / 2, 111, '第 ' + v.completed + ' 趟后补电', 'text-anchor="middle" fill="#89521d"')))}
${lines([0, 20, 40, 60, 80].map((i) => '<path d="M84 ' + y(i) + 'H1022" stroke="#c5d6d1"/>' + label(69, y(i) + 5, i + '%', 'text-anchor="end"')))}
${lines(times.map((t) => label(x(t), 381, t / 60 + ' 分', 'text-anchor="middle"')))}
<path d="M84 ${y(12)}H1022" stroke-dasharray="5 6" stroke="#c55944" stroke-width="1.6"/>
<polyline points="${path}" stroke="#00776d" stroke-linejoin="round" stroke-width="3.4" fill="none"/>
${label(1022, y(long.closing.soc) - 13, long.closing.soc.toFixed(1) + '%', 'text-anchor="end" fill="#00776d" font-weight="700"')}
${label(84, 431, '橙色为补电区间（含中断恢复），红色虚线为 12% 保护线。横轴包含停桩时间。')}
${label(84, 459, '同一仿真场景 · 电池健康度 ' + long.config.health + '% · 补电目标 ' + long.config.target + '% · 软件模型预测，未进行硬件实测', 'fill="#5d7877"')}
</g></svg>`
writeFileSync(folder + 'energy.svg', svg + '\n')
console.log(
  summary.dock,
  summary.faults,
  forecast.map((r) => r.errorPct),
)
