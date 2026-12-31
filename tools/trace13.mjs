import { House, rooms, archive } from '../web/house13.mjs'
import { dist } from '../web/sim.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const save = (name, body) =>
  writeFileSync(new URL('../docs/SIM13' + name + '.csv', import.meta.url), '\ufeff' + body)
const table = [
  [
    '起点',
    '终点',
    '耗时_s',
    '终点偏差_mm',
    '编码器_RMSE_mm',
    '编码器IMU_RMSE_mm',
    '融合_RMSE_mm',
    '最小人车中心距_m',
    '礼让次数',
    '绕行次数',
    '碰撞',
    '已观测_pct',
  ],
]
const cold = [['模拟搬动', '恢复耗时_s', '位置误差_mm', '角度误差_deg', '扫描匹配_pct']]
function record(h, start, end) {
  let i = 0
  while (h.busy && i++ < 8500) h.step()
  const r = h.r,
    s = h.samples
  const error = dist(r.truth, rooms[end]) * 1000
  const rms = (k) => Math.sqrt(s.reduce((sum, v) => sum + v[k] ** 2, 0) / s.length)
  const row = [
    start,
    end,
    s.length * 0.02,
    error,
    rms(7),
    rms(6),
    rms(5),
    isFinite(h.min) ? h.min : '',
    h.tracker.count,
    h.tracker.detours,
    r.physics.collisions + h.contacts,
    r.slam.percent,
  ]
  table.push(row.map((x) => (typeof x === 'number' ? +x.toFixed(3) : x)))
  console.log(table.at(-1).join(','))
  assert.ok(h.ready && !h.busy && s.length > 0 && error < 20 && h.visited.at(-1) === end)
  assert.equal(r.physics.collisions + h.contacts, 0)
}
const h = new House()
h.command('授权全屋建图')
record(h, '全屋建图', '客厅')
const data = h.save()
archive(data)
if (process.argv.includes('--example'))
  writeFileSync(
    new URL('../web/example13.mjs', import.meta.url),
    'export default ' + JSON.stringify(data) + '\n',
  )
h.dispose()
for (const from of Object.keys(rooms))
  for (const name of Object.keys(rooms)) {
    if (from === name) continue
    const run = new House(data),
      r = run.r
    run.moveTo(from)
    let i = 0
    while (i++ < 24) {
      run.step()
      if (run.ready && !cold.some((v) => v[0] === from)) {
        const a = r.p.a - r.truth.a
        cold.push([
          from,
          r.time.toFixed(3),
          (1000 * dist(r.p, r.truth)).toFixed(3),
          ((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180) / Math.PI).toFixed(3),
          (100 * r.slam.quality).toFixed(2),
        ])
      }
    }
    assert.ok(run.ready && !run.busy)
    run.command('小砾，授权去' + name, true)
    record(run, from, name)
    if (from === '客厅' && name === '厨房') save('行人绕行', run.csv())
    run.dispose()
  }
assert.equal(cold.length, 5)
save('跨房间汇总', table.map((row) => row.join(',')).join('\r\n'))
save('重新定位', cold.map((row) => row.join(',')).join('\r\n'))

// All directed pairs without resetting the pose or occupancy evidence.
const chain = new House(data)
let last = '客厅'
const continuous = [table[0]]
for (const name of [
  '卧室',
  '书房',
  '厨房',
  '客厅',
  '书房',
  '卧室',
  '厨房',
  '书房',
  '客厅',
  '厨房',
  '卧室',
  '客厅',
]) {
  chain.command('授权去' + name, true)
  record(chain, last, name)
  continuous.push(table.pop())
  last = name
}
chain.dispose()
save('连续导航', continuous.map((row) => row.join(',')).join('\r\n'))
