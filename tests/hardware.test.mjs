import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, dist } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery } from '../web/delivery.mjs'
import { profiles, torqueLimit, capacity } from '../web/hardware.mjs'
function scene(t, profile = 'base') {
  const r = new Robot({ mapping: true })
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  r.hw.configure(r, profiles[profile])
  t.after(() => r.physics.dispose())
  return r
}
function tick(r, n) {
  for (let i = 0; i < n; i++) r.step(0.02)
}
test('同指令比较左右滑移、转向、用电与里程，雷达更新不改写履带转数', (t) => {
  let prev
  for (const mode of ['base', 'floor', 'slick']) {
    const r = scene(t, mode)
    r.hw.trial(r)
    tick(r, 70)
    const m = r.hw.trials[0]
    assert.ok(m && Math.abs(m.seconds - 1.2) < 1e-6)
    console.log(mode, JSON.stringify(m))
    assert.equal(r.run, null)
    assert(r.hw.error < 0.7)
    assert(Math.abs(r.hw.belt - (0.065 * (r.physics.roll[0] + r.physics.roll[1])) / 2) < 0.0002)
    if (prev) {
      assert(
        m.travel < prev.travel && m.spin > prev.spin && m.energy > prev.energy && m.yaw < prev.yaw,
      )
      assert(r.hw.odomError > r.hw.error)
    } else assert(Math.abs(m.spin) < 0.001)
    prev = m
  }
})
test('能量按仿真时间积分，5% 自动停车，换电与急停复位不续跑', (t) => {
  const r = scene(t)
  tick(r, 50)
  assert(Math.abs(r.hw.wh * 3600 - r.hw.watts) < 1e-7)
  assert(Math.abs((capacity * (100 - r.hw.soc)) / 100 - r.hw.wh) < 1e-8)
  assert(Math.abs(r.hw.volts * r.hw.amps - r.hw.watts) < 1e-6)
  r.hw.soc = 5.003
  r.hw.trial(r)
  tick(r, 26)
  assert(r.hw.low && r.hw.trials[0].seconds < 1.2)
  assert(!r.ready && !r.run && r.left === 0 && r.right === 0)
  const p = { ...r.truth }
  r.drive('前进')
  r.survey()
  r.arm(0, '抬起')
  tick(r, 20)
  assert(dist(r.truth, p) < 0.0001 && r.arms[0].angle === 0)
  r.emergency()
  r.hw.battery(r, true)
  assert(!r.ready && r.lock)
  r.reset()
  tick(r, 20)
  assert(r.ready && !r.run && dist(r.truth, p) < 0.0001)
})
test('双臂独立测力，超载试块留在台面，卸载后按新口令抬升', (t) => {
  for (const i of [0, 1]) {
    const r = scene(t)
    r.arm(i, '摆放试块')
    tick(r, 30)
    r.hw.configure(r, profiles.heavy)
    r.arm(i, '闭合')
    tick(r, 42)
    const s = r.physics.stations[i]
    assert(s.held && s.supported && r.hw.trip && !r.ready)
    assert(
      Math.abs(s.body.mass() - 0.33) < 0.0001 &&
        r.hw.strain[i] > torqueLimit &&
        r.hw.strain[1 - i] < torqueLimit,
    )
    r.fault('overload', false)
    r.arm(i, '抬起')
    tick(r, 12)
    assert(r.arms[i].angle === 0 && s.supported)
    r.hw.unload(r)
    tick(r, 12)
    assert(r.ready && r.arms[i].angle === 0 && s.supported)
    r.arm(i, '抬起')
    tick(r, 65)
    assert(s.held && r.arms[i].angle === 65 && !s.supported)
  }
})
test('扰动可复现且不把墙面误报为低位货物，错误参数不写入', (t) => {
  const r = scene(t, 'slick')
  const first = r.measurements()
  assert.deepEqual(r.measurements().ranges, first.ranges)
  assert(r.hw.rms > 3 && r.hw.rms < 6)
  tick(r, 8)
  assert.notDeepEqual(first.ranges, r.measurements().ranges)
  assert.equal(r.slam.cargo.length, 0)
  r.hw.configure(r, { ...profiles.heavy, left: NaN })
  assert.equal(r.hw.grams, 0)
  r.survey()
  r.hw.configure(r, profiles.base)
  assert.equal(r.hw.config.left, 18)
  r.emergency()
  assert(!r.run)
})
test('湿滑地面从未知地图探索，保持停车，位置修正有效', (t) => {
  const r = scene(t, 'slick')
  r.survey()
  for (let i = 0; i < 9500 && r.run; i++) r.step(0.02)
  assert(r.slam.finished && r.slam.percent > 75 && !r.run)
  assert(r.hw.maxError < 2 && r.hw.odomError > 50)
  assert.equal(r.physics.collisions, 0)
  assert(r.hw.belt > r.hw.ground * 1.15)
  const csv = r.hw.csv().trim().split('\r\n')
  assert(csv.length > 100 && csv.every((s) => s.split(',').length === 23))
})
test('切换场景延续电量和硬件参数，不继承动作', (t) => {
  const r = scene(t, 'slick')
  r.hw.battery(r, false)
  const next = new Robot({ mapping: true, previousHardware: r.hw })
  assert(!next.ready && next.hw.low && next.hw.config.right === 26)
  assert(!next.run && !next.mission)
  next.hw.battery(next, true)
  assert(next.ready && !next.run)
})

test('带噪规划额外留出一格，保留原有禁行区与地图', (t) => {
  const r = scene(t, 'floor')
  const normal = r.boxes
  const snapshot = normal.blocked.slice()
  const wide = normal.padded()
  assert(wide.blocked.some((b, i) => b && !normal.blocked[i]))
  assert(normal.blocked.every((b, i) => !b || wide.blocked[i]))
  const path = wide.frontier(r.p).path
  assert(path.length > 1 && normal.validRoute(r.p, path))
  assert.deepEqual(snapshot, normal.blocked)
})

test('弯道调整保留起终点且每段通过净空检查', (t) => {
  const r = scene(t)
  r.survey()
  for (let n = 0; n < 9000 && r.run; n++) r.step(0.02)
  const field = r.boxes
  const path = field.plan({ x: 1.35, y: 1.35 }, { x: 6.75, y: 4.05 })
  assert(path.path.length > 2)
  const copy = structuredClone(path.path)
  const adjusted = field.centerBends(path).path
  assert.deepEqual(path.path, copy)
  assert.deepEqual(adjusted[0], copy[0])
  assert.deepEqual(adjusted.at(-1), copy.at(-1))
  assert(adjusted.slice(1).every((p, i) => field.clear(adjusted[i], p)))
  assert(!r.hw.disturbed)
  r.hw.configure(r, { ...profiles.base, left: 10 })
  assert(r.hw.disturbed)
})
