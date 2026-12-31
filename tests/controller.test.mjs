import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, dist } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery } from '../web/delivery.mjs'
import { makeCore } from '../web/controller-wasm.mjs'
import { crc16, packet } from '../web/mcu.mjs'
import { profiles } from '../web/hardware.mjs'
import { startDemo } from '../web/task.mjs'
const idle = [0, 1, 0, 0, 1, 0, 0, 0]
function send(c, bytes) {
  let rc = 0
  for (const x of bytes) rc = c.receive_byte(x) || rc
  return rc
}
function scene(t, mapping = true) {
  const r = new Robot({ mapping, mcu: true })
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  t.after(() => r.physics.dispose())
  return r
}
function tick(r, n) {
  for (let i = 0; i < n; i++) r.step(0.02)
}
test('编码前拒绝会回绕的速度、角度和轴数异常，不刷新超时计数', () => {
  const c = makeCore()
  for (const [speed, axes] of [
    [6.5535, idle],
    [0, [...idle.slice(0, 7), 655.35]],
    [NaN, idle],
    [0, idle.slice(1)],
    [0, [...idle, 0, 0]],
  ]) {
    assert.equal(send(c, packet(1, true, true, speed, 0, axes)), -2)
    c.tick20(0, 0, 0, 0, 0)
  }
  assert.equal(c.read_reg(0), 1)
  assert.equal(c.read_reg(4), 0)
})

test('C 固件：乱序、截断、单字节损坏、非法范围、跨 65535 回绕以及重新同步', () => {
  const c = makeCore(),
    rx = (seq) => packet(seq, true, true, 0.28, -0.17, idle)
  assert.equal(crc16(new TextEncoder().encode('123456789')), 0x4b37)
  assert.equal(send(c, rx(65534).slice(0, 13)), 0)
  assert.equal(send(c, rx(65534)), 1)
  assert.equal(send(c, rx(65534)), -3)
  assert.equal(send(c, rx(65533)), -3)
  const bad = rx(65535)
  bad[12] ^= 1
  assert.equal(send(c, bad), -1)
  assert.equal(send(c, packet(65535, true, true, 0, 0, [67, ...idle.slice(1)])), -2)
  assert.equal(send(c, packet(65535, true, false, 0.61, 0, idle)), -2)
  assert.equal(send(c, rx(65535)), 1)
  assert.equal(send(c, rx(0)), 1)
  c.tick20(0, 0, 0, 0, 0)
  assert(c.read_reg(4) > 0 && c.read_reg(5) < 0)
  assert.equal(makeCore().read_reg(4), 0)
})
test('C 固件：重复包不能喂狗，强制禁止立即清零，复位要求新鲜的停车帧', () => {
  const c = makeCore(),
    msg = packet(7, true, true, 0.28, 0.28, idle)
  send(c, msg)
  c.tick20(0, 0, 0, 0, 0)
  for (let i = 0; i < 5; i++) {
    send(c, msg)
    c.tick20(28, 28, 100, 100, 0)
  }
  assert.equal(c.read_reg(0), 1)
  assert.equal(c.read_reg(4), 0)
  send(c, packet(8, true, true, 0.28, 0.28, idle))
  c.tick20(0, 0, 0, 0, 0)
  assert.equal(c.clear_fault(), 0)
  send(c, packet(9, false, true, 0, 0, idle))
  c.tick20(0, 0, 0, 0, 0)
  assert.equal(c.clear_fault(), 1)
  send(c, packet(10, true, true, 0.28, 0.28, idle))
  c.tick20(0, 0, 0, 0, 1)
  assert.equal(c.read_reg(5), 0)
})
test('右侧衰减时 PI 减少偏航，测速来自接地与空转脉冲，日志格式固定', (t) => {
  const rows = []
  for (const loop of [false, true]) {
    const r = scene(t),
      b = r.mcu
    b.loop = loop
    b.loss = true
    r.hw.trial(r)
    tick(r, 58)
    assert(b.counts.every((x) => x > 0))
    if (loop) assert(b.pwm[1] > b.pwm[0])
    tick(r, 8)
    assert.equal(r.run, null)
    assert.ok(
      b
        .csv()
        .trim()
        .split('\n')
        .every((l) => l.split(',').length === 28),
    )
    rows.push(r.hw.trials[0])
  }
  assert(Math.abs(rows[1].yaw) < 0.5 * Math.abs(rows[0].yaw))
  assert(rows[1].travel > rows[0].travel)
})
test('损坏包被丢弃，丢帧 100 ms 刹车，重连后不自动续跑', (t) => {
  const r = scene(t),
    b = r.mcu
  r.survey()
  tick(r, 16)
  b.corrupt = true
  tick(r, 1)
  assert.equal(b.rejected, 1)
  assert.equal(b.age, 20)
  assert(r.run)
  tick(r, 1)
  assert.equal(b.age, 0)
  b.link = false
  tick(r, 4)
  assert.equal(b.age, 80)
  assert(r.run)
  tick(r, 1)
  assert.equal(b.age, 100)
  assert(!r.ready && !r.run)
  assert.deepEqual(b.pwm, [0, 0])
  assert.equal(r.physics.velocity, 0)
  const p = { ...r.truth }
  b.link = true
  tick(r, 4)
  r.drive('前进')
  assert(!r.run)
  b.reset(r)
  tick(r, 15)
  assert(r.ready && !r.run && dist(r.truth, p) < 0.0001)
})
for (const [key, flag] of [
  ['freeze', 2],
  ['jam', 16],
])
  test('独立锁止 ' + key + '，保持急停优先', (t) => {
    const r = scene(t),
      b = r.mcu
    b[key] = true
    r.drive('前进')
    tick(r, 24)
    assert.equal(b.faultBits, flag)
    assert(!r.run && !r.ready)
    assert.deepEqual(b.drive, [0, 0])
    b.reset(r)
    assert(!r.ready)
    r.emergency()
    b[key] = false
    tick(r, 2)
    b.reset(r)
    assert(!b.faultBits && !r.ready && r.lock)
    r.reset()
    assert(r.ready && !r.run)
  })
