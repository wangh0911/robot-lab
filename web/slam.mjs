// 2-D range-only SLAM for the indoor laboratory. The only measurements accepted
// here are body-relative distances and signed encoder travel, never world shapes,
// hit IDs, a rigid body, or the simulator pose. Units: metres and radians.
import {
  CELL,
  COLS,
  ROWS,
  SIZE,
  RANGE,
  FREE,
  SOLID,
  at,
  center,
  valid,
  distances,
  GridPath,
} from './grid-path.mjs'
const tau = Math.PI * 2
const angles = Array.from({ length: 360 }, (_, i) => ({
  u: Math.cos((i * tau) / 360),
  v: Math.sin((i * tau) / 360),
}))
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const limit = (x, d) => Math.max(-d, Math.min(d, x))
export const LOW_RANGE = 2.5
export const MAP_KEY = 'xiaoli.sim05.grid.v1'

function cloudOf(ranges, mask) {
  if (ranges?.length !== 360) throw new RangeError('雷达帧长度无效')
  const points = Array.from(angles, ({ u, v }, i) => {
    const d = ranges[i]
    if (!Number.isFinite(d) || d < 0.025 || d > RANGE + 0.01) throw new RangeError('雷达读数无效')
    return { x: u * d, y: v * d, d, masked: !!mask?.[i], hit: !mask?.[i] && d < RANGE - 0.0001 }
  })
  // Tangents from adjacent returns. Reject depth discontinuities at corners.
  const lines = []
  let xx = 0,
    yy = 0
  for (let i = 0; i < 360; i++) {
    const p = points[i],
      l = points[(i + 359) % 360],
      r = points[(i + 1) % 360]
    if (!p.hit || !l.hit || !r.hit || Math.abs(l.d - r.d) > 0.17) continue
    const a = Math.atan2(r.y - l.y, r.x - l.x)
    // Reject isolated echoes and discontinuities that look like long tangents.
    if (Math.hypot(2 * p.x - l.x - r.x, 2 * p.y - l.y - r.y) > 0.015) continue
    p.tx = Math.cos(a)
    p.ty = Math.sin(a)
    lines.push(p)
    xx += Math.cos(4 * a)
    yy += Math.sin(4 * a)
  }
  return { points, lines, axis: -Math.atan2(yy, xx) / 4 }
}

function projected(cloud, pose) {
  const c = Math.cos(pose.a),
    s = Math.sin(pose.a)
  return cloud.points.map((p, i) => {
    const { u, v } = angles[i]
    const dx = c * u - s * v,
      dy = s * u + c * v
    const axis =
      p.tx === undefined
        ? 0
        : Math.abs(c * p.tx - s * p.ty) < 0.29
          ? 1
          : Math.abs(s * p.tx + c * p.ty) < 0.29
            ? 2
            : 0
    return { x: pose.x + dx * p.d, y: pose.y + dy * p.d, dx, dy, d: p.d, hit: p.hit, masked: p.masked, axis }
  })
}

// Find perpendicular displacement to a previously measured wall segment.
// Stored sub-cell coordinates avoid feeding quantization bias back into alignment.
function residual(map, x, y, axis, radius) {
  const col = Math.floor(x / CELL),
    row = Math.floor(y / CELL)
  let score = Infinity,
    answer = null
  const a = axis === 1 ? x : y
  for (let v = Math.max(0, row - radius); v <= Math.min(ROWS - 1, row + radius); v++)
    for (let u = Math.max(0, col - radius); u <= Math.min(COLS - 1, col + radius); u++) {
      const i = v * COLS + u
      if (map.axis[i] !== axis) continue
      const d = map.surface[i] - a
      const tangent = axis === 1 ? (v + 0.5) * CELL - y : (u + 0.5) * CELL - x
      const e = d * d + 0.24 * tangent * tangent
      if (e < score) {
        score = e
        answer = d
      }
    }
  return answer
}

