// SIM 36 electrical plant, SI units. All limits are test hypotheses, not BMS firmware.
import { clamp, dist, plan } from './sim.mjs'
import { wrap, guard } from './drive35.mjs'
export const STAGE = { x: 1.61, y: 1.57, a: Math.PI }
export const thresholds = Object.freeze({
  cutV: 10.2,
  maxV: 12.6,
  limitA: 3,
  tripA: 3.35,
  dischargeA: 7.5,
  maxC: 44,
  minC: 4,
  critical: 0.12,
  reserve: 0.2,
  imbalance: 0.09,
  timeout: 11520,
})
const ocv = (s) => 10.35 + 1.8 * s + 0.45 * s ** 8
const integral = (s) => 10.35 * s + 0.9 * s * s + 0.05 * s ** 9
export function checkConfig(c) {
  for (const [k, a, b] of [
    ['soc', 0, 100],
    ['health', 60, 100],
    ['target', 55, 98],
    ['ambient', -10, 50],
    ['offset', -55, 55],
    ['yaw', -6, 6],
  ]) {
    guard(Number.isFinite(c?.[k]) && c[k] >= a && c[k] <= b, '能源设置超界 · ' + k)
  }
  guard(Object.hasOwn(faults, c.fault), '未知故障选项')
  return c
}
export const faults = {
  none: '无故障',
  blink: '标记短时遮挡',
  blind: '标记持续遮挡',
  wrong: '错误充电桩编码',
  blocked: '返航通道封闭',
  offset: '首次单边接触',
  detach: '充电中触点松脱',
  outage: '市电短时中断',
  blackout: '市电持续中断',
  hot: '模拟电池过温',
  cold: '低温禁止充电',
  high: '充电端过压',
  over: '充电过流',
  reverse: '极性反接',
  cell: '电芯压差异常',
  probe: '温度传感器异常',
  stuck: '继电器粘连',
  timeout: '充电超时',
  sag: '载物电压骤降',
  aging: '载物时修正可用电量',
  lost: '离桩定位丢失',
  mixed: '短暂遮挡、断电和松脱',
}
export const powerConfig = (overrides = {}) =>
  checkConfig({
    soc: 19,
    health: 100,
    target: 85,
    ambient: 24,
    offset: 14,
    yaw: 2,
    fault: 'none',
    ...overrides,
  })
