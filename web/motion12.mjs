// Shared by the test track and opt-in room navigation. All angles are radians.
import { PI, cpr, radius, dt } from './drive11.mjs'
import { TRACK, clamp, dist } from './sim.mjs'
import { Workshop } from './physics.mjs'
const unit = (2 * Math.PI * radius) / cpr,
  rpmUnit = (2 * Math.PI * radius) / 60
export const rad = (d) => (d * Math.PI) / 180,
  deg = (a) => (a * 180) / Math.PI
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export function advance(p, s, a) {
  const k = Math.abs(a) < 1e-7 ? 1 : (2 * Math.sin(a / 2)) / a
  return {
    x: p.x + s * k * Math.cos(p.a + a / 2),
    y: p.y + s * k * Math.sin(p.a + a / 2),
    a: p.a + a,
  }
}
export const defaults = {
  kind: 'eight',
  distance: 1.5,
  angle: 90,
  radius: 0.55,
  speed: 0.2,
  loss: 12,
  slip: 8,
}
export const names = {
  line: '定距直行',
  turn: '原地转向',
  arc: '定半径弧线',
  s: 'S 形',
  rectangle: '矩形',
  eight: '八字形',
}
const gyro = (a, k) =>
  (Math.round((deg(a) + 0.025 + 0.07 * Math.sin(0.31 * k)) * 10) * Math.PI) / 1800
