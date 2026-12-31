import { mech as M, armTorque } from './spec15.mjs'
// Experimental parameters, not component ratings. The controller receives only
// encoder travel, measured ranges and interlock status, never telemetry truth.
export const profiles = {
  base: { name: '基准', left: 0, right: 0, noise: 0, extra: 0 },
  floor: { name: '日常地面', left: 4, right: 6, noise: 4, extra: 0 },
  slick: { name: '湿滑地面', left: 18, right: 26, noise: 8, extra: 0 },
  heavy: { name: '超载试验', left: 0, right: 0, noise: 0, extra: 250 },
}
export const torqueLimit = M.torque
export const capacity = M.wh
const csvLabels =
  '仿真秒,左滑移%,右滑移%,测距扰动mm,附加质量g,电量%,本段耗电Wh,功率W,电压V,电流A,左指令m/s,右指令m/s,地速m/s,履带累计m,接地累计m,纯里程误差cm,定位误差cm,测距均方根mm,左载荷g,右载荷g,左力矩Nm,右力矩Nm,状态'
const rounded = (x) => Number(x.toFixed(5))
export class Hardware {
  constructor(previous) {
    this.config = { ...(previous?.config ?? profiles.base) }
    this.soc = previous?.soc ?? 100
    this.trials = previous?.trials ?? []
    this.trip = false
    this.watts = 7
    this.volts = 12.6
    this.amps = 0
    this.strain = [0, 0]
    this.mass = [0, 0]
    this.rms = 0
    this.restart()
  }
  trial(r) {
    if (!r.ready || r.run || r.mission || r.jobs?.busy) return r.log('请先停车，解除故障并结束任务')
    const message = r.drive('前进')
    if (r.run)
      this.start = {
        run: r.run,
        ground: this.ground,
        belt: this.belt,
        wh: this.wh,
        a: r.truth.a,
        speed: r.speed,
        dt: 0,
      }
    return message
  }
  endTrial(r) {
    const v = this.start
    if (!v) return
    const a = r.truth.a - v.a
    this.trials.unshift({
      name: r.mcu
        ? (r.mcu.loop ? '闭环' : '开环') + (r.mcu.loss ? '·右衰减' : '·' + this.config.name)
        : this.config.name,
      travel: (this.ground - v.ground) * 100,
      spin: (this.belt - v.belt - (this.ground - v.ground)) * 100,
      yaw: (Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI,
      energy: (this.wh - v.wh) * 1000,
      seconds: v.dt,
      speed: v.speed,
    })
    this.trials.length = Math.min(this.trials.length, 4)
    this.start = null
  }
  restart() {
    this.belt = this.ground = this.wh = this.peak = this.maxError = this.next = 0
    this.rows = []
  }
  get disturbed() {
    const { left, right, noise } = this.config
    return left > 0 || right > 0 || noise > 0
  }
  get low() {
    return this.soc <= 5
  }
  get fault() {
    return this.low ? '低电保护' : this.trip ? '负载超限' : ''
  }
  get grams() {
    return this.config.extra
  }
  // Uniform, deterministic per beam and simulation tick. No global RNG state.
  perturb(i, t) {
    if (!this.config.noise) return 0
    let h = Math.imul(Math.round(t * 50) + 13, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
    return ((((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1) * this.config.noise) / 1000
  }
  configure(r, values) {
    if (
      r.run ||
      r.mission ||
      r.jobs?.busy ||
      r.arms.some(
        (a) =>
          a.item === 'held' || a.open !== a.gap || a.target !== a.angle || a.extension !== a.slide,
      )
    )
      return r.log('请先停车、放下物品并结束任务')
    if (
      !values ||
      !['left', 'right', 'noise', 'extra'].every(
        (k, i) =>
          Number.isInteger(values[k]) && values[k] >= 0 && values[k] <= [35, 35, 20, 300][i],
      )
    )
      return r.log('硬件参数超出仿真范围')
    const preset = Object.values(profiles).find((p) =>
      ['left', 'right', 'noise', 'extra'].every((k) => values[k] === p[k]),
    )
    this.config = {
      left: values.left,
      right: values.right,
      noise: values.noise,
      extra: values.extra,
      name: preset?.name ?? '自定义',
    }
    this.updateMass(r)
    this.restart()
    return r.log('已应用' + this.config.name + ' · 本段计量已清零，未启动')
  }
  updateMass(r) {
    for (const s of [...(r.physics?.stations || []), ...(r.jobs?.items || [])])
      if (s) {
        s.cube.setMass(s.nominal + this.grams / 1000)
        s.body.recomputeMassPropertiesFromColliders()
        s.body.wakeUp()
      }
  }
  unload(r) {
    if (!this.trip) return r.log('当前没有超载保护')
    if (r.run || r.mission) return r.log('请先停车')
    this.config = { ...this.config, extra: 0, name: '已卸配重' }
    this.updateMass(r)
    this.trip = false
    this.loads(r)
    return r.log('已移除仿真配重，保持停车。请检查其他故障并重新授权')
  }
  battery(r, full) {
    if (
      full &&
      (r.run ||
        r.mission ||
        r.arms.some((a) => a.open !== a.gap || a.target !== a.angle || a.extension !== a.slide))
    )
      return r.log('请先停车并停止双臂动作')
    r.stop()
    this.soc = full ? 100 : 4
    this.next = 0
    this.wasLow = this.low
    const msg = r.log(
      full ? '已模拟换电 · 保持停车，需重新授权' : '低电保护 · 已停车，保持夹持，请模拟换电',
    )
    this.tick(r, 0)
    return msg
  }
  // The mean absolute track travel includes in-place rotation on both sides.
  travel(l, r, dl, dr) {
    this.ground += (Math.abs(l) + Math.abs(r)) / 2
    this.belt += (Math.abs(dl) + Math.abs(dr)) / 2
  }
  loads(r) {
    for (let i = 0; i < 2; i++) {
      const a = r.arms[i],
        j = r.jobs
      const s = j?.arm === i && j.target?.held ? j.target : r.physics?.stations[i]
      const mass = s?.held ? s.body.mass() : 0
      this.mass[i] = mass * 1000
      this.strain[i] = r.chassis ? r.chassis.torque(a.angle,a.slide,mass) : armTorque(a.angle,mass)
    }
  }
  tick(r, dt, prev) {
    this.loads(r)
    if (this.start?.run === r.run && this.start) this.start.dt += dt
    const c = this.config
    // Lumped losses: auxiliary electronics, track motion, skid steering,
    // arm holding current and actuator movement. Watts integrated in sim time.
    const l = r.mcu?.drive[0] ?? r.left,
      h = r.mcu?.drive[1] ?? r.right
    const drive = r.mcu
      ? (this.volts * (r.mcu.current[0] + r.mcu.current[1])) / 1000
      : 24 * (Math.abs(l) * (1 + c.left / 100) + Math.abs(h) * (1 + c.right / 100)) +
        10 * Math.abs(h - l)
    let arms = 0
    for (let i = 0; i < 2; i++) {
      const a = r.arms[i],
        b = prev?.[i],
        tau = this.strain[i]
      arms += 0.75 * tau * tau + (this.mass[i] ? 1.5 : 0)
      if (dt && b)
        arms +=
          ((tau * Math.abs(a.angle - b.angle) * Math.PI) / 180 +
            (0.18 + this.mass[i] / 1000) * 9.81 * Math.abs(a.slide - b.slide)) /
            0.45 /
            dt +
          Math.abs(a.gap - b.gap) / dt
    }
    this.watts = this.soc > 0 ? 7 + drive + arms : 0
    const used = Math.min((this.soc / 100) * capacity, (this.watts * dt) / 3600)
    this.wh += used
    this.soc = Math.max(0, this.soc - (used * 100) / capacity)
    const open = 10.8 + (1.8 * this.soc) / 100
    this.volts = (open + Math.sqrt(open * open - 4 * 0.08 * this.watts)) / 2
    this.amps = this.watts / this.volts
    this.peak = Math.max(this.peak, this.watts)
    if (
      !this.trip &&
      this.strain.some((v, i) => v > (r.chassis?.limit ?? torqueLimit) && r.arms[i].open === r.arms[i].gap)
    ) {
      this.trip = true
      r.stop('负载超限 · 已停止抬升，请在硬件实验中卸下配重')
      this.next = 0
    }
    if (this.low && !this.wasLow) {
      r.stop('低电保护 · 已停车，保持夹持，请模拟换电')
      this.next = 0
    }
    this.wasLow = this.low
    const error = (p) => 100 * Math.hypot(p.x - r.truth.x, p.y - r.truth.y)
    this.odomError = r.slam ? error(r.slam.odom) : null
    this.error = r.slam && !r.slam.lost ? error(r.p) : null
    this.maxError = Math.max(this.maxError, this.error ?? 0)
    if (r.time + 1e-6 < this.next) return
    this.next = r.time + 0.2
    this.rows.push(
      [
        r.time,
        c.left,
        c.right,
        c.noise,
        c.extra,
        this.soc,
        this.wh,
        this.watts,
        this.volts,
        this.amps,
        r.left,
        r.right,
        r.physics?.velocity ?? 0,
        this.belt,
        this.ground,
        this.odomError,
        this.error,
        this.rms,
        ...this.mass,
        ...this.strain,
      ]
        .map((v) => (v == null ? '' : rounded(v)))
        .concat(r.status),
    )
    if (this.rows.length > 3000) this.rows.shift()
  }
  csv() {
    return '\ufeff' + [csvLabels, ...this.rows.map((row) => row.join(','))].join('\r\n') + '\r\n'
  }
}
