import { test } from 'node:test'
import assert from 'node:assert/strict'
import { presets, series, trial, csv, deg, DriveController, zone } from '../web/drive11.mjs'
const baseline = series()
test('默认工况三组独立三维试验，C 兼顾里程与横偏', () => {
  const [a, b, c] = baseline
  assert(a.peak > 1 && a.peak > b.peak && b.peak > 0.38)
  assert(c.peak < 0.02 && Math.abs(c.last.y) < 0.01 && Math.abs(c.last.x - presets.distance) < 0.01)
  assert(Math.abs(deg(c.last.a)) < 1)
  assert(c.last.raw > 2.44)
  for (const r of baseline) {
    assert.equal(r.status, '完成')
    assert(r.frames.every((f, i) => f.t === i * 0.02))
    assert(r.frames.some((f) => f.sliding))
    assert(r.last.pwm.every((v) => v === 0))
    assert(r.frames.every((f) => f.pwm.every((v) => v >= 0 && v <= 550)))
  }
  assert(a.frames.every((f) => f.pwm[0] === f.pwm[1]))
  assert(b.frames.every((f) => f.set[0] === f.set[1]))
  assert(c.frames.some((f) => f.sliding && f.set[1] > f.set[0] + 3))
})
test('电机衰减与触地打滑有不同的观测结果', () => {
  const [a, b, c] = series({ ...presets, slip: 0 })
  assert(a.peak > 0.6 && b.peak < 0.05 && c.peak < 0.015)
  const f = b.frames.find((f) => f.t >= 6)
  assert(Math.abs(f.rpm[0] - f.rpm[1]) < 1 && f.pwm[1] > f.pwm[0])
  const symmetric = trial({ ...presets, loss: 0 }, 1)
  assert(symmetric.frames.every((f) => f.ticks[0] === f.ticks[1]))
  assert(symmetric.peak > 0.4)
  assert(
    symmetric.frames
      .filter((f) => f.sliding)
      .every((f) => f.x >= zone[0] * presets.distance && f.x < zone[1] * presets.distance + 0.01),
  )
})
test('无扰动同 PWM 不跑偏，含陀螺仪误差的纠偏漂移受控', () => {
  const [a, b, c] = series({ ...presets, loss: 0, slip: 0 })
  assert(a.peak < 0.0001 && b.peak < 0.0001)
  assert(c.peak < 0.01)
  assert(c.frames.some((f) => Math.abs(f.y - f.est) > 0.001))
})
test('正反向与左右扰动均可回正，修正方向随弱侧翻转', () => {
  for (const dir of [-1, 1])
    for (const side of [0, 1]) {
      const r = trial({ ...presets, dir, side })
      assert(r.peak < 0.02 && Math.abs(r.last.x - 2.4) < 0.01)
      assert(
        r.frames.some((f) => f.sliding && Math.abs(f.set[side]) > Math.abs(f.set[1 - side]) + 2),
      )
      assert(r.frames.every((f) => f.pwm.every((v) => v * dir >= 0)))
    }
})
test('极端衰减和打滑时仍在输出限制内，主动降速保留差速余量', () => {
  for (const rpm of [18, 38]) {
    const r = trial({ ...presets, rpm, loss: 30, slip: 35 })
    assert.equal(r.status, '完成')
    assert(r.peak < 0.04)
    assert(r.frames.every((f) => f.pwm.every((v) => v <= 550)))
    if (rpm === 38)
      assert(r.frames.some((f) => f.sliding && Math.abs(f.diff) > 4 && Math.max(...f.set) <= 40))
  }
})
test('一侧编码器断线，三种模式在 160 ms 内双侧撤 PWM，保持停车', () => {
  for (const side of [0, 1])
    for (const r of series({ ...presets, side, fault: true })) {
      assert.match(r.status, /编码器失联/)
      const cut = r.frames.findIndex((f) => f.t === r.cutAt)
      const off = r.frames.findIndex((f, i) => i >= cut && f.pwm.every((v) => v === 0))
      assert(off > cut && off - cut <= 8)
      assert(r.frames.slice(off).every((f) => f.pwm.every((v) => v === 0)))
      assert(r.last.x < 0.4)
    }
})
test('相同模拟输入可复现，CSV 包含三组及真实和估计横偏字段', () => {
  assert.deepEqual(baseline[2].frames, trial().frames)
  const rows = csv(baseline).trim().split('\r\n')
  assert.equal(rows.length, 1 + baseline.reduce((s, r) => s + r.frames.length, 0))
  assert(
    rows
      .slice(1)
      .every(
        (row) => row.startsWith('SIM11,') && row.split(',').length === rows[0].split(',').length,
      ),
  )
})
test('控制器只凭码盘和角速度差分修正，拒绝越界参数', () => {
  const c = new DriveController(presets, 2)
  c.calibrate(Array(100).fill(0.01))
  c.sample([0, 0], 0.01)
  assert(Math.abs(c.yaw) < 1e-9)
  assert.throws(() => c.calibrate([]))
  for (let k = 0; k < 50; k++) {
    c.sample([k * 50, k * 50], 0.1)
    c.update()
  }
  assert(c.update().diff < 0)
  for (const bad of [
    { dir: 0 },
    { side: 2 },
    { distance: NaN },
    { rpm: 45 },
    { loss: -1 },
    { slip: 90 },
    { fault: 1 },
  ])
    assert.throws(() => trial({ ...presets, ...bad }))
})
