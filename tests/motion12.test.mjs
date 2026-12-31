import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Motion, deg, experiment, advance, segments, defaults } from '../web/motion12.mjs'
import { trajectory } from '../web/report12.mjs'
import { Workshop } from '../web/physics.mjs'
import { Robot, dist, clearance } from '../web/sim.mjs'
import { Delivery } from '../web/delivery.mjs'
function room(t, mapping = true) {
  const r = new Robot({ mapping })
  r.motion = new Motion(r.p)
  r.physics = new Workshop(r)
  t.after(() => r.physics.dispose())
  r.jobs = new Delivery(r)
  r.sense()
  for (let i = 0; i < 25; i++) r.step(0.02)
  return r
}
function finish(r) {
  let steps = 0,
    min = Infinity
  while (r.run && steps++ < 9100) {
    r.step(0.02)
    min = Math.min(min, clearance(r.truth, r.world))
  }
  assert(!r.run)
  assert.equal(r.physics.collisions, 0)
  assert(min > 0.48)
  assert(r.motion.pwm.every((x) => !x))
}
test('定距直行、倒车和边界参数', () => {
  for (const distance of [0.05, 1.5, 3, -1.25]) {
    const run = experiment({ kind: 'line', distance })
    assert(run.finished && run.endpoint < 0.008)
    assert.equal(Math.sign(run.last.truth.x), Math.sign(distance))
  }
  for (const o of [
    { kind: 'line', distance: 0 },
    { kind: 'turn', angle: 361 },
    { radius: 0.1 },
    { speed: NaN },
    { loss: -1 },
    { kind: 'other' },
  ])
    assert.throws(() => segments({ ...defaults, ...o }))
})
test('转角支持正反方向及完整一圈，不将 360 度截为零', () => {
  for (const angle of [1, -90, 90, 180, -360, 360]) {
    const r = experiment({ kind: 'turn', angle })
    assert(r.finished && Math.abs(deg(r.turn) - angle) < 0.25)
    assert(r.endpoint < 0.006)
  }
})
test('圆弧、矩形、S 与八字，融合和纯里程计同轨对照', () => {
  for (const kind of ['arc', 'rectangle', 's', 'eight']) {
    const x = experiment({ kind })
    assert(x.finished && x.endpoint < 0.01 && x.trackMax < 0.012)
    assert(x.rmse < x.rawRms && Math.abs(deg(x.heading)) < 1)
    assert(x.frames.every((f, i) => f.t === i * 0.02 && f.pwm.every((v) => Math.abs(v) <= 550)))
    assert(x.frames.some((f) => f.i === x.parts.length))
    const lines = trajectory(x).trim().split('\r\n')
    assert.equal(lines.length, x.frames.length + 1)
    assert(lines.every((s) => s.split(',').length === lines[0].split(',').length))
    if (kind === 'eight') {
      assert(Math.max(...x.frames.map((f) => f.turn)) > 6.2)
      assert(Math.abs(x.turn) < 0.02)
    }
  }
})
test('定位器可单独输入里程和角速度，不读取刚体坐标', () => {
  const start = { x: 1, y: 2, a: 0 }
  const m = new Motion(start)
  for (let k = 1; k <= 100; k++) m.sample([50 * k, 60 * k], m.bias)
  assert(Math.abs(m.pose.y - 2) < 1e-5)
  const step = (2 * Math.PI * 0.065) / 6533
  const expected = 2 + 5.5 * 0.38 * (1 - Math.cos((1000 * step) / 0.38))
  assert(Math.abs(m.raw.y - expected) < 1e-10)
  assert.equal(advance(start, 0, Math.PI).a, Math.PI)
})
test('房间精确动作拒绝超限和无效单位，完成后停止并撤销授权', (t) => {
  const r = room(t)
  for (const q of ['前进500厘米', '后退0米', '左转100米', '左转0度', '右转500度']) {
    r.command(q)
    assert.equal(r.run, null)
  }
  for (const cmd of ['前进50厘米', '右转90度', '后退0.5米', '左转90度']) {
    assert.match(r.command(cmd), /授权/)
    finish(r)
    assert.match(r.logs[0].msg, /精准动作完成/)
  }
  assert(dist(r.truth, { x: 1.85, y: 1.85 }) < 0.02)
})
test('分段授权、急停、复位和雷达失联不触发自动重启', (t) => {
  const r = room(t)
  r.command('授权到达')
  assert(!r.run)
  r.command('授权行驶')
  finish(r)
  assert.match(r.logs[0].msg, /本段完成/)
  r.command('左转180度')
  for (let i = 0; i < 35; i++) r.step(0.02)
  r.emergency()
  assert(!r.run && r.lock)
  const p = r.truth
  r.command('前进50厘米')
  for (let i = 0; i < 15; i++) r.step(0.02)
  assert(dist(p, r.truth) < 0.0001 && r.motion.pwm.every((v) => !v))
  r.reset()
  assert(!r.run)
  r.command('前进50厘米')
  r.fault('sensor', false)
  assert(!r.run && !r.ready)
  r.fault('sensor', true)
  assert(!r.run)
})
for (const which of ['激光地图', '动态加障', '预设地图']) {
  test(which + '自主导航在原车间无碰撞到达', (t) => {
    const r = room(t, which !== '预设地图')
    const goal = { ...r.goal }
    r.full = true
    r.command('授权到达')
    if (which === '动态加障') {
      for (let i = 0; i < 60; i++) r.step(0.02)
      const n = r.slam.replans
      r.add({ x: 2.6, y: 2.9 })
      assert(r.slam.replans > n)
    }
    finish(r)
    assert.deepEqual(r.goal, goal)
    assert.match(r.logs[0].msg, /已到达/)
    assert(dist(goal, r.truth) < (r.slam ? 0.012 : 0.03))
    assert(r.motion.rows.length > 500 && r.motion.peak < 0.035)
  })
}