// Robust point-to-line ICP. The normal equations have a zero xy entry,
// since the lab has orthogonal, axis-aligned planar faces.
function align(map, cloud, seed, global = false) {
  let pose = { ...seed }
  let good = 0,
    rms = 0,
    vertical = 0,
    horizontal = 0
  for (let pass = 0; pass < (global ? 8 : 3); pass++) {
    const wide = global && pass < 3
    const c = Math.cos(pose.a),
      s = Math.sin(pose.a)
    let X = 0,
      Y = 0,
      A = 0,
      XA = 0,
      YA = 0,
      bx = 0,
      by = 0,
      ba = 0
    good = 0
    rms = 0
    vertical = 0
    horizontal = 0
    for (const p of cloud.lines) {
      const vert = Math.abs(c * p.tx - s * p.ty) < 0.29
      if (!vert && Math.abs(s * p.tx + c * p.ty) >= 0.29) continue
      const dx = c * p.x - s * p.y,
        dy = s * p.x + c * p.y
      const d = residual(map, pose.x + dx, pose.y + dy, vert ? 1 : 2, wide ? 4 : 2)
      if (d === null || Math.abs(d) > (wide ? 0.19 : 0.074)) continue
      const w = Math.min(1, (wide ? 0.06 : 0.01) / (Math.abs(d) + 1e-8))
      const rot = vert ? -dy : dx
      if (vert) {
        X += w
        XA += w * rot
        bx += w * d
      } else {
        Y += w
        YA += w * rot
        by += w * d
      }
      A += w * rot * rot
      ba += w * rot * d
      if (Math.abs(d) < 0.036) {
        if (vert) vertical++
        else horizontal++
        good++
        rms += d * d
      }
    }
    // In a corridor, retain the odometry prediction on the unobservable axis.
    X += 1
    Y += 1
    A += 2
    const da = limit(
      (ba - (XA * bx) / X - (YA * by) / Y) / (A - (XA * XA) / X - (YA * YA) / Y),
      wide ? 0.08 : 0.018,
    )
    const dx = limit((bx - XA * da) / X, wide ? 0.15 : 0.044)
    const dy = limit((by - YA * da) / Y, wide ? 0.15 : 0.044)
    pose = { x: pose.x + dx, y: pose.y + dy, a: wrap(pose.a + da) }
    if (Math.abs(da) + Math.abs(dx) + Math.abs(dy) < 0.00002) break
  }
  return {
    pose,
    good,
    quality: good / Math.max(1, cloud.lines.length),
    rms: Math.sqrt(rms / Math.max(1, good)),
    vertical,
    horizontal,
  }
}

// Cold localization searches the saved occupancy grid. Four heading hypotheses
// come from measured line tangents, not a stored pose or the starting dock.
function globalMatch(map, cloud) {
  if (cloud.lines.length < 34) return null
  const distance = distances(map.grid.map((n) => (n === SOLID ? 1 : 0)))
  const proposals = []
  for (let h = 0; h < 4; h++) {
    const a = wrap(cloud.axis + (h * Math.PI) / 2)
    const c = Math.cos(a),
      s = Math.sin(a)
    const beams = cloud.lines
      .filter((_, i) => i % 4 === 0)
      .map((p) => ({
        x: (c * p.x - s * p.y) / CELL,
        y: (s * p.x + c * p.y) / CELL,
      }))
    const best = []
    for (let y = 4; y < ROWS - 4; y += 2)
      for (let x = 4; x < COLS - 4; x += 2) {
        const k = x + y * COLS
        if (map.grid[k] !== FREE || distance[k] < 30) continue
        let score = 0
        for (const p of beams) {
          const u = Math.floor(x + 0.5 + p.x),
            v = Math.floor(y + 0.5 + p.y)
          if (valid(u, v)) score += Math.max(0, 1 - distance[v * COLS + u] / 16)
        }
        if (score < beams.length * 0.32) continue
        const candidate = { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL, a, score }
        const j = best.findIndex(
          (q) => Math.abs(q.x - candidate.x) < 0.32 && Math.abs(q.y - candidate.y) < 0.32,
        )
        if (j < 0) best.push(candidate)
        else if (best[j].score < score) best[j] = candidate
      }
    best.sort((a, b) => b.score - a.score)
    for (const seed of best.slice(0, 4)) {
      const res = align(map, cloud, { x: seed.x, y: seed.y, a: seed.a }, true)
      if (res.vertical < 10 || res.horizontal < 10 || res.quality < 0.55 || res.rms > 0.022)
        continue
      if (map.grid[at(res.pose.x, res.pose.y)] !== FREE) continue
      proposals.push(res)
    }
  }
  proposals.sort((a, b) => b.quality - a.quality || a.rms - b.rms)
  const top = proposals[0]
  if (!top) return null
  // Reject repeated/symmetric layouts rather than choosing an arbitrary hypothesis.
  for (const p of proposals.slice(1)) {
    if (p.quality < top.quality - 0.075) break
    if (
      Math.hypot(p.pose.x - top.pose.x, p.pose.y - top.pose.y) > 0.25 ||
      Math.abs(wrap(p.pose.a - top.pose.a)) > 0.18
    )
      return null
  }
  return top
}

