import { ray, dist, clamp, TRACK, integrate, plan } from './sim.mjs'
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export function random(seed) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const guard = (ok, msg) => {
  if (!ok) throw Error(msg)
}
export const rect = (p, r) => ({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r })
export const dt = 0.005
// Geometric sensor simulation. Only these transducers and the independent scorer see ground truth.
function observe(p, map, rand, dynamic) {
  const ranges = []
  for (let j = 0; j < 36; j++) {
    const a = (j * Math.PI) / 18,
      hit = ray(p, p.a + a, map)
    ranges.push(hit.d + 0.006 * (rand() - 0.5))
  }
  // Ceiling fiducial at the current room centre; depth, bearing and relative orientation.
  const x = p.x < 4 ? 2 : 6,
    y = p.y < 2.7 ? 1.35 : 4.05
  const camera = {
    x,
    y,
    r: Math.hypot(x - p.x, y - p.y) + (rand() - 0.5) * 0.004,
    angle: Math.atan2(y - p.y, x - p.x) - p.a + (rand() - 0.5) * 0.0015,
    yaw: wrap(-p.a + (rand() - 0.5) * 0.0014),
  }
  const tracks = dynamic.map((t) => ({
    range: dist(p, t) + 0.006 * (rand() - 0.5),
    bearing: Math.atan2(t.y - p.y, t.x - p.x) - p.a,
    r: t.r,
  }))
  return { ranges, camera, tracks }
}
export class Drive {
  constructor(start, scene) {
    this.pose = { ...start }
    this.odo = { ...start }
    this.scene = scene
    this.rand = random(scene.seed + 731)
    this.shaft = [0, 0]
    this.belt = [0, 0]
    this.count = [0, 0]
    this.pathLength = [0, 0]
    this.n = 0
    this.err = 0
    this.raw = 0
    this.max = 0
    this.steps = 0
    this.seconds = 0
    this.scans = 0
    this.fixes = 0
    this.skips = 0
    this.age = 0
    this.tracks = []
    this.stops = 0
    this.reroutes = 0
    this.minGap = Infinity
  }
  command(v, w) {
    this.demand = [v - (w * TRACK) / 2, v + (w * TRACK) / 2]
  }
  get idle() {
    return this.shaft.every((v) => Math.abs(v) < 0.0002)
  }
  integrate(p, payload) {
    const terrain = this.scene.terrain,
      kind = terrain === '混合' ? (p.x < 2 ? '木地板' : p.x < 5 ? '地毯' : '瓷砖') : terrain
    const [mu, loss] = { 木地板: [0.67, 0.017], 地毯: [0.82, 0.049], 瓷砖: [0.49, 0.027] }[kind]
    const slip = this.scene.slip,
      mass = 11.72 + payload
    const enc = [0, 0]
    for (let i = 0; i < 2; i++) {
      const u = this.demand[i] * (1 + (i ? -0.014 : 0.009) * slip)
      const acc = clamp((u - this.shaft[i]) / 0.052, -1.35, 1.35)
      this.shaft[i] += acc * dt
      const target = this.shaft[i] * (1 - loss * slip * (i ? 0.95 : 1.05))
      const limit = Math.min(mu * 9.81, 16 / mass)
      this.belt[i] += clamp(target - this.belt[i], -limit * dt, limit * dt)
      this.pathLength[i] += dt * this.shaft[i]
      const q = Math.round(this.pathLength[i] * 5000)
      enc[i] = (q - this.count[i]) * 0.0002
      this.count[i] = q
    }
    const [l, r] = this.belt
    const dyaw = (((r - l) * dt) / TRACK) * (1 - loss * 0.8 * slip),
      d = ((l + r) * dt) / 2
    return {
      next: {
        x: p.x + d * Math.cos(p.a + dyaw / 2),
        y: p.y + d * Math.sin(p.a + dyaw / 2),
        a: wrap(p.a + dyaw),
      },
      enc,
      gyro: dyaw + dt * (0.0012 + 0.012 * (this.rand() - 0.5)),
    }
  }
  predict(enc, gyro) {
    const [l, r] = enc
    this.odo = integrate(this.odo, l, r, 1)
    const p = this.pose,
      da = gyro * 0.95 + (0.05 * (r - l)) / TRACK
    p.x += ((l + r) / 2) * Math.cos(p.a + da * 0.5)
    p.y += ((l + r) / 2) * Math.sin(p.a + da * 0.5)
    p.a = wrap(p.a + da)
  }
  correct({ ranges, camera, tracks }, map) {
    const p = this.pose
    this.beams = ranges
    this.tracks = tracks.map((t) => {
      const x = p.x + t.range * Math.cos(p.a + t.bearing),
        y = p.y + t.range * Math.sin(p.a + t.bearing)
      const prev = this.tracks.find((u) => u.r === t.r && Math.hypot(u.x - x, u.y - y) < 0.12)
      const vx = prev?.vx || 0,
        vy = prev?.vy || 0
      return {
        x,
        y,
        r: t.r,
        vx: prev ? 0.55 * vx + (0.45 * (x - prev.x)) / 0.05 : 0,
        vy: prev ? 0.55 * vy + (0.45 * (y - prev.y)) / 0.05 : 0,
      }
    })
    if (this.scene.fault === '定位失效' && this.seconds > 1.2) return
    // Scan-to-map residuals against axis-aligned planes, rejecting grazing and moving returns.
    const sums = [0, 0],
      n = [0, 0]
    for (let i = 0; i < ranges.length; i++) {
      const a = p.a + (i * Math.PI) / 18,
        b = ray(p, a, map),
        c = Math.cos(a),
        s = Math.sin(a)
      const vertical = b.hit
        ? Math.min(Math.abs(b.x - b.hit.x), Math.abs(b.x - b.hit.x - b.hit.w)) < 1e-6
        : b.x < 1e-6 || b.x > 7.999999
      const k = vertical ? 0 : 1,
        dir = vertical ? c : s,
        e = (b.d - ranges[i]) * dir
      if (Math.abs(dir) > 0.45 && Math.abs(e) < 0.065) {
        sums[k] += e
        n[k]++
      }
    }
    if (n[0] >= 3 && n[1] >= 3) {
      p.x += (0.68 * sums[0]) / n[0]
      p.y += (0.68 * sums[1]) / n[1]
      this.age = 0
      this.scans++
    } else this.skips++
    if (camera && this.scene.fault !== '标记遮挡') {
      const { x, y, angle, r, yaw } = camera
      const vx = x - r * Math.cos(angle - yaw),
        vy = y - r * Math.sin(angle - yaw)
      if (Math.hypot(vx - p.x, vy - p.y) < 0.065 && Math.abs(wrap(-yaw - p.a)) < 0.06) {
        p.a = wrap(p.a + 0.56 * wrap(-yaw - p.a))
        p.x += 0.2 * (vx - p.x)
        p.y += 0.2 * (vy - p.y)
        this.age = 0
        this.fixes++
      }
    }
  }
  sample(truth, map, actors) {
    this.age += dt
    this.seconds += dt
    if (this.steps++ % 10 === 0) this.correct(observe(truth, map, this.rand, actors), map)
    guard(this.age < 0.65, '定位超时 · 制动待援')
    const e = dist(truth, this.pose)
    this.n++
    this.err += e
    this.raw += dist(truth, this.odo)
    this.max = Math.max(this.max, e)
    for (const a of actors) {
      const gap = dist(truth, a) - a.r - 0.447
      this.minGap = Math.min(this.minGap, gap)
      if (gap <= 0) {
        this.collision = true
        throw Error('动态障碍物侵入机身包络')
      }
    }
  }
  summary() {
    return {
      samples: this.n,
      meanMm: (this.err * 1000) / Math.max(1, this.n),
      peakMm: this.max * 1000,
      encoderMm: (this.raw * 1000) / Math.max(1, this.n),
      scans: this.scans,
      fixes: this.fixes,
      waits: this.stops,
      replans: this.reroutes,
      minGap: Number.isFinite(this.minGap) ? this.minGap : null,
    }
  }
}
// Independent crossing events. Movement follows simulated time, including while the rover waits.
export function actorsAt(cfg, time) {
  return cfg.actors.flatMap((a) => {
    let u = (time - a.start) / a.duration
    if (u < 0 || u > 1) return []
    if (a.walk) u -= (0.61 * Math.sin(u * Math.PI * 2)) / (Math.PI * 2)
    return [
      {
        x: a.x + (a.ex - a.x) * u,
        y: a.y + (a.ey - a.y) * u + (a.walk ? 0.145 * Math.sin(2 * Math.PI * u) : 0),
        r: a.type === '宠物' ? 0.15 : 0.21,
        type: a.type,
      },
    ]
  })
}
export function* navigate(h, goal, heading = 0) {
  const d = h.drive35,
    p = d.pose
  let retry = 0
  h.nextGoal = goal
  h.cruising = true
  reroute: while (true) {
    const rects = h.costMap()
    const path = plan(p, goal, rects).path
    guard(path.length, '无可行路线 · 停止任务')
    h.routes.push({ at: h.time, load: h.lifting, path: path.map((t) => [t.x, t.y]) })
    for (let i = 1; i < path.length; i++) {
      h.leg = path.slice(i - 1)
      const q = path[i],
        start = h.time
      let blocked = false,
        waiting = 0,
        fin = false
      for (;;) {
        guard(h.time - start < 52, '路径跟踪超时')
        const gap = dist(p, q),
          angle = wrap(Math.atan2(q.y - p.y, q.x - p.x) - p.a)
        if (gap < 0.0015) fin = true
        let v = fin
          ? 0
          : Math.min(h.lifting ? 0.31 : 0.39, 4.6 * gap, Math.sqrt(1.32 * gap)) *
            clamp(1 - Math.abs(angle) * 2.3, 0, 1)
        let w = fin ? 0 : clamp(6 * angle, -1.32, 1.32)
        const danger = d.tracks.some((t) => {
          const dx = t.x - p.x,
            dy = t.y - p.y
          const future = clamp(-(t.vx * dx + t.vy * dy) / (t.vx * t.vx + t.vy * t.vy + 1e-6), 0, 1.85)
          return Math.hypot(dx + t.vx * future, dy + t.vy * future) < t.r + 0.91
        })
        if (danger) {
          if (!blocked) {
            d.stops++
            blocked = true
            h.phase(1, '动态避让 · 制动等待通过')
          }
          v = w = 0
          waiting += dt
          guard(waiting < 9, '动态通道持续阻塞')
        } else if (blocked) {
          blocked = false
          h.phase(1, '通道恢复 · 继续跟踪路线')
        }
        if (h.changed) {
          d.command(0, 0)
          while (!d.idle) yield
          h.changed = false
          d.reroutes++
          guard(++retry <= 4, '环境持续变化')
          h.phase(1, '检测到新障碍 · 重规划')
          continue reroute
        }
        d.command(v, w)
        yield
        if (fin && d.idle && !danger) break
      }
    }
    break
  }
  for (let n = 0; n < 1600; n++) {
    const e = wrap(heading - p.a)
    d.command(0, Math.abs(e) < 0.0009 ? 0 : clamp(6 * e, -1.32, 1.32))
    yield
    if (Math.abs(e) < 0.001 && d.idle) break
    guard(n < 1599, '转向未收敛')
  }
  d.command(0, 0)
  h.cruising = false
  h.leg = []
  h.nextGoal = null
  guard(dist(p, goal) < 0.009, '到位误差超限')
}
