import test from 'node:test'
import assert from 'node:assert/strict'
import { trial } from '../web/rig16.mjs'
import { cases, plan, balance, drive, edges, grasp } from '../web/power16.mjs'
import { batch, suite, csv, verdict } from '../web/report16.mjs'
import { assess } from '../web/design15.mjs'
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' vs ' + b)
test('SIM 15 neutral pose matches the endurance rig; arm mass and side move the centroid', () => {
  const p = plan('slope'),
    b = balance(p),
    ref = assess({ arms: [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0 })), payload: 90 })
  for (const k of ['mass', 'x', 'y', 'z']) near(b[k], ref[k])
  near(b.x, -balance({ ...p, side: 1 }).x)
  assert.ok(balance({ ...p, arm: 600 }, 55).y > b.y)
  assert.ok(edges(p, b, 1).rear < edges(p, b, 0).rear)
  assert.ok(edges(p, b, -2).front < edges(p, b, 0).front)
})
test('Rapier travels uphill, tilts onto a low step and does not teleport across the high edge', () => {
  assert.ok(trial('slope').pass)
  const a = trial('step'),
    b = trial('step', { step: 40 })
  assert.ok(a.pass && a.rows.at(-1).y > 0.01 && a.rows.some((r) => r.pitch > 2))
  assert.ok(!b.pass && b.rows.at(-1).z < 0.68)
  assert.equal(trial('slope', { grade: 14, ground: 'wet' }).trip, '反向滑移')
})
test('rolling resistance increases consumption on level carpet', () => {
  assert.ok(trial('carpet').used > trial('slope', { grade: 0 }).used)
})
test('independent drive, brake distance, steering saturation and support warnings', () => {
  const a = trial('brake'),
    b = trial('brake', { brake: 1.5 })
  assert.ok(a.stopDist > 0 && a.stopDist < b.stopDist && Math.abs(a.rows.at(-1).speed) < 0.008)
  const t = trial('turn')
  assert.ok(t.pass && t.rows.some((r) => r.spin > 1 && r.rollR > r.rollL))
  assert.equal(trial('turn', { turn: 2.6 }).pass, false)
  const risky = trial('brake', { grade: -28, brake: 8, speed: 0.5, angle: 62, grams: 180 })
  assert.ok(risky.minGap < 0 && risky.tip && !risky.pass)
})
test('slip, shoulder overload and motion cycle are separate criteria', () => {
  const r = trial('grip')
  assert.ok(r.pass && r.rows.some((x) => x.objectY > 0.2) && r.rows.at(-1).objectY < 0.03)
  assert.equal(trial('grip', { grams: 500 }).trip, '肩部过载')
  assert.equal(trial('grip', { friction: 0.08 }).trip, '夹持滑移')
  const p = plan('grip')
  assert.ok(grasp(p, balance(p), 0, 2).need > grasp(p, balance(p)).need)
})
test('shaft motor saturation and back EMF constrain torque', () => {
  const p = plan('slope')
  near(drive(0, 100, 12, p).current, 3.5)
  assert.ok(drive(0.45, 100, 12, p).torque < drive(0, 100, 12, p).torque)
})
test('battery and temperature integrate over time without resetting during pauses', () => {
  const a = trial('cycle'),
    b = trial('cycle', { duty: 100 })
  assert.ok(a.seconds > b.seconds && a.trip === '低电量' && a.used >= 48 && a.used < 48.02)
  assert.ok(a.rows.every((r, i) => !i || r.soc <= a.rows[i - 1].soc))
  assert.equal(trial('fault', { fault: 'hot' }).trip, '过热')
})
test('all six injections lock at expected events; timeout uses 100 ms and jam 450 ms', () => {
  for (const [fault, time] of [
    ['stall', 1.8],
    ['link', 1.45],
    ['sensor', 1.35],
    ['left', null],
    ['low', 0],
    ['hot', null],
  ]) {
    const a = trial('fault', { fault })
    assert.equal(verdict(a), '保护触发')
    if (time !== null) near(a.seconds, time)
  }
})
test('inputs, numeric trace and reproducible condition matrix', () => {
  assert.throws(() => plan('slope', { grade: NaN }))
  assert.throws(() => plan('step', { step: -2 }))
  for (const id in cases) {
    const a = trial(id)
    assert.ok(Number.isFinite(a.minGap) && a.rows.length)
    assert.equal(csv(a.rows).split('\r\n').length, a.rows.length + 1)
  }
  const rows = batch()
  assert.equal(rows.length, 93)
  assert.equal(rows.filter((x) => x.result === '保护触发').length, 6)
  assert.ok(rows.some((x) => x.result === '失稳风险'))
  assert.equal(suite.length, rows.length)
})
