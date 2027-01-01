import { Mission36, lab } from './mission36.mjs'
import { STAGE, estimate } from './energy36.mjs'
import { bays, see, ID } from './station36.mjs'
import { dist, plan, clearance } from './sim.mjs'
import { guard, navigate } from './drive35.mjs'
export const bayNames = ['客厅北位', '客厅南位', '卧室西位']
const guideAt = (i) => ({ x: bays[i].x + 0.91, y: bays[i].y })
export const symptoms = {
  normal: '正常作业',
  move: '桩移至卧室',
  shade: '标记暂时遮挡',
  missing: '找不到桩',
  wrong: '编码不匹配',
  stuck: '履带短时卡滞',
  motor: '电机持续堵转',
  loaded: '负载下堵转',
  arm: '机械臂短时卡滞',
  servo: '机械臂持续卡滞',
  hot: '充电过温',
  mix: '移桩、卡滞与恢复',
}
export function configFor(spec) {
  if (spec.scene) return spec.scene
  const c = lab('soak', spec.seed, 2)
  c.orders[0].to = spec.to
  Object.assign(c.items[0], spec.box)
  c.energy = {
    ...c.energy,
    soc: spec.soc,
    health: spec.health,
    bay: spec.bay,
    target: spec.health < 80 ? 75 : 85,
    fault: ['hot', 'wrong'].includes(spec.fault) ? spec.fault : 'none',
  }
  return c
}
// Debounce real command / feedback residuals. A fault injector only modifies the plant.
export class Watch {
  constructor() {
    this.bad = 0
    this.peak = 0
  }
  sample(residual, effort, limit) {
    this.peak = Math.max(this.peak, Math.abs(residual))
    this.bad = effort && Math.abs(residual) > limit ? this.bad + 1 : 0
    return this.bad >= 40
  }
}
export class Duty extends Mission36 {
  constructor(spec) {
    super(configFor(spec), false)
    this.spec = spec
    this.bay = spec.known
    this.diag = []
    this.probes = []
    this.motorWatch = [new Watch(), new Watch()]
    this.armWatch = new Watch()
    this.retries = 0
    this.armRetries = 0
    this.stall = false
    this.motorFrozen = false
    this.budget = estimate(this)
    this.pack.temp = spec.temp
    this.pack.hottest = spec.temp
    this.protect = spec.health < 80
    const d = this.drive35,
      normal = d.integrate.bind(d)
    d.integrate = (p, m) => {
      const demand = d.demand
      const moving = demand.every((v) => v > 0.15)
      if (
        !this.onTrip &&
        !this.escaping &&
        moving &&
        (this.lifting ? this.has('loaded') : this.has('motor') || (this.has('stuck') && !this.retries))
      ) {
        this.motorFrozen = true
      }
      if (this.motorFrozen || this.protect) d.demand = demand.map((v) => (this.motorFrozen ? 0 : v * 0.8))
      const measurement = normal(p, m)
      d.demand = demand
      const residual = demand.map((v, i) => v - d.shaft[i])
      const tripped = this.motorWatch.map((w, i) =>
        w.sample(residual[i], Math.abs(demand[i]) > 0.14 && Math.abs(d.shaft[i]) < 0.025, 0.12),
      )
      if (tripped.some(Boolean) && !this.stall) {
        this.note('M01', '履带速度跟踪失效', { residual, demand, feedback: [...d.shaft] })
        this.stall = true
      }
      return measurement
    }
  }
  get need() {
    // Reserve energy for the longest gap in the daily schedule.
    return super.need || this.pack.soc <= (this.protect ? 0.36 : 0.32)
  }
  get guide() {
    return this.bay == null ? STAGE : guideAt(this.bay)
  }
  has(k) {
    return this.spec.fault === k || (this.spec.fault === 'mix' && ['move', 'arm', 'stuck'].includes(k))
  }
  note(code, text, data = {}) {
    this.diag.push({ at: this.time, code, text, ...data })
    this.phase(7, text)
  }
  *locate(record) {
    const memory = this.bay
    const candidates = [
      memory,
      ...bays
        .map((_, i) => i)
        .filter((i) => i !== memory)
        .sort((a, b) => dist(this.drive35.pose, guideAt(a)) - dist(this.drive35.pose, guideAt(b))),
    ]
    for (const i of candidates) {
      const dest = guideAt(i)
      const trace = { bay: i, at: this.time, readings: [] }
      this.probes.push(trace)
      const route = plan(this.drive35.pose, dest, this.costMap()).path
      if (!route.length) {
        trace.skip = '不可达'
        continue
      }
      const meters = route.slice(1).reduce((s, p, j) => s + dist(p, route[j]), 0)
      guard(this.pack.remaining > 1.45 * (meters * 0.085 + 0.65), '寻桩余量不足')
      this.change('寻桩', '检查 ' + bayNames[i])
      yield* navigate(this, dest, Math.PI)
      let confirmed = 0
      for (let n = 0; n < 5; n++) {
        const m = see(this, this.has('missing') || (this.has('shade') && n < 2))
        trace.readings.push(m?.code || '—')
        record.frames++
        if (m && m.code !== ID) throw Error('充电桩编码不匹配')
        if (!m) record.misses++
        confirmed =
          m && Math.abs(m.cross) < 0.085 && Math.abs(m.angle) < 0.25 && Math.abs(m.range - 0.91) < 0.085
            ? confirmed + 1
            : 0
        if (confirmed >= 2) {
          this.bay = i
          this.note('B02', '连续两帧确认 ' + bayNames[i], { old: memory, bay: i })
          return
        }
        yield* this.wait(0.12)
      }
      this.note('B01', bayNames[i] + ' 未确认，换位搜索')
    }
    throw Error('已检查所有候选位，未识别到充电桩')
  }
  *nav(goal, a = 0) {
    for (;;) {
      for (const step of super.nav(goal, a)) {
        yield step
        if (this.stall) break
      }
      if (!this.stall) return
      this.drive35.command(0, 0)
      guard(!this.lifting && !this.held && !this.onTrip, '载物时电机异常，保持夹持待援')
      guard(!this.retries, '电机复测仍堵转，停止脱困')
      this.retries++
      this.motorFrozen = false
      this.stall = false
      this.escaping = true
      yield* this.halt()
      const d = this.drive35,
        start = { ...d.pose }
      this.note('M02', '检查后方净空，低速后退')
      this.cruising = true
      for (let n = 0; dist(start, d.pose) < 0.105; n++) {
        guard(n < 420, '脱困后退超时')
        const p = { x: d.pose.x - 0.06 * Math.cos(d.pose.a), y: d.pose.y - 0.06 * Math.sin(d.pose.a) }
        guard(
          clearance(p, this.costMap()) > 0.505 && !d.tracks.some((t) => dist(t, p) < t.r + 0.93),
          '后方净空不足，取消脱困',
        )
        d.command(-0.095, 0)
        yield
      }
      yield* this.halt()
      this.escaping = false
      d.reroutes++
      this.note('M03', '后退完成，重新规划', { meters: dist(start, d.pose) })
    }
  }
  *joint(a, angle, slide, speed = 0.09) {
    for (;;) {
      let jam = false
      for (const _ of super.joint(a, angle, slide, speed)) {
        const requested = a.slide
        if (
          this.frozenSlide == null &&
          !this.lifting &&
          slide > 0.04 &&
          requested > 0.002 &&
          (this.has('servo') || (this.has('arm') && !this.armRetries))
        )
          this.frozenSlide = requested
        if (this.frozenSlide != null) a.slide = this.frozenSlide
        if (this.armWatch.sample(requested - a.slide, true, 0.004)) {
          jam = true
          break
        }
        yield
      }
      if (!jam) return
      this.note('A01', '机械臂行程跟踪偏差', { side: this.arm, mm: 1000 * this.armWatch.peak })
      guard(!this.held && !this.lifting && !this.armRetries, '机械臂行程异常，保持制动待援')
      this.armRetries++
      this.frozenSlide = null
      this.armWatch.bad = 0
      this.note('A02', '空载回缩复位，降速复试')
      yield* super.joint(a, a.angle, 0, 0.04)
      speed = 0.045
    }
  }
  snapshotFrame() {
    this.tape = []
    super.saveFrame()
    const f = this.tape[0]
    this.tape = null
    return f
  }
}
