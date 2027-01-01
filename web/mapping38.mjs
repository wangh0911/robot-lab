import { ray, dist, plan, clearance, clamp } from './sim.mjs'
import { navigate, wrap, guard } from './drive35.mjs'
import { see, ID } from './station36.mjs'
// Only the range transducer sees the oriented physical plate. Downstream consumers see ranges.
export function lidar(p, boxes, plate, n) {
  const ranges = [],
    c = Math.cos(plate.a),
    s = Math.sin(plate.a)
  const x = (p.x - plate.x) * c + (p.y - plate.y) * s,
    y = -(p.x - plate.x) * s + (p.y - plate.y) * c
  for (let i = 0; i < n; i++) {
    const a = p.a + (i * Math.PI * 2) / n,
      u = Math.cos(a - plate.a) || 1e-12,
      v = Math.sin(a - plate.a) || 1e-12
    const left = (-0.08 - x) / u,
      right = -x / u,
      bottom = (-0.226 - y) / v,
      top = (0.226 - y) / v
    const near = Math.max(Math.min(left, right), Math.min(bottom, top))
    const limit = ray(p, a, boxes).d
    const d =
      near > 0 && near <= Math.min(Math.max(left, right), Math.max(bottom, top))
        ? Math.min(limit, near)
        : limit
    ranges.push(Math.round(Math.min(6, d) * 1000) / 1000)
  }
  return ranges
}
const at = (x, y) => Math.floor(y * 10) * 80 + Math.floor(x * 10)
export class Grid38 {
  constructor() {
    this.values = new Int8Array(4320)
    this.scans = 0
    this.poses = []
    this.unknown = []
  }
  integrate(p, ranges, prior) {
    this.scans++
    this.poses.push({ x: p.x, y: p.y })
    const n = ranges.length,
      points = [],
      free = new Set(),
      walls = new Set()
    for (let i = 0; i < n; i++) {
      const d = ranges[i],
        a = p.a + (i * Math.PI * 2) / n,
        c = Math.cos(a),
        s = Math.sin(a)
      for (let k = 0.1; k < d - 0.065; k += 0.055) free.add(at(p.x + k * c, p.y + k * s))
      const x = p.x + d * c,
        y = p.y + d * s
      if (d < 6 && x >= 0 && x < 8 && y >= 0 && y < 5.4) walls.add(at(x, y))
      points.push(prior && d < 5.999 && ray(p, a, prior).d - d > 0.036 ? { x, y } : null)
    }
    for (const i of free)
      if (i >= 0 && i < 4320 && !walls.has(i)) this.values[i] = Math.max(-9, this.values[i] - 2)
    for (const i of walls) this.values[i] = Math.min(9, this.values[i] + 5)
    if (!prior) return []
    // Split discontinuities, then fit the longest flat face of each new return cluster.
    const out = [],
      runs = []
    const cut = points.indexOf(null)
    for (let k = 0; k < n; k++) {
      const q = points[(k + Math.max(0, cut)) % n]
      if (!q) {
        if (runs.at(-1)?.length) runs.push([])
        continue
      }
      if (!runs.length || (runs.at(-1).length && dist(q, runs.at(-1).at(-1)) > 0.045)) runs.push([])
      runs.at(-1).push(q)
    }
    for (const run of runs) {
      if (run.length < 10) continue
      let best = null
      const inc = Math.max(1, Math.floor(run.length / 14))
      for (let i = 0; i < run.length; i += inc)
        for (let j = i + inc; j < run.length; j += inc) {
          const l = dist(run[i], run[j])
          if (l < 0.16) continue
          const dx = (run[j].x - run[i].x) / l,
            dy = (run[j].y - run[i].y) / l
          const segment = run.filter((t) => Math.abs((t.x - run[i].x) * dy - (t.y - run[i].y) * dx) < 0.003)
          if (!best || segment.length > best.length) best = segment
        }
      if (!best) continue
      const l = best[0],
        r = best.at(-1),
        width = dist(l, r)
      if (width < 0.325 || width > 0.475) continue
      const center = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }
      let a = Math.atan2(r.y - l.y, r.x - l.x) + Math.PI / 2
      if ((p.x - center.x) * Math.cos(a) + (p.y - center.y) * Math.sin(a) < 0) a += Math.PI
      for (const dir of [1, -1]) {
        const theta = wrap(a + (dir === 1 ? 0 : Math.PI)),
          d = dir === 1 ? 0.91 : 0.99
        out.push({ x: center.x + d * Math.cos(theta), y: center.y + d * Math.sin(theta), a: theta, width })
      }
    }
    return out
  }
  render() {
    const cells = Array.from(this.values, (v) => (v > 0 ? '#' : v < 0 ? '.' : '?')).join('')
    return {
      cells,
      low: this.low || [],
      scans: this.scans,
      coverage: (100 * cells.replaceAll('?', '').length) / 4320,
      path: this.poses,
    }
  }
}
export function scan(h, search = false) {
  const map = [...h.cfg.furniture, ...h.props, ...h.newWalls]
  const ranges = lidar(h.p, map, h.cfg.energy.mount, search ? 1080 : 144)
  return h.grid.integrate(h.drive35.pose, ranges, search ? map : null)
}
export function* locate38(h, record) {
  const d = h.drive35
  const points = [...h.cfg.points, ...h.cfg.points.map((p) => ({ ...p, x: p.x + 0.94 }))]
  const tried = []
  const pending = h.spec.oldGuide ? [h.spec.oldGuide] : []
  pending.push(...h.grid.unknown)
  for (let i = 0; i <= h.cfg.points.length * 2; i++) {
    if (i) {
      points.sort((a, b) => dist(a, d.pose) - dist(b, d.pose))
      const next = points.shift()
      if (!plan(d.pose, next, h.costMap()).path.length) continue
      h.change('寻桩', '扫描房间 · 更新占据栅格')
      yield* navigate(h, next, 0)
    }
    pending.push(...scan(h, true))
    while (pending.length) {
      const q = pending.shift()
      if (tried.some((t) => dist(t, q) < 0.09) || clearance(q, h.costMap()) < 0.52) continue
      const path = plan(d.pose, q, h.costMap()).path
      if (!path.length) continue
      guard(
        h.pack.remaining > 1.45 * (path.slice(1).reduce((s, t, j) => s + dist(t, path[j]), 0) * 0.085 + 0.55),
        '寻桩余量不足',
      )
      tried.push(q)
      h.change('寻桩', '复核激光轮廓与头部编码')
      yield* navigate(h, q, wrap(Math.PI + q.a))
      const readings = []
      h.probes.push({ x: q.x, y: q.y, a: q.a, readings })
      for (let k = 0; k < 3; k++) {
        const m = see(h, h.spec.blind)
        record.frames++
        readings.push(m?.code || '—')
        if (m && m.code !== ID) throw Error('充电桩身份不匹配')
        if (!m || Math.abs(m.cross) > 0.084 || Math.abs(m.angle) > 0.2 || Math.abs(m.range - 0.91) > 0.075)
          break
        if (k === 2) {
          h.lockedGuide = { ...q, a: wrap(h.drive35.pose.a - Math.PI + m.angle) }
          h.note('L38', '三帧编码一致，更新桩位记忆')
          return
        }
        yield* h.wait(0.1)
      }
    }
  }
  throw Error('搜索结束，无法确认可接近的充电桩')
}
export function* back38(h) {
  const d = h.drive35,
    q = h.guide,
    c = Math.cos(q.a),
    s = Math.sin(q.a)
  h.cruising = true
  for (let i = 0; ; i++) {
    const gap = (q.x - d.pose.x) * c + (q.y - d.pose.y) * s
    if (gap < 0.003) break
    guard(i < 1850 && !d.tracks.some((t) => dist(t, d.pose) < t.r + 0.85), '退桩受阻或超时')
    d.command(-Math.min(0.14, 4 * gap), clamp(4 * wrap(Math.PI + q.a - d.pose.a), -0.5, 0.5))
    yield
  }
  yield* h.halt()
  h.atPlug = h.aligned = false
  h.contact = h.mark = null
}
// Compare two simulated horizontal scans. The planner only receives measured foreground points.
export function detectFloor(h) {
  const low = []
  for (const t of h.items) {
    const { x, y, z } = t.body.translation()
    if (y - t.h / 2 < 0.045 && y + t.h / 2 > 0.045)
      low.push({ x: x - t.w / 2, y: -z - t.w / 2, w: t.w, h: t.w })
  }
  if (!low.length) return []
  const high = [...h.cfg.furniture, ...h.props, ...h.newWalls]
  const near = lidar(h.p, high.concat(low), h.cfg.energy.mount, 540),
    far = lidar(h.p, high, h.cfg.energy.mount, 540)
  const p = h.drive35.pose,
    boxes = []
  near.forEach((d, i) => {
    if (far[i] - d < 0.03 || d > 3.5) return
    const a = p.a + (i * Math.PI) / 270
    const x = p.x + (d + 0.043) * Math.cos(a),
      y = p.y + (d + 0.043) * Math.sin(a)
    if (!boxes.some((b) => Math.hypot(b.x + 0.085 - x, b.y + 0.085 - y) < 0.1))
      boxes.push({ x: x - 0.085, y: y - 0.085, w: 0.17, h: 0.17 })
  })
  return boxes
}
