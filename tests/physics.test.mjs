import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, dist } from '../web/sim.mjs'
import { Workshop, REST } from '../web/physics.mjs'
import { startDemo, stages } from '../web/task.mjs'
function setup(t) {
  const r = new Robot()
  r.physics = new Workshop(r)
  r.sense()
  t.after(() => r.physics.dispose())
  return r
}
function tick(r, n) {
  for (let i = 0; i < n; i++) r.step(0.02)
}
test('动态底盘有加速过程，真实接触可挡住未规划的前进', (t) => {
  const r = setup(t),
    p = r.physics
  assert.equal(p.base.isDynamic(), true)
  r.speed = 0.4
  r.drive('前进')
  tick(r, 1)
  assert(p.velocity > 0 && p.velocity < r.speed)
  // Exercise the solver itself with a barrier absent from the navigation map.
  p.fixed(0.09, 0.4, 1, 1.82, 0.2, -1.35)
  tick(r, 50)
  assert(r.p.x < 1.55 && r.p.x > 1.5)
  assert(Math.abs(p.velocity) < 0.01)
})
test('雷达发现新增箱子后取消授权、绕路规划、刹停后不续跑', (t) => {
  const r = setup(t)
  startDemo(r)
  tick(r, 40)
  assert(r.mission)
  const p = r.p
  r.add({ x: 2.25, y: 2.7 })
  assert(!r.run && !r.mission)
  assert.equal(r.known.length, 2)
  tick(r, 40)
  assert(dist(p, r.p) < 0.0001)
  r.remove()
  assert.equal(r.known.length, 0)
})
test('分段授权含制动不超过 60 厘米', (t) => {
  const r = setup(t)
  r.speed = 0.4
  for (let k = 0; k < 12; k++) {
    r.command('授权行驶')
    let travel = 0
    for (let i = 0; i < 605 && r.run; i++) {
      const p = r.p
      r.step(0.02)
      travel += dist(p, r.p)
    }
    assert(travel <= 0.60001, travel.toString())
  }
  assert(dist(r.p, r.goal) < 0.035)
})
test('试块先自由下落，两边夹爪都能以摩擦力抬升并释放', (t) => {
  const r = setup(t)
  for (let i = 0; i < 2; i++) {
    r.arm(i, '摆放试块')
    const st = r.physics.stations[i],
      y = st.body.translation().y
    tick(r, 3)
    assert(st.body.translation().y < y - 0.01)
    tick(r, 27)
    assert(st.supported && Math.abs(st.body.translation().y - REST) < 0.001)
    r.arm(i, '闭合')
    tick(r, 35)
    assert.equal(st.contacts, 2)
    r.arm(i, '抬起')
    tick(r, 65)
    assert(st.held && !st.supported && st.body.translation().y > 0.63)
    r.arm(i, '放下')
    tick(r, 65)
    r.arm(i, '张开')
    tick(r, 40)
    assert(st.supported && !st.held && st.contacts === 0)
    r.arm(i, '清空试块')
  }
})
test('夹爪没有接触的物品不能隔空举起', (t) => {
  const r = setup(t)
  r.physics.place(r.p, 1, 0.18)
  const st = r.physics.stations[1]
  tick(r, 50)
  r.arm(1, '闭合')
  tick(r, 35)
  r.arm(1, '抬起')
  tick(r, 60)
  assert(!st.held && st.contacts === 0 && st.body.translation().y < 0.04)
})
test('演示中急停不会继续执行下一步', (t) => {
  const r = setup(t)
  r.speed = 0.4
  startDemo(r)
  for (let i = 0; i < 1700 && r.mission?.phase !== '抬起试块'; i++) tick(r, 1)
  tick(r, 20)
  const a = r.arms[1].angle
  assert(a > 0 && a < 65)
  r.emergency()
  tick(r, 30)
  r.reset()
  tick(r, 60)
  assert.equal(r.arms[1].angle, a)
  assert(!r.mission && !r.run && !r.completed)
})
test('绕障、对位、夹取、抬起、放回全程无底盘碰撞', (t) => {
  const r = setup(t)
  startDemo(r)
  const phases = new Set()
  for (let i = 0; i < 3000 && r.mission; i++) {
    phases.add(r.mission.phase)
    tick(r, 1)
  }
  const s = r.physics.stations[1]
  assert.deepEqual([...phases], stages)
  assert(r.completed && !r.run && !r.mission && dist(r.p, r.goal) < 0.003)
  assert(s.peak > 0.63 && s.supported && !s.held && s.contacts === 0)
  assert.equal(r.physics.collisions, 0)
  console.log('仿真秒', r.time.toFixed(2), '峰值高度', s.peak.toFixed(3), 'm')
})