test('舵机限速，急停保持角度，负载和低电禁止驱动', (t) => {
  const r = scene(t),
    b = r.mcu
  r.head(55, -25)
  r.arm(0, '抬起')
  tick(r, 10)
  assert.equal(r.arms[0].angle, 13)
  assert.equal(b.pulses[0], 1200)
  assert.equal(b.pulses[6], 1995)
  assert.equal(b.pulses[7], 1250)
  r.emergency()
  tick(r, 5)
  assert.equal(r.arms[0].angle, 13)
  r.reset()
  tick(r, 5)
  assert.equal(r.arms[0].angle, 13)
  r.hw.configure(r, profiles.heavy)
  r.arm(1, '摆放试块')
  tick(r, 40)
  r.arm(1, '闭合')
  tick(r, 40)
  assert(r.hw.trip && !r.ready && !b.active)
  r.hw.unload(r)
  r.hw.battery(r, false)
  tick(r, 3)
  assert(!b.active && !r.ready)
})
test('单片机接入预设抓放，完成后禁止再运动', (t) => {
  const r = scene(t, false)
  startDemo(r)
  for (let i = 0; i < 4500 && r.mission; i++) r.step(0.02)
  assert(r.completed, r.logs[0].msg)
  assert(r.physics.stations[1].supported)
  assert(!r.run && !r.mcu.active && !r.mcu.fault)
})
test('电控下的激光探索获得新区域并自行停车', (t) => {
  const r = scene(t)
  r.survey()
  for (let i = 0; i < 9600 && r.run; i++) r.step(0.02)
  assert(r.slam.finished && r.slam.percent > 77)
  assert(!r.mcu.active && !r.run && r.physics.collisions === 0)
})
