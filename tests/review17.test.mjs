import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../web/vendor/three.module.min.js'
import { makeRobot, poseRobot } from '../web/model.mjs'
import { revision } from '../web/model17.mjs'
import { B, belt, plates, plateChecks, parts, mount, wheels, rollers } from '../web/spec17.mjs'
import { trial } from '../web/rig16.mjs'
import { pair, compare, suite, exportPairs } from '../web/compare17.mjs'
import { readFileSync } from 'node:fs'
const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' != ' + b)
test('B fixed masses and paired arms match assembly budget', () => {
  const mass = parts.reduce((s, [, q, m]) => s + q * m, 0)
  close(mass, 12.44)
  close(mass, B.fixed + (2 * B.arm) / 1000)
  const [a, b] = pair(30)
  assert.ok(b.rows[0].cy < a.rows[0].cy)
  close(b.rows[0].cy, 0.19999, 0.00001)
})
test('B belt tangencies and full turn, including flat ground run', () => {
  close(belt.approach, 14.91644, 0.0001)
  close(belt.length, 1120.644, 0.001)
  for (let d = -200; d < 1200; d += 1) {
    const [z, y] = belt.at(d)
    const [Z, Y] = belt.at(d + belt.length)
    close(z, Z)
    close(y, Y)
    assert.ok(y >= 5 - 1e-8)
    for (const [x, v, r] of [...wheels, ...rollers])
      assert.ok(Math.hypot(x - z, v - y) >= r - 5 - 1e-6)
  }
})
test('B installed height, both rollers and all slide positions clear front idler', () => {
  const bot = makeRobot(new T.Scene(), revision)
  const r = {
    truth: { x: 0, y: 0, a: -Math.PI / 2 },
    physics: { roll: [0, 0], base: { translation: () => ({ y: 0.15 }) } },
    time: 0,
    pan: 0,
    tilt: 0,
    arms: [0, 1].map(() => ({ angle: 0, slide: 0, gap: 1 })),
  }
  for (let i = 0; i <= 10; i++) {
    r.physics.roll = [i * 0.04, -i * 0.04]
    r.arms.forEach((a) => (a.slide = i * 0.0218))
    poseRobot(bot, r)
    const box = new T.Box3().setFromObject(bot.root, true)
    close(box.min.y, 0)
    close(box.max.y, 0.65)
    close(box.max.x, 0.312)
    for (const a of bot.arms) {
      const wrist = new T.Box3().setFromObject(a.wrist, true)
      assert.ok(wrist.min.z > 0.262)
      assert.ok(wrist.min.y >= 0.00199)
    }
  }
})
test('B hole spacing, roller axes, matching four spacers, two lower frame posts per side', () => {
  for (const p of plates) {
    const { edge, web } = plateChecks(p)
    assert.ok(edge >= 4.7 && web > 4.9, p.id)
  }
  const holes = B.sidePlate.holes.map(([u, v]) => [u + 1000 * mount.z, v + 1000 * mount.y])
  for (const [z, y] of [...wheels, ...rollers])
    assert.ok(holes.some(([x, h]) => x === z && y === h))
  for (const [x, z] of plates[4].holes.slice(0, 4))
    assert.ok(plates[0].holes.some(([u, v]) => u === x && v === z - 10))
  assert.deepEqual(plates[0].holes.slice(0, 4), plates[1].holes.slice(0, 4))
})
test('20 mm step distinguishes low speed rollback, verifies front side plate clearance on passing run', () => {
  assert.ok(!trial('step', { speed: 0.15, step: 20 }, B).pass)
  assert.ok(trial('step', { speed: 0.15, step: 15 }, B).pass)
  const [a, b] = pair(30)
  assert.ok(!a.pass && b.pass)
  assert.ok(!trial('step', { speed: 0.28, step: 30 }, B).pass)
  let min = Infinity
  for (const v of b.rows) {
    const q = new T.Quaternion(v.qx, v.qy, v.qz, v.qw)
    for (const sign of [-1, 1]) {
      const tip = new T.Vector3(
        sign * mount.x,
        mount.y - B.sidePlate.h / 2000,
        mount.z + B.sidePlate.w / 2000,
      ).applyQuaternion(q)
      if (tip.z + v.z >= 0.68) min = Math.min(min, v.y + tip.y - 0.02)
    }
  }
  assert.ok(min > 0.001 && min < 0.003)
})
test('B drive torque distinguished from joint torque, grip slip still active', () => {
  const [a, b] = pair(68)
  assert.equal(a.trip, '肩部过载')
  assert.ok(b.pass)
  close(b.maxTorque * 1.8, Math.max(...b.rows.map((v) => v.joint)))
  assert.ok(!trial('grip', { grams: 250, friction: 0.1 }, B).pass)
})
test('high arm downhill is marginal even with new contact geometry', () => {
  const [a, b] = pair(49)
  assert.ok(a.tip && b.pass)
  assert.ok(b.minGap > 8 && b.minGap < 9)
})
test('full paired matrix matches saved results and six protective responses', () => {
  const data = suite.map((_, i) => compare(i))
  assert.equal(data.length, 93)
  assert.equal(data.filter((x) => x.change === '改善').length, 10)
  assert.equal(data.filter((x) => x.b.result === '保护触发').length, 6)
  assert.equal(data.filter((x) => x.b.result === '中止').length, 22)
  assert.equal(
    exportPairs(data) === readFileSync(new URL('../docs/SIM17/AB.csv', import.meta.url), 'utf8'),
    true,
  )
})
