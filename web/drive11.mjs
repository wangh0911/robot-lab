import { mech as M } from './spec15.mjs'
// SIM 11 is deliberately disconnected from Web Serial. SI units except rpm and PWM ‰.
import { Workshop } from './physics.mjs'
import { TRACK, clamp } from './sim.mjs'
export const start = { x: 2.7, y: 2.7 },
  dt = 0.02,
  radius = M.driveRadius,
  cpr = 6533
const metres = 2 * Math.PI * radius,
  scale = metres / 60
export const presets = { rpm: 30, distance: 2.4, dir: 1, side: 1, loss: 12, slip: 18, fault: false }
export const labels = ['同 PWM', '双路 PI', 'PI + 纠偏']
export const colours = ['#d97927', '#7062c9', '#008877']
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))
export const deg = (x) => (x * 180) / Math.PI
export const zone = [0.3, 0.62]
const dryArms = () => [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0, item: 'none' }))
export function validate(o) {
  for (const [k, min, max] of [
    ['rpm', 18, 38],
    ['distance', 1, 2.4],
    ['loss', 0, 30],
    ['slip', 0, 35],
  ])
    if (!Number.isFinite(o[k]) || o[k] < min || o[k] > max) throw Error('工况参数超出范围')
  if (![1, -1].includes(o.dir) || ![0, 1].includes(o.side) || typeof o.fault !== 'boolean')
    throw Error('方向或侧别错误')
}
// Continuous-drive simulation. No changes to the 500 ms, 20% physical bench.
export class PI {
  integral = 0
  drive(set, measured, closed) {
    if (set === 0) {
      this.integral = 0
      return 0
    }
    const feed = 20 + set / 0.11
    if (!closed) return Math.round(feed)
    const e = set - measured
    const candidate = clamp(this.integral + 60 * e * dt, -170, 170)
    const raw = feed + 6 * e + candidate
    if ((raw <= 550 || e < 0) && (raw >= 0 || e > 0)) this.integral = candidate
    return Math.round(clamp(feed + 6 * e + this.integral, 0, 550))
  }
}
export class DriveController {
  pair = [new PI(), new PI()]
  count = [0, 0]
  rpm = [0, 0]
  lost = [0, 0]
  yaw = 0
  y = 0
  progress = 0
  raw = 0
  speed = 0
  trip = ''
  constructor(o, mode) {
    validate(o)
    if (![0, 1, 2].includes(mode)) throw Error('控制模式错误')
    this.o = { ...o }
    this.mode = mode
  }
  bias = 0
  calibrate(angularRates) {
    if (!angularRates.length || angularRates.some((v) => !Number.isFinite(v)))
      throw Error('陀螺仪零偏样本无效')
    this.bias = angularRates.reduce((s, v) => s + v, 0) / angularRates.length
  }
  // The controller receives only encoder ticks and quantised angular velocity.
  sample(count, gyro) {
    gyro -= this.bias
    const change = count.map((n, i) => n - this.count[i])
    this.count = count.slice()
    this.rpm = change.map((n) => (n * 60) / cpr / dt)
    const dl = (change[0] * metres) / cpr,
      dr = (change[1] * metres) / cpr
    const mean = ((dl + dr) * this.o.dir) / 2
    this.raw += mean
    // With just one belt spinning, the yaw inconsistency measures its wasted travel.
    // Suppress residuals below the encoder resolution, especially during ramps.
    const excess = Math.abs(dr - dl - gyro * dt * TRACK)
    const ds =
      mean -
      (this.mode === 2 && excess > (2 * metres) / cpr ? Math.min(Math.abs(mean), excess / 2) : 0)
    const heading = this.yaw + (gyro * dt) / 2
    this.progress += this.mode === 2 ? ds * Math.cos(heading) : ds
    this.y += ds * Math.sin(heading)
    this.yaw += gyro * dt
    for (const i of [0, 1]) {
      this.lost[i] = this.speed > 8 && !change[i] ? this.lost[i] + 1 : 0
      if (this.lost[i] >= 8) this.trip = (i ? '右' : '左') + '编码器失联'
    }
  }
  update() {
    const { rpm, distance, dir } = this.o
    const remaining = distance - this.progress
    const ramp = 42 * dt
    this.speed = Math.min(
      this.speed + ramp,
      rpm,
      Math.sqrt((2 * 42 * Math.max(0, remaining - 0.003)) / scale),
    )
    if (this.trip || this.speed < 0.4) this.speed = 0
    // Signed differential speed is added after converting from travel to body frame.
    const omega = this.mode === 2 ? -3.8 * this.yaw - 10 * this.y : 0
    const limit = Math.min(this.speed * 0.7, 11)
    const diff = clamp((omega * TRACK) / (2 * scale), -limit, limit)
    const cruise = Math.min(this.speed, 40 - Math.abs(diff))
    const set = [dir * cruise - diff, dir * cruise + diff]
    const pwm = this.pair.map(
      (p, i) => dir * p.drive(Math.abs(set[i]), dir * this.rpm[i], this.mode !== 0),
    )
    return { set, pwm, diff }
  }
}
export function trial(settings = presets, mode = 2) {
  const o = { ...settings }
  const ctrl = new DriveController(o, mode)
  const readGyro = (actual, k) => Math.round((actual + 0.025 + 0.07 * Math.sin(k * 0.31)) * 10) / 10
  ctrl.calibrate(Array.from({ length: 100 }, (_, i) => (readGyro(0, i - 100) * Math.PI) / 180))
  const initial = o.dir === 1 ? 0 : Math.PI
  const p = { ...start, a: initial }
  const state = {
    p,
    truth: p,
    world: [],
    trail: [p],
    arms: dryArms(),
    hw: { config: { left: 0, right: 0 }, travel() {} },
  }
  const rig = new Workshop(state)
  const frames = [],
    shaft = [0, 0],
    ticks = [0, 0],
    roll = [0, 0]
  let atRest = 0,
    status = '超时',
    cutAt = null,
    ended = false
  const snapshot = (t, cmd, sliding, rate) => {
    const q = state.truth
    frames.push({
      t,
      x: q.x - start.x,
      y: q.y - start.y,
      a: wrap(q.a - initial),
      s: ctrl.progress,
      raw: ctrl.raw,
      est: ctrl.y,
      yaw: ctrl.yaw,
      rate,
      set: cmd.set,
      pwm: cmd.pwm,
      rpm: ctrl.rpm,
      ticks: ticks.slice(),
      roll: roll.slice(),
      sliding,
      diff: cmd.diff,
      trip: ctrl.trip,
    })
  }
  try {
    snapshot(0, { set: [0, 0], pwm: [0, 0], diff: 0 }, false, 0)
    for (let k = 1; k <= 1600; k++) {
      const t = k * dt
      const cmd = ctrl.update()
      if (!ctrl.speed) ended = true
      const along = (state.truth.x - start.x) / o.distance
      const sliding = o.slip > 0 && along >= zone[0] && along < zone[1]
      const ground = []
      for (const i of [0, 1]) {
        const duty = cmd.pwm[i]
        const gain = i === o.side ? 1 - o.loss / 100 : 1
        const free = Math.sign(duty) * Math.max(0, Math.abs(duty) - 20) * 0.11 * gain
        let distance = 0
        for (let j = 0; j < 20; j++) {
          shaft[i] += (free - shaft[i]) * 0.04
          distance += shaft[i] * scale * 0.001
        }
        roll[i] += distance / radius
        if (o.fault && i === o.side && t >= 1.5) cutAt ??= t
        else ticks[i] = Math.round((roll[i] * cpr) / (2 * Math.PI))
        ground[i] = (distance / dt) * (sliding && i === o.side ? 1 - o.slip / 100 : 1)
      }
      const before = state.truth.a
      ;[state.left, state.right] = ground
      rig.advance(state, state.arms)
      // Simulated gyro: 0.1°/s quantisation, small residual drift and repeatable ripple.
      const rate = readGyro(deg(wrap(state.truth.a - before)) / dt, k)
      ctrl.sample(ticks, (rate * Math.PI) / 180)
      if (Math.abs(state.truth.y - start.y) > 1.35) ctrl.trip = '越出试验区'
      snapshot(t, cmd, sliding, rate)
      atRest = ended && shaft.every((v) => Math.abs(v) < 0.1) ? atRest + 1 : 0
      if (atRest >= 4) {
        status = ctrl.trip || '完成'
        break
      }
    }
  } finally {
    rig.dispose()
  }
  const last = frames.at(-1)
  const peak = Math.max(...frames.map((f) => Math.abs(f.y)))
  const rms = Math.sqrt(frames.reduce((a, f) => a + f.y ** 2, 0) / frames.length)
  return { frames, last, peak, rms, status, mode, o, cutAt }
}
export function series(o = presets) {
  return labels.map((_, i) => trial(o, i))
}
export function csv(runs) {
  const rows = [
    '来源,模式,方向,设定rpm,里程m,扰动侧,衰减%,滑移%,断线测试,时间s,纵向m,横偏mm,航向deg,编码里程m,控制里程m,估计横偏mm,估计航向deg,角速度deg_s,左目标rpm,右目标rpm,左测速rpm,右测速rpm,左PWM千分比,右PWM千分比,左计数,右计数,差速修正rpm,滑移中,锁止,结局',
  ]
  for (const { frames, mode, o, status } of runs) {
    const meta = [
      'SIM11',
      labels[mode],
      o.dir,
      o.rpm,
      o.distance,
      o.side ? '右' : '左',
      o.loss,
      o.slip,
      +o.fault,
    ]
    for (const f of frames)
      rows.push(
        [
          ...meta,
          f.t.toFixed(2),
          f.x.toFixed(5),
          (f.y * 1000).toFixed(3),
          deg(f.a).toFixed(4),
          f.raw.toFixed(5),
          f.s.toFixed(5),
          (f.est * 1000).toFixed(3),
          deg(f.yaw).toFixed(4),
          f.rate,
          ...[...f.set, ...f.rpm].map((n) => n.toFixed(3)),
          ...f.pwm,
          ...f.ticks,
          f.diff.toFixed(3),
          +f.sliding,
          f.trip,
          status,
        ].join(','),
      )
  }
  return '\ufeff' + rows.join('\r\n') + '\r\n'
}
