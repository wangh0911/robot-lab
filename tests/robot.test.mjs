import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, dist, integrate, plan, CLEAR } from '../web/sim.mjs'
const tick = (r, n = 100) => {
  for (let i = 0; i < n; i++) r.step(0.02)
}
const finish = (r) => {
  for (let i = 0; i < 10000 && r.run; i++) r.step(0.02)
  assert(!r.run)
}
test('上电、规划、否定句和未开放的单次到点均不能起步', () => {
  const r = new Robot(),
    p = { ...r.p }
  for (const cmd of [
    '规划路线',
    '不要前进',
    '小砾请不要授权行驶',
    '授权到达',
    '模型建议：前进',
    '前进后退',
  ]) {
    r.command(cmd)
    tick(r)
    assert.deepEqual(r.p, p)
    assert.equal(r.run, null)
  }
  assert.equal(r.scan.length, 360)
  assert(r.grid.includes(1) && r.grid.includes(2))
})
test('左右履带等速前进、差速转弯、低速手动接管后自动停', () => {
  const r = new Robot(),
    p = r.p
  assert.equal(integrate(p, 0.1, 0.1, 1).x, p.x + 0.1)
  r.command('左转')
  tick(r, 10)
  assert(r.p.a > 0 && r.left < 0 && r.right > 0)
  r.command('右转')
  tick(r, 10)
  assert(Math.abs(r.p.a) < 0.00001)
  r.speed = 0.06
  r.command('授权行驶')
  tick(r, 8)
  r.command('后退')
  assert(!r.run.nav)
  finish(r)
  assert(r.p.x < p.x)
  assert.equal(r.left, 0)
})
test('每段不超过 60 cm，目标坐标固定，到达后静止', () => {
  const r = new Robot(),
    g = { ...r.goal }
  let count = 0
  while (r.status !== '已到达' && count++ < 20) {
    const p = r.p
    r.command('小砾，授权行驶')
    finish(r)
    assert(dist(r.p, p) <= 0.6001)
    assert.deepEqual(r.goal, g)
    const end = r.p
    tick(r)
    assert.deepEqual(r.p, end)
  }
  assert(dist(r.p, g) < 0.035)
  console.log('授权次数', count, '最终误差 m', dist(r.p, g))
})
test('单次到点，记录最窄净空', () => {
  const r = new Robot()
  r.full = true
  r.command('授权到达')
  let min = Infinity
  while (r.run) {
    r.step(0.02)
    for (const b of r.base)
      min = Math.min(
        min,
        Math.hypot(
          Math.max(b.x - r.p.x, 0, r.p.x - b.x - b.w),
          Math.max(b.y - r.p.y, 0, r.p.y - b.y - b.h),
        ),
      )
  }
  console.log('仿真秒', r.time.toFixed(2), '最小中心距 m', min, '误差 m', dist(r.p, r.goal))
  assert(min >= CLEAR)
  assert(dist(r.p, r.goal) < 0.035)
})
test('新障碍立即撤销授权，重新授权后可绕路', () => {
  const r = new Robot(),
    g = { ...r.goal }
  r.full = true
  r.drive('授权到达')
  tick(r, 15)
  const previous = r.path,
    pose = { ...r.p }
  r.add({ x: 2.45, y: 1.25 })
  tick(r)
  assert.deepEqual(pose, r.p)
  assert(!r.run)
  assert.notDeepEqual(previous, r.path)
  assert.deepEqual(g, r.goal)
  assert(r.known.length === 1)
  r.drive('授权到达')
  finish(r)
  assert(dist(r.p, g) < 0.035)
  r.remove()
  assert(!r.known.length)
})
test('窄缝封锁、目标在柜内均不可达', () => {
  const r = new Robot()
  r.drive('前进')
  r.setGoal({ x: 3.5, y: 2 })
  assert(!r.run && !r.path.length)
  r.drive('授权行驶')
  assert(!r.run)
  const gap = [
    { x: 3, w: 0.5, y: 0, h: 2 },
    { x: 3, w: 0.5, y: 2.9, h: 2.5 },
  ]
  assert(!plan(r.p, { x: 5, y: 2.5 }, gap).path.length)
})
test('手动接近障碍先降速再停车，可后退', () => {
  const r = new Robot()
  r.add({ x: 2.6, y: 1.35 })
  r.speed = 0.4
  r.drive('前进')
  tick(r, 42)
  assert(r.left > 0 && r.left < r.speed)
  for (let i = 0; i < 5; i++) {
    r.drive('前进')
    finish(r)
  }
  assert(r.front > 0.13 && r.front < 0.18)
  const p = r.p
  r.drive('后退')
  finish(r)
  assert(r.p.x < p.x)
})
test('急停锁定、雷达故障、过载都阻止再启动，复位不续跑', () => {
  const r = new Robot()
  r.command('前进')
  tick(r, 10)
  r.emergency()
  const p = r.p
  r.command('前进')
  r.arm(0, '抬起')
  r.head(95, 35)
  tick(r)
  assert.equal(r.pan, 0)
  assert.equal(r.arms[0].angle, 0)
  r.fault('sensor', false)
  r.reset()
  assert(r.lock)
  r.fault('sensor', true)
  r.reset()
  tick(r)
  assert(!r.lock)
  assert.deepEqual(p, r.p)
  r.arm(1, '抬起')
  tick(r, 20)
  r.fault('overload', true)
  const a = r.arms[1].angle
  r.drive('前进')
  tick(r)
  r.fault('overload', false)
  tick(r)
  assert.equal(r.arms[1].angle, a)
  assert.deepEqual(p, r.p)
})
test('两侧夹爪独立抓放，抬起时禁止松开，夹持时禁止行驶', () => {
  const r = new Robot()
  for (const i of [0, 1]) {
    const a = r.arms[i]
    r.arm(i, '摆放试块')
    r.arm(i, '闭合')
    tick(r)
    assert.equal(a.item, 'held')
    r.arm(i, '抬起')
    tick(r)
    assert.equal(a.angle, 65)
    assert.equal(r.arms[1 - i].angle, 0)
    r.arm(i, '张开')
    tick(r)
    assert.equal(a.item, 'held')
    r.drive('前进')
    assert(!r.run)
    r.arm(i, '放下')
    tick(r)
    r.arm(i, '张开')
    tick(r)
    assert.equal(a.item, 'table')
    r.arm(i, '清空试块')
  }
})
test('云台限位、目标出视野、回正', () => {
  const r = new Robot()
  assert.match(r.command('你面前有什么'), /红色杯子/)
  r.head(-120, 90)
  assert.equal(r.pan, -95)
  assert.equal(r.tilt, 35)
  assert.deepEqual(r.visible(), [])
  r.command('回正')
  assert(r.visible().length === 2)
})
