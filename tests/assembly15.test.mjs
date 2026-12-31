import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../web/vendor/three.module.min.js'
import { makeRobot, poseRobot } from '../web/model.mjs'
import { assess, auditPose } from '../web/design15.mjs'
import { mech as m, dryMass, spread, armPoint } from '../web/spec15.mjs'
import { plates, dxf } from '../web/plates15.mjs'
import { gripper, Workshop } from '../web/physics.mjs'
import { Robot } from '../web/sim.mjs'
import { poseEye } from '../web/sensor.mjs'
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const bounds = (g) => new T.Box3().setFromObject(g, true)
function model() {
  const bot = makeRobot(new T.Scene())
  const r = {
    p: { x: 0, y: 0, a: -Math.PI / 2 },
    pan: 0,
    tilt: 0,
    time: 0,
    arms: [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0 })),
    physics: { roll: [0, 0], base: { translation: () => ({ y: m.hullY }) } },
  }
  r.truth = r.p
  const update = () => {
    poseRobot(bot, r)
    bot.root.updateMatrixWorld(true)
  }
  update()
  return { bot, r, update }
}
test('650 mm datum, loaded and raised envelopes, 2 mm lower-stop clearance', () => {
  const { r, bot, update } = model()
  const b = bounds(bot.root)
  near(b.min.y, 0)
  near(b.max.y, 0.65)
  near(b.max.x - b.min.x, 0.624)
  near(b.max.z - b.min.z, 0.606, 0.001)
  const a = r.arms[0]
  a.slide = m.stroke
  update()
  near(bounds(bot.arms[0].wrist).min.y, 0.002)
  a.slide = 0
  for (let angle = 0; angle <= 65; angle++) {
    a.angle = angle
    update()
    const h = bounds(bot.arms[0].wrist).max.y
    assert.equal(h > 0.65, angle > 58)
  }
  near(bounds(bot.root).max.y, 0.68331, 0.0001)
})
test('rendered finger centres match both Rapier poses over lift, gap and stroke', () => {
  const { bot, r, update } = model()
  Object.assign(r.truth, { x: 1.12, y: 1.61, a: 0.714 })
  for (const i of [0, 1])
    for (const [angle, slide] of [
      [0, 0.218],
      [0, 0.189],
      [0, 0],
      [32, 0],
      [65, 0],
    ])
      for (const gap of [0, 0.12, 1]) {
        Object.assign(r.arms[i], { angle, slide, gap })
        update()
        bot.arms[i].jaws.forEach((j, k) => {
          const { pos } = gripper(r.p, i, angle, (k ? -1 : 1) * spread(gap), slide)
          near(
            j.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(pos.x, pos.y, pos.z)),
            0,
          )
        })
      }
})
test('lens tracks pan/tilt while roof lidar stays horizontal; head clears crossbar, roof and rear post', () => {
  const { r, bot, update } = model(),
    eye = new T.PerspectiveCamera()
  const lens = bot.head.children.at(-1)
  for (let pan = -95; pan <= 95; pan += 5)
    for (let tilt = -45; tilt <= 35; tilt += 5) {
      Object.assign(r, { tilt, pan })
      update()
      const e = poseEye(eye, r)
      const optical = lens.localToWorld(new T.Vector3(0, 0.003, 0))
      near(optical.distanceTo(eye.position), 0)
      near(e.height, eye.position.y)
      const box = bounds(bot.head)
      assert.ok(box.min.y > 0.457 && box.max.y < 0.614 && box.min.z > -0.1695)
    }
})
test('plate holes fit stock including idler slot and agree with DXF', () => {
  for (const p of plates) {
    const file = dxf(p)
    for (const [x, y, d, s = 0] of p.holes) {
      assert.ok(Math.abs(x) + (d + s) / 2 < p.w / 2 && Math.abs(y) + d / 2 < p.h / 2)
    }
    assert.equal(file.split('CIRCLE').length - 1, p.holes.filter((x) => !x[3]).length)
    assert.equal(file.split('ARC').length - 1, 2 * p.holes.filter((x) => x[3]).length)
  }
  near(plates[2].holes[1][3], m.adjust * 1000)
  near(plates[2].holes[1][0] - plates[2].holes[0][0], m.trackSpan * 1000)
})
test('mass budget drives physics; high and supplementary low rays detect different obstructions', () => {
  const r = new Robot()
  r.base = [
    { x: 2, y: 1, w: 0.1, h: 1, z: 0.38 },
    { x: 3, y: 1, w: 0.1, h: 1, z: 0.9 },
  ]
  const w = new Workshop(r)
  try {
    near(w.base.mass(), dryMass, 1e-4)
    near(dryMass, 12)
    near(w.slice(r.p, 0, m.laserY).d, 1.65, 0.001)
    near(w.ray(r.p, 0).d, 0.65, 0.001)
    assert.ok(auditPose(r, null) > 0)
    assert.ok(auditPose(r, { x: 1.7, y: 1.568 }) < 0)
  } finally {
    w.dispose()
  }
})
test('load increases torque; high grade + acceleration and overload flag independent limits', () => {
  const { r } = model()
  const base = assess(r),
    loaded = assess({ ...r, payload: 90 }),
    over = assess({ ...r, payload: 600, grade: 25, accel: 3 })
  near(base.runtime, 96)
  near(loaded.grip.y, 0.247)
  near(armPoint(0, 0.189).y, 0.058)
  near(loaded.opening, 0.128)
  assert.ok(loaded.peak > base.peak && loaded.peak < m.torque && loaded.drive > base.drive)
  assert.equal(over.warnings.length, 2)
})