export class Battery {
  constructor(c) {
    this.cfg = checkConfig(c)
    this.soc = c.soc / 100
    this.ah = (5.2 * c.health) / 100
    this.r = 0.085 * (100 / c.health) ** 1.4
    this.temp = c.ambient
    this.initial = this.energy
    this.used = 0
    this.stored = 0
    this.loss = 0
    this.input = 0
    this.service = 0
    this.removed = 0
    this.load = 0
    this.current = 0
    this.voltage = ocv(this.soc)
    this.peak = 0
    this.low = this.voltage
    this.high = this.voltage
    this.hottest = this.temp
    this.average = 22
    this.seconds = 0
    this.movingWh = 0
    this.meters = 0
    this.on = false
    this.isolated = false
    this.session = 0
    this.cause = ''
  }
  get energy() {
    return this.ah * integral(this.soc)
  }
  get remaining() {
    return Math.max(0, this.energy - this.ah * integral(thresholds.critical))
  }
  get duration() {
    return (this.remaining / Math.max(1, this.average)) * 60
  }
  get range() {
    return this.remaining / Math.max(0.036, this.meters > 2 ? this.movingWh / this.meters : 0.045)
  }
  get eta() {
    if (this.soc >= this.cfg.target / 100) return 0
    let s = this.soc,
      seconds = 0
    while (s < this.cfg.target / 100 - 1e-8) {
      const ds = Math.min(0.005, this.cfg.target / 100 - s)
      seconds += (3600 * ds * this.ah) / Math.max(0.03, Math.min(3, (12.57 - ocv(s + ds * 0.5)) / this.r))
      s += ds
    }
    return seconds / 60
  }
  get balance() {
    return this.initial + this.input - this.energy - this.used - this.loss - this.service - this.removed
  }
  trip(why) {
    this.on = false
    this.isolated = true
    this.current = 0
    this.load = 0
    this.cause = why
    throw Error(why)
  }
  check(ok, why) {
    if (!ok) this.trip(why)
  }
  open() {
    this.on = false
    this.current = 0
    this.load = 0
    this.voltage = ocv(this.soc)
  }
  drainTo(s) {
    const old = this.energy
    this.soc = Math.min(s, this.soc)
    this.removed += old - this.energy
  }
  flow(amps, dt) {
    this.check(Number.isFinite(amps) && Number.isFinite(dt) && dt > 0 && dt <= 2, '采样异常')
    const old = this.energy
    this.soc = clamp(this.soc - (amps * dt) / (3600 * this.ah), 0, 1)
    const du = old - this.energy,
      heat = (amps * amps * this.r * dt) / 3600
    if (amps >= 0) this.used += du - heat
    else {
      this.stored -= du
      this.input += -du + heat
    }
    this.loss += heat
    this.temp += ((amps * amps * this.r - 0.31 * (this.temp - this.cfg.ambient)) * dt) / 510
    this.hottest = Math.max(this.hottest, this.temp)
    this.voltage = ocv(this.soc) - amps * this.r
    this.low = Math.min(this.low, this.voltage)
    this.high = Math.max(this.high, this.voltage)
    this.current = amps
    this.load = this.voltage * amps
    return du
  }
  consume(watts, dt, distance = 0, active = true) {
    this.check(!this.on && !this.isolated, '充电与行走互锁')
    const v = ocv(this.soc),
      disc = v * v - 4 * watts * this.r
    this.check(Number.isFinite(watts) && watts >= 0 && disc >= 0, '动力过载')
    const a = (2 * watts) / (v + Math.sqrt(disc))
    this.check(a <= thresholds.dischargeA, '放电过流')
    const du = this.flow(a, dt)
    this.check(this.voltage >= thresholds.cutV && this.soc > thresholds.critical, '电池电压或余量过低 · 锁停')
    this.check(this.temp < 55, '放电过温')
    this.peak = Math.max(this.peak, watts)
    if (active) {
      this.average += (watts - this.average) * (1 - Math.exp(-dt / 55))
      this.seconds += dt
      if (distance > 1e-7) {
        this.meters += distance
        this.movingWh += du
      }
    }
  }
  charge(dt, s) {
    const t = thresholds
    this.check(!this.isolated && s.idle && s.empty && s.contacts && s.identity, '充电准入条件失效')
    this.check(s.polarity, '极性错误')
    this.check(
      Number.isFinite(s.temp) && Number.isFinite(s.voltage) && Number.isFinite(s.delta),
      '电池采样异常',
    )
    this.check(s.temp < t.maxC && s.temp > t.minC, '充电温度越界')
    this.check(s.voltage <= t.maxV && s.voltage >= t.cutV, '充电电压越界')
    this.check(Math.abs(s.delta) <= t.imbalance, '电芯压差过大')
    this.check(this.session + dt <= t.timeout, '充电超时')
    const request = Math.min(t.limitA, (12.57 - ocv(this.soc)) / this.r)
    const actual = request + (s.extraA ?? 0)
    this.check(actual > 0 && actual <= t.tripA, '充电过流')
    this.on = true
    this.session += dt
    this.mode = request >= t.limitA ? '恒流' : '恒压'
    this.flow(-actual, dt)
    // Housekeeping is powered from the station while the contactor is closed.
    this.input += (4.2 * dt) / 3600
    this.service += (4.2 * dt) / 3600
    this.check(this.voltage < t.maxV && this.soc < 1, '充电达到保护上限')
  }
  snapshot() {
    return {
      soc: this.soc * 100,
      wh: this.energy,
      w: this.load,
      a: this.current,
      v: this.voltage,
      temp: this.temp,
      on: this.on,
      mins: this.duration,
      range: this.range,
      eta: this.eta,
      used: this.used,
      input: this.input,
      mode: this.on ? this.mode : this.isolated ? '锁定' : '放电',
    }
  }
}
export function drawPower(h, before) {
  const ds = dist(h.p, before),
    da = Math.abs(wrap(h.p.a - before.a))
  const moving = ds / 0.005,
    turn = da / 0.005
  const floor =
    h.cfg.terrain === '混合'
      ? h.p.x < 2
        ? 1
        : h.p.x < 5
          ? 1.42
          : 0.94
      : h.cfg.terrain === '地毯'
        ? 1.42
        : h.cfg.terrain === '瓷砖'
          ? 0.94
          : 1
  const work = h.arms.reduce(
    (w, a, i) =>
      w +
      Math.abs(a.angle - before.arms[i].angle) * 0.004 +
      Math.abs(a.slide - before.arms[i].slide) * 0.18 +
      Math.abs(a.gap - before.arms[i].gap) * 0.022,
    0,
  )
  const idle = 11.6 + (h.remote ? 1.8 : 0)
  const motor = floor * (Math.min(26, moving * 35) + Math.min(15, turn * 5.5))
  const arms = (h.lifting ? (h.partner ? 8 : 4.2) : 0) + Math.min(14, work / 0.005)
  return { watts: idle + motor + arms, ds }
}
export function estimate(h) {
  const b = h.pack
  const route = plan(h.drive35.pose, h.guide ?? STAGE, h.costMap()).path
  if (!route.length) return { distance: null, required: null, threshold: 0.24 }
  let d = 0,
    turn = 0,
    a = h.drive35.pose.a
  for (let i = 1; i < route.length; i++) {
    const u = route[i - 1],
      v = route[i],
      heading = Math.atan2(v.y - u.y, v.x - u.x)
    d += dist(u, v)
    turn += Math.abs(wrap(heading - a))
    a = heading
  }
  turn += Math.abs(wrap(Math.PI - a))
  const perMeter = clamp(b.meters > 2 ? b.movingWh / b.meters : 0.043, 0.036, 0.085)
  const required = 1.45 * (d * perMeter + turn * 0.01 + 0.28)
  return { distance: d, required, threshold: thresholds.reserve + required / (b.ah * 11.1) }
}