// Inverse sensor model. Each cell receives at most one free/hit vote per frame.
// Mid-angle beams only clear up to the nearer return so corners do not leak.
function markFree(flags, p, dx, dy, length, mask) {
  const end = length - 0.017
  let x = p.x + dx * 0.01,
    y = p.y + dy * 0.01
  for (let d = 0.01; d < end; d += 0.027, x += dx * 0.027, y += dy * 0.027) {
    const k = at(x, y)
    if (k < 0) break
    flags[k] |= mask
  }
}
const edgeIndex = (x, y) =>
  at(
    Math.max(0.001, Math.min(COLS * CELL - 0.001, x)),
    Math.max(0.001, Math.min(ROWS * CELL - 0.001, y)),
  )
export class Slam {
  constructor(start) {
    this.pose = { ...start }
    this.odom = { ...start }
    this.ticks = [0, 0]
    this.pending = [0, 0]
    this.grid = new Uint8Array(SIZE)
    this.low = new Uint8Array(SIZE)
    this.evidence = new Int8Array(SIZE)
    this.axis = new Uint8Array(SIZE)
    this.surface = new Float32Array(SIZE)
    this.flags = new Uint8Array(SIZE)
    this.frames = 0
    this.version = 0
    this.replans = 0
    this.quality = null
    this.rms = 0
    this.lost = false
    this.corrected = 0
    this.scan = []
    this.fields = new Map()
    this.counts()
  }
  counts() {
    let known = 0,
      occupied = 0
    const cargo = []
    for (let i = 0; i < SIZE; i++) {
      if (this.grid[i] !== 0) known++
      if (this.grid[i] === SOLID) occupied++
      if (this.low[i]) cargo.push(center(i))
    }
    this.known = known
    this.occupied = occupied
    this.cargo = cargo
    this.percent = (100 * known) / SIZE
  }
  // Quantized encoders, deterministic scale and track-width errors. Raw odometry
  // remains separately available for comparison. No absolute position input.
  predict(left, right, fused) {
    const tick = (2 * Math.PI * 0.065) / 2048
    const measured = [left * 1.0032, right * 1.002].map((ds, i) => {
      this.pending[i] += ds / tick
      const delta = Math.round(this.pending[i])
      this.pending[i] -= delta
      this.ticks[i] += delta
      return delta * tick
    })
    const ds = (measured[0] + measured[1]) / 2,
      da = (measured[1] - measured[0]) / 0.3804
    const advance = (p) => ({
      x: p.x + ds * Math.cos(p.a + da / 2),
      y: p.y + ds * Math.sin(p.a + da / 2),
      a: wrap(p.a + da),
    })
    this.odom = advance(this.odom)
    if (!this.lost) {
      if (fused) {
        const a = this.pose.a + fused.da / 2
        this.pose = {
          x: this.pose.x + fused.ds * Math.cos(a),
          y: this.pose.y + fused.ds * Math.sin(a),
          a: wrap(this.pose.a + fused.da),
        }
      } else this.pose = advance(this.pose)
    }
    return this.pose
  }
  // A navigation field may exclude only the measured footprint immediately
  // beneath the gripper. Higher obstacles are never masked.
  field(ignore = null) {
    const key = ignore ? ignore.x.toFixed(3) + ',' + ignore.y.toFixed(3) : 'all'
    if (!this.fields.has(key)) {
      if (this.fields.size > 4) this.fields.clear()
      this.fields.set(key, new GridPath(this.grid, this.low, ignore, this.axis, this.surface))
    }
    return this.fields.get(key)
  }
  integrate(rays, lower) {
    const flags = this.flags
    flags.fill(0)
    for (let i = 0; i < 360; i++) {
      const r = rays[i],
        s = rays[(i + 1) % 360]
      if (r.masked || s.masked) continue
      const d = Math.min(LOW_RANGE, r.d, lower?.[i] ?? Infinity)
      markFree(flags, this.pose, r.dx, r.dy, r.d, 1)
      markFree(flags, this.pose, (r.dx + s.dx) / 2, (r.dy + s.dy) / 2, Math.min(r.d, s.d), 1)
      markFree(flags, this.pose, r.dx, r.dy, d, 4)
      if (d < Math.min(LOW_RANGE, r.d) - 0.004) {
        const k = at(this.pose.x + r.dx * d, this.pose.y + r.dy * d)
        if (k >= 0) flags[k] |= 8
      }
      if (!r.hit) continue
      // Nudge into the reflecting surface before rasterizing. This stabilizes a
      // wall lying exactly on a grid line; ICP still uses the unrounded return.
      const j = edgeIndex(
        r.x + Math.sign(r.dx) * (r.axis === 1 ? 0.009 : 0.002),
        r.y + Math.sign(r.dy) * (r.axis === 2 ? 0.009 : 0.002),
      )
      flags[j] |= 2
      if (
        !r.axis &&
        (Math.min(r.x, COLS * CELL - r.x) < 0.005 || Math.min(r.y, ROWS * CELL - r.y) < 0.005)
      )
        r.axis = Math.min(r.x, COLS * CELL - r.x) < 0.005 ? 1 : 2
      if (r.axis && (!this.axis[j] || this.axis[j] !== r.axis)) {
        this.axis[j] = r.axis
        this.surface[j] = r.axis === 1 ? r.x : r.y
      }
    }
    let changed = 0,
      newReturns = 0,
      removed = 0
    for (let i = 0; i < SIZE; i++) {
      const f = flags[i]
      if (!f) continue
      const old = this.grid[i],
        below = this.low[i]
      if (f & 2) {
        if (old === FREE && this.evidence[i] < -2) newReturns++
        this.evidence[i] = Math.min(8, Math.max(4, this.evidence[i] + 4))
        this.grid[i] = SOLID
      } else if (f & 1) {
        this.evidence[i] = Math.max(-8, this.evidence[i] - 3)
        if (this.evidence[i] <= 0) {
          this.grid[i] = FREE
          if (old === SOLID) {
            this.axis[i] = 0
            removed++
          }
        }
      }
      if (f & 8) this.low[i] = 3
      else if (f & 4 && this.low[i]) this.low[i]--
      if (old !== this.grid[i] || !!below !== !!this.low[i]) changed++
    }
    this.newReturns = newReturns
    this.removed = removed
    if (changed) {
      this.fields.clear()
      this.version++
      this.counts()
    }
    return changed
  }
  update(ranges, lower, mask) {
    if (
      lower &&
      (lower.length !== 360 ||
        lower.some((d) => !Number.isFinite(d) || d < 0 || d > LOW_RANGE + 0.01))
    )
      throw new RangeError('低位测距无效')
    if (this.lost) return false
    const cloud = cloudOf(ranges, mask)
    if (this.frames > 0) {
      const match = align(this, cloud, this.pose)
      this.quality = match.quality
      this.rms = match.rms
      if (match.good < 16 || match.quality < 0.28) {
        this.lost = true
        return false
      }
      this.pose = match.pose
      this.corrected++
    }
    this.frames++
    this.scan = projected(cloud, this.pose)
    return this.integrate(this.scan, lower) > 0
  }
  locate(ranges, mask) {
    const cloud = cloudOf(ranges, mask)
    const match = globalMatch(this, cloud)
    if (!match) return false
    this.lost = false
    this.pose = { ...match.pose }
    this.odom = { ...this.pose }
    this.pending = [0, 0]
    this.rms = match.rms
    this.quality = match.quality
    this.scan = projected(cloud, this.pose)
    this.corrected++
    return true
  }
  // Do not persist low, movable cargo or an estimated robot position. A reload
  // must find a fresh pose by matching a scan to this standalone submap.
  save() {
    if (this.lost || !this.frames || this.occupied < 40) throw Error('可用雷达数据不足')
    const edges = []
    for (let i = 0; i < SIZE; i++)
      if (this.axis[i]) edges.push([i, this.axis[i], Math.round(this.surface[i] * 10000)])
    return JSON.stringify({
      version: 1,
      cols: COLS,
      rows: ROWS,
      cell: CELL,
      time: Date.now(),
      grid: this.grid.join(''),
      edges,
    })
  }
  static restore(data) {
    const bad = () => {
      throw Error('地图文件不完整或版本不匹配')
    }
    if (typeof data !== 'string' || data.length > 650000) bad()
    const raw = JSON.parse(data)
    if (
      !raw ||
      raw.version !== 1 ||
      raw.cols !== COLS ||
      raw.rows !== ROWS ||
      raw.cell !== CELL ||
      typeof raw.grid !== 'string' ||
      raw.grid.length !== SIZE ||
      /[^012]/.test(raw.grid) ||
      !Array.isArray(raw.edges) ||
      raw.edges.length < 28 ||
      raw.edges.length > SIZE
    )
      bad()
    const map = new Slam({ x: 0, y: 0, a: 0 })
    for (let i = 0; i < SIZE; i++) {
      const v = Number(raw.grid[i])
      map.grid[i] = v
      map.evidence[i] = v === SOLID ? 6 : v === FREE ? -6 : 0
    }
    for (const tuple of raw.edges) {
      if (!Array.isArray(tuple) || tuple.length !== 3 || !tuple.every(Number.isSafeInteger)) bad()
      const [i, axis, value] = tuple
      if ((axis !== 1 && axis !== 2) || map.grid[i] !== SOLID || map.axis[i]) bad()
      const coord = value / 10000
      if (Math.abs(coord - (axis === 1 ? center(i).x : center(i).y)) > 0.05) bad()
      map.axis[i] = axis
      map.surface[i] = coord
    }
    map.lost = true
    map.frames = 1
    map.counts()
    return map
  }
}
