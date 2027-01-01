import { Grid38 } from './mapping38.mjs'
import { dist, clamp } from './sim.mjs'
import { wrap, guard } from './drive35.mjs'
const W = 80,
  H = 54,
  N = W * H
const cell = (p) => Math.floor(p.x * 10) + W * Math.floor(p.y * 10)
const point = (i) => ({ x: ((i % W) + 0.5) / 10, y: (Math.floor(i / W) + 0.5) / 10 })
const moves = [-1, 1, -W, W]
const directions = Array.from({ length: 36 }, (_, i) => [
  Math.cos((i * Math.PI) / 18),
  Math.sin((i * Math.PI) / 18),
])
// Only range vectors enter this map. Unknown and occupied cells constrain robot centres.
export class Frontier extends Grid38 {
  constructor() {
    super()
    this.visited = []
    this.routes = []
    this.low = []
  }
  update(p, ranges) {
    guard(
      ranges.length >= 144 && ranges.every((d) => Number.isFinite(d) && d > 0 && d <= 6.01),
      '测距不完整，停止探索',
    )
    this.integrate(p, ranges)
    const root = cell(p)
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) this.values[root + x + W * y] = -9
  }
  choose(p) {
    const a = this.values,
      d = new Float32Array(N),
      start = cell(p)
    for (let i = 0; i < N; i++) {
      const x = i % W,
        y = (i / W) | 0
      d[i] = a[i] >= 0 ? 0 : Math.min(x + 0.5, W - x - 0.5, y + 0.5, H - y - 0.5)
      if (x && y)
        d[i] = Math.min(
          d[i],
          d[i - 1] + 1,
          d[i - W] + 1,
          d[i - W - 1] + 1.414,
          x < W - 1 ? d[i - W + 1] + 1.414 : 100,
        )
    }
    for (let i = N - 1; i >= 0; i--) {
      const x = i % W,
        y = (i / W) | 0
      if (x < W - 1 && y < H - 1)
        d[i] = Math.min(
          d[i],
          d[i + 1] + 1,
          d[i + W] + 1,
          d[i + W + 1] + 1.414,
          x ? d[i + W - 1] + 1.414 : 100,
        )
    }
    const queue = [start],
      parent = new Int32Array(N).fill(-1),
      cost = new Uint16Array(N)
    parent[start] = start
    let best = start,
      score = 0
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n],
        x = i % W,
        y = (i / W) | 0
      for (const j of moves) {
        const k = i + j
        if (parent[k] === -1 && d[k] >= 5.75) {
          queue.push(k)
          parent[k] = i
          cost[k] = cost[i] + 1
        }
      }
      if (cost[i] < 4 || ((x + y) % 3 && d[i] > 6)) continue
      const here = point(i)
      if (this.visited.some((q) => dist(q, here) < 0.43)) continue
      // Probe lines of sight to frontier cells; reward unknown depth, not wall interiors.
      let gain = 0
      for (const [dx, dy] of directions) {
        let fresh = 0
        for (let r = 5; r < 31; r++) {
          const xx = x + Math.round(dx * r),
            yy = y + Math.round(dy * r)
          if (xx < 0 || xx >= W || yy < 0 || yy >= H || a[yy * W + xx] > 0) break
          if (!a[yy * W + xx]) fresh += 1 - r / 45
          if (fresh >= 5) break
        }
        if (fresh > 1) gain += fresh
      }
      const rank = gain / (1 + cost[i] / 50)
      if (gain >= 13 && rank > score) {
        best = i
        score = rank
      }
    }
    if (best === start) return null
    const rev = []
    for (let i = best; i !== start; i = parent[i]) rev.push(point(i))
    const path = [{ ...p }]
    while (rev.length) {
      let j = 0
      for (; j < rev.length - 1; j++) {
        const q = rev[j],
          b = path.at(-1),
          k = Math.ceil(dist(q, b) * 28)
        let ok = true
        for (let t = 1; t < k; t++)
          if (d[cell({ x: b.x + ((q.x - b.x) * t) / k, y: b.y + ((q.y - b.y) * t) / k })] < 5.65) {
            ok = false
            break
          }
        if (ok) break
      }
      path.push(rev[j])
      rev.length = j
    }
    this.visited.push(path.at(-1))
    this.routes.push(path)
    return path
  }
  render() {
    return { ...super.render(), frontiers: this.visited }
  }
}
// Track repeatable, axis-aligned lidar segments. No simulated ceiling tags or wall coordinates.
export function scanMatcher() {
  const axes = [[], []]
  return function ({ ranges }) {
    const p = this.pose
    this.beams = ranges
    const ends = ranges.map((r, i) => {
      const a = p.a + (i * 2 * Math.PI) / ranges.length
      return [p.x + r * Math.cos(a), p.y + r * Math.sin(a)]
    })
    const offsets = [[], []],
      rot = []
    const lines = []
    for (let i = 0; i < ends.length; i++) {
      const l = ends[i],
        m = ends[(i + 1) % ends.length],
        r = ends[(i + 2) % ends.length]
      const dx = r[0] - l[0],
        dy = r[1] - l[1],
        span = Math.hypot(dx, dy)
      if (span < 0.18 || span > 2.9) continue
      const k = Math.abs(dx) < Math.abs(dy) ? 0 : 1
      if (Math.max(Math.abs(l[k] - m[k]), Math.abs(m[k] - r[k])) > 0.018) continue
      const yaw = k ? Math.atan(dy / dx) : -Math.atan(dx / dy)
      if (Math.abs(yaw) > 0.035) continue
      rot.push(yaw)
      const v = (l[k] + m[k] + r[k]) / 3
      lines.push({ v, k })
      const near = axes[k]
        .filter((t) => Math.abs(t - v) < 0.043)
        .sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]
      if (near != null) offsets[k].push(near - v)
    }
    const median = (a) => a.sort((u, v) => u - v)[a.length >> 1] || 0
    const step = offsets.map((a) => 0.45 * median(a))
    p.x += step[0]
    p.y += step[1]
    if (rot.length > 2) p.a = wrap(p.a - 0.22 * median(rot))
    for (const { v, k } of lines) {
      const t = v + step[k]
      if (!axes[k].some((e) => Math.abs(e - t) < 0.055)) axes[k].push(t)
    }
    if (lines.length >= 2) {
      this.age = 0
      this.scans++
    }
  }
}
export function* survey(h, sample) {
  const d = h.drive35,
    correct = d.correct
  h.grid = new Frontier()
  h.exploring = true
  d.correct = scanMatcher()
  const read = () => h.grid.update(d.pose, sample())
  try {
    read()
    for (let n = 0; n < 25; n++) {
      const path = h.grid.choose(d.pose)
      if (!path) break
      h.phase(1, '探索未知边界 · 第 ' + (n + 1) + ' 站')
      h.cruising = true
      for (let i = 1; i < path.length; i++) {
        const q = path[i]
        h.leg = path.slice(i - 1)
        for (let ticks = 0; dist(d.pose, q) > 0.017; ticks++) {
          guard(ticks < 4200, '探索路线跟踪超时')
          const err = wrap(Math.atan2(q.y - d.pose.y, q.x - d.pose.x) - d.pose.a)
          const v = Math.min(0.36, 3 * dist(q, d.pose)) * clamp(1 - Math.abs(err) * 3, 0, 1)
          guard(!d.beams || Math.min(...d.beams) > 0.45, '实测净空不足，停止探索')
          d.command(v, clamp(5 * err, -1.3, 1.3))
          yield
          if (d.steps % 40 === 0 && dist(d.pose, h.grid.poses.at(-1)) > 0.26) read()
        }
      }
      yield* h.halt()
      read()
    }
    guard(h.grid.visited.length > 0, '没有可达的探索边界')
    h.exploration = { ...d.summary(), stops: h.grid.visited.length, coverage: h.grid.render().coverage }
    h.note('SCAN', '可达前沿巡测结束，保留未知栅格')
  } finally {
    d.correct = correct
    h.cruising = false
    d.command(0, 0)
    h.leg = []
    h.exploring = false
  }
}
