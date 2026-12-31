import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chassis20, profile20, transmission } from '../web/profile20.mjs'
import d from '../web/sim20/data.mjs'
import b from '../web/sim20/balance.mjs'
import cad from '../web/sim20/cad.mjs'
import f from '../web/sim20/frame.mjs'
import air from '../web/sim20/air.mjs'
import { trial } from '../web/rig16.mjs'
test('D20 零件重心与几何复核', () => {
  assert.ok(b.made < 11.2 && b.total[0] > 16 && b.total[0] < 17)
  assert.equal(cad.instances.length, 222)
  assert.ok(
    !cad.hits.length && d.sweep.length === 123 && d.sweep.slice(1).every((r) => +r[8] === 0),
  )
  assert.ok(
    d.harness.slice(1).every((r) => +r[6] > 0) && d.ligament.slice(1).every((r) => +r[3] > 0),
  )
  assert.equal(cad.parts.G08.holes.at(-1)[3], 30)
  assert.ok(Math.abs(b.fixed[0] + 2 * b.arm[0] - profile20.mass) < 1e-6)
})
test('D20 扭矩约束和负载边界', () => {
  const worst = (g) =>
    Math.max(...Array.from({ length: 66 }, (_, i) => transmission(i, 0, g).required))
  assert.ok(worst(250) < 0.98 && worst(350) > 0.98 && transmission(0, 0.218, 250, 0.2).clamp > 5)
  assert.ok(trial('slope', { grade: 5 }, chassis20).pass)
  assert.equal(trial('slope', { grade: -20 }, chassis20).trip, '超速中止')
  assert.equal(d.road.length, 100)
})
test('D20 整机有限元与三维热网络守恒', () => {
  assert.equal(f.cases.length, 6)
  assert.ok(f.cases.every((q) => q.residual < 1e-5 && q.minRy > 0 && q.peak > 0 && q.maxu > 0))
  assert.equal(air.length, 20)
  assert.ok(d.thermal.slice(1).every((r) => Math.abs(+r[10]) < 1e-5))
  assert.ok(air.find((q) => q.row[3] === 6 && q.row[1] === 35 && q.row[11]).row[9] < 80)
})
test('D20 授权导航、配送记录及预算加总', () => {
  assert.equal(d.D20导航.length, 5)
  assert.ok(d.D20导航.slice(1).every((q) => +q[4] === 0 && +q[2] < 10))
  const rows = d.D20配送汇总.slice(1)
  assert.equal(
    rows.filter((r) => r[14].startsWith('配送完成') && +r[13] < 5 && +r[12] === 0).length,
    10,
  )
  assert.match(rows.at(-1)[14], /未找到/)
  for (const i of [1, 2])
    assert.equal(
      d.sums.reduce((s, r) => s + r[i], 0),
      d.budget.slice(1).reduce((s, r) => s + +r[3] * r[3 + i], 0),
    )
})