export class Motion {
  rows = []
  sum = 0
  peak = 0
  pair = [new PI(), new PI()]
  count = [0, 0]
  total = [0, 0]
  rpm = [0, 0]
  pwm = [0, 0]
  shaft = [0, 0]
  set = [0, 0]
  belt = [0, 0]
  index = 0
  travel = 0
  bias = 0
  constructor(p, o = defaults) {
    this.pose = { ...p }
    this.raw = { ...p }
    this.o = { ...o }
    for (let i = -100; i < 0; i++) this.bias += gyro(0, i) / 100
  }
  halt() {
    for (const key of ['rpm', 'pwm', 'shaft', 'set', 'belt']) this[key] = [0, 0]
    this.pair = [new PI(), new PI()]
  }
  actuate(request, state) {
    if (
      !state.test &&
      ((!state.run && !state.mission) || (!state.run?.precise && request.every((v) => v === 0)))
    ) {
      if (this.pwm.some(Boolean) || this.shaft.some(Boolean) || this.set.some(Boolean)) this.halt()
      return [0, 0]
    }
    const ratio = Math.max(1, ...request.map((x) => Math.abs(x) / 0.25))
    const ground = []
    for (const i of [0, 1]) {
      const goal = request[i] / ratio / rpmUnit
      this.set[i] += clamp(goal - this.set[i], -2.4, 2.4)
      const sign = Math.sign(this.set[i])
      const pwm = sign * this.pair[i].drive(Math.abs(this.set[i]), sign * this.rpm[i], true)
      this.pwm[i] = pwm
      const target =
        Math.sign(pwm) * Math.max(0, Math.abs(pwm) - 20) * 0.11 * (i ? 1 - this.o.loss / 100 : 1)
      let ds = 0
      for (let k = 0; k < 20; k++) {
        this.shaft[i] += (target - this.shaft[i]) * 0.04
        ds += (this.shaft[i] * rpmUnit) / 1000
      }
      this.belt[i] = ds
    }
    // Single-sided longitudinal slip in the translational portion of the test.
    const slip =
      this.belt[0] * this.belt[1] > 0 && Math.abs(this.belt[0] + this.belt[1]) > 0.0004
        ? this.o.slip / 100
        : 0
    ground.push(this.belt[0] / dt, (this.belt[1] * (1 - slip)) / dt)
    return ground
  }
  observe(actualTurn) {
    const ticks = this.belt.map((s, i) => {
      this.total[i] += s / unit
      return Math.round(this.total[i])
    })
    const rate =
      !actualTurn && this.belt.every((x) => !x) ? this.bias : gyro(actualTurn / dt, this.index++)
    return this.sample(ticks, rate)
  }
  sample(ticks, rate) {
    const belt = ticks.map((n, i) => (n - this.count[i]) * unit)
    this.count = ticks.slice()
    this.rpm = belt.map((x) => x / dt / rpmUnit)
    const [l, r] = belt,
      ds0 = (l + r) / 2,
      da0 = (r - l) / TRACK
    this.raw = advance(this.raw, ds0, da0)
    const da = (rate - this.bias) * dt
    const residual = Math.abs(r - l - TRACK * da)
    const lost = l * r > 0 && residual > 2 * unit ? Math.min(Math.abs(ds0), residual / 2) : 0
    const ds = ds0 - Math.sign(ds0) * lost
    this.pose = advance(this.pose, ds, da)
    this.travel += ds
    return { belt, delta: { ds, da } }
  }
  logRoom(r) {
    const err = dist(r.p, r.truth)
    const row = [
      r.time,
      r.truth.x,
      r.truth.y,
      deg(r.truth.a),
      r.p.x,
      r.p.y,
      deg(r.p.a),
      err * 1000,
      deg(angle(r.p.a - r.truth.a)),
      ...this.rpm,
      ...this.pwm,
      ...this.count,
      r.goal.x,
      r.goal.y,
      r.physics.collisions,
    ]
    this.rows.push(row)
    this.sum += err ** 2
    this.peak = Math.max(this.peak, err)
    if (this.rows.length > 30000) {
      this.sum -= (this.rows.shift()[7] / 1000) ** 2
      this.peak = Math.max(...this.rows.map((x) => x[7])) / 1000
    }
  }
  command(r, text) {
    const m = text.match(/^(前进|后退|左转|右转)(\d+(?:\.\d+)?)(厘米|米|度)$/)
    if (!m) return r.log('请指定距离或角度，例如前进50厘米、左转90度')
    const turn = ['左转', '右转'].includes(m[1])
    const n = Number(m[2]) * (m[3] === '厘米' ? 0.01 : 1)
    if (turn !== (m[3] === '度') || n < (turn ? 1 : 0.05) || n > (turn ? 360 : 3))
      return r.log('距离 0.05–3 米，转角 1–360 度')
    if (
      !r.ready ||
      r.run ||
      r.mission ||
      r.jobs?.busy ||
      r.arms.some((a) => a.item !== 'none' || a.angle !== a.target || a.gap !== a.open)
    )
      return r.log('请先停车并检查联锁与机械臂')
    const value = n * (['右转', '后退'].includes(m[1]) ? -1 : 1)
    const plan = new PathControl(
      this.pose,
      [turn ? [0, rad(value)] : [value, 0]],
      Math.min(0.2, r.speed),
    )
    r.run = { name: '精准' + text, precise: plan, ttl: 80 }
    return r.log(text + ' · 单次授权')
  }
}
export function segments(o) {
  const { kind, distance: d, angle: a, radius: r, speed, loss, slip } = o
  if (
    ![d, a, r, speed, loss, slip].every(Number.isFinite) ||
    !Object.hasOwn(names, kind) ||
    Math.abs(d) > 3 ||
    Math.abs(a) > 360 ||
    r < 0.35 ||
    r > 0.85 ||
    speed < 0.08 ||
    speed > 0.24 ||
    loss < 0 ||
    loss > 25 ||
    slip < 0 ||
    slip > 15 ||
    (['turn', 'arc'].includes(kind) && Math.abs(a) < 1) ||
    (kind === 'line' && Math.abs(d) < 0.05)
  )
    throw Error('请检查距离、转角或工况范围')
  const arc = (x) => [r * Math.abs(rad(x)), rad(x)]
  switch (kind) {
    case 'line':
      return [[d, 0]]
    case 'turn':
      return [[0, rad(a)]]
    case 'arc':
      return [arc(a)]
    case 's':
      return [arc(60), arc(-120), arc(60)]
    case 'rectangle':
      return [1.6, 1, 1.6, 1].flatMap((s) => [
        [s, 0],
        [0, Math.PI / 2],
      ])
    case 'eight':
      return [arc(360), arc(-360)]
  }
}
export class PathControl {
  index = 0
  speed = 0
  settle = 0
  startTravel = null
  constructor(p, parts, speed) {
    this.start = { ...p }
    this.parts = parts
    this.limit = speed
  }
  next(m) {
    if (this.index >= this.parts.length) return { v: 0, w: 0, done: true, ref: this.start }
    this.startTravel ??= m.travel
    const [s, a] = this.parts[this.index],
      turn = !s
    const p = m.pose
    const fraction = turn ? (p.a - this.start.a) / a : (m.travel - this.startTravel) / s
    const u = clamp(fraction, 0, 1),
      ref = advance(this.start, s * u, a * u)
    const remain = Math.abs(turn ? a : s) * (1 - fraction)
    const max = turn ? 1.12 : Math.min(this.limit, 0.237 / (1 + (Math.abs(a / s) * TRACK) / 2))
    const accel = turn ? 2.6 : 0.39
    const speed = Math.min(
      max,
      Math.sqrt(2 * accel * Math.max(0, remain)),
      Math.max(0, remain) * (turn ? 6 : 5),
    )
    this.speed = Math.min(speed, this.speed + accel * dt)
    const lateral = (p.y - ref.y) * Math.cos(ref.a) - (p.x - ref.x) * Math.sin(ref.a)
    const end = advance(this.start, s, a)
    const done = remain < (turn ? 0.0016 : 0.0006)
    const v = done || turn ? 0 : Math.sign(s) * this.speed
    let w = turn
      ? Math.sign(a) * this.speed
      : (v * a) / s + 4 * angle(ref.a - p.a) - 9 * Math.sign(s) * lateral
    if (done) {
      w = clamp(5 * (end.a - p.a), -0.38, 0.38)
      if (Math.abs(end.a - p.a) < 0.0018) w = 0
      this.settle = !w && m.rpm.every((x) => Math.abs(x) < 0.55) ? this.settle + 1 : 0
      if (this.settle >= 5) {
        this.index++
        this.start = end
        this.speed = 0
        this.settle = 0
        this.startTravel = null
      }
    }
    return {
      v,
      w: clamp(w, -1.15, 1.15),
      ref: done ? end : ref,
      done: this.index === this.parts.length,
    }
  }
}
export function experiment(options = {}) {
  const o = { ...defaults, ...options },
    parts = segments(o)
  const path = [{ x: 0, y: 0, a: 0 }]
  for (const [s, a] of parts) {
    const from = path.at(-1),
      n = Math.ceil(Math.max(Math.abs(s) / 0.02, Math.abs(a) / 0.03))
    for (let i = 1; i <= n; i++) path.push(advance(from, (s * i) / n, (a * i) / n))
  }
  const mid = (k) => (Math.min(...path.map((p) => p[k])) + Math.max(...path.map((p) => p[k]))) / 2
  const start = { x: 4 - mid('x'), y: 2.7 - mid('y'), a: 0 }
  const m = new Motion(start, o),
    c = new PathControl(start, parts, o.speed)
  const st = {
    p: { ...start },
    truth: { ...start },
    world: [],
    trail: [start],
    test: true,
    motion: m,
    arms: [0, 1].map(() => ({ angle: 0, gap: 1, slide: 0, item: 'none' })),
    hw: { config: { left: 0, right: 0 }, travel() {} },
  }
  const rig = new Workshop(st),
    frames = []
  let finished = false
  const relative = (p) => ({ x: p.x - start.x, y: p.y - start.y, a: p.a })
  function record(t, ref) {
    const truth = relative(st.truth),
      pose = relative(m.pose),
      raw = relative(m.raw)
    frames.push({
      t,
      truth,
      pose,
      raw,
      ref: relative(ref),
      i: Math.min(c.index + 1, parts.length),
      rpm: m.rpm.slice(),
      pwm: m.pwm.slice(),
      ticks: m.count.slice(),
      roll: rig.roll.slice(),
      err: dist(pose, truth),
      rawErr: dist(raw, truth),
      tracking: dist(ref, st.truth),
      yaw: angle(pose.a - truth.a),
    })
  }
  try {
    record(0, start)
    for (let k = 1; k <= 9000; k++) {
      const cmd = c.next(m)
      st.left = cmd.v - (TRACK * cmd.w) / 2
      st.right = cmd.v + (TRACK * cmd.w) / 2
      rig.advance(st, st.arms)
      record(k * dt, cmd.ref)
      if (cmd.done) {
        finished = true
        break
      }
    }
  } finally {
    rig.dispose()
  }
  const last = frames.at(-1),
    end = path.at(-1)
  const rms = (k) => Math.sqrt(frames.reduce((s, f) => s + f[k] ** 2, 0) / frames.length)
  const max = (k) => Math.max(...frames.map((f) => Math.abs(f[k])))
  // Preserve winding count for commanded rotations beyond 180 degrees.
  let turn = 0
  frames[0].turn = 0
  for (let i = 1; i < frames.length; i++) {
    turn += angle(frames[i].truth.a - frames[i - 1].truth.a)
    frames[i].turn = turn
  }
  return {
    o,
    path,
    frames,
    last,
    end,
    turn,
    finished,
    parts,
    endpoint: dist(end, last.truth),
    heading: turn - end.a,
    rmse: rms('err'),
    rawRms: rms('rawErr'),
    peak: max('err'),
    trackMax: max('tracking'),
    yawMax: max('yaw'),
  }
}
