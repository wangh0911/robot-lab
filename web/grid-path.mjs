// The rectangle bounds the experiment's coordinate frame. It contains no floor plan.
// Every traversable cell must have been observed from the robot.
export const CELL = 0.05,
  COLS = 160,
  ROWS = 108,
  SIZE = COLS * ROWS,
  RANGE = 4.2
export const UNKNOWN = 0,
  FREE = 1,
  SOLID = 2
export const valid = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS
export const at = (x, y) => {
  const ix = Math.floor(x / CELL),
    iy = Math.floor(y / CELL)
  return valid(ix, iy) ? ix + iy * COLS : -1
}
export const center = (i) => ({
  x: ((i % COLS) + 0.5) * CELL,
  y: (Math.floor(i / COLS) + 0.5) * CELL,
})
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const maxD = 16
// Exact squared Euclidean distance in cells, truncated beyond the planning horizon.
// Horizontal nearest seed in each row, then a bounded vertical minimum of parabolas.
export function distances(seeds) {
  const row = new Uint16Array(SIZE),
    result = new Uint16Array(SIZE)
  const sq = new Uint16Array(maxD + 1)
  for (let i = 0; i <= maxD; i++) sq[i] = i * i
  for (let y = 0; y < SIZE; y += COLS) {
    let d = maxD
    for (let i = y; i < y + COLS; i++) {
      d = seeds[i] ? 0 : Math.min(maxD, d + 1)
      row[i] = sq[d]
    }
    d = maxD
    for (let i = y + COLS - 1; i >= y; i--) {
      d = seeds[i] ? 0 : Math.min(maxD, d + 1)
      row[i] = Math.min(row[i], sq[d])
    }
  }
  for (let i = 0; i < SIZE; i++) {
    let value = row[i]
    for (let k = 1; k < maxD && sq[k] < value; k++) {
      const j = k * COLS
      if (i >= j) value = Math.min(value, row[i - j] + sq[k])
      if (i + j < SIZE) value = Math.min(value, row[i + j] + sq[k])
    }
    result[i] = value
  }
  return result
}

class MinHeap {
  heap = []
  push(i, cost) {
    const h = this.heap
    let at = h.length
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (h[parent].cost <= cost) break
      h[at] = h[parent]
      at = parent
    }
    h[at] = { i, cost }
  }
  pop() {
    const h = this.heap,
      first = h[0],
      last = h.pop()
    if (h.length) {
      let j = 0
      while (2 * j + 1 < h.length) {
        let k = 2 * j + 1
        if (k + 1 < h.length && h[k + 1].cost < h[k].cost) k++
        if (last.cost <= h[k].cost) break
        h[j] = h[k]
        j = k
      }
      h[j] = last
    }
    return first.i
  }
}
const directions = []
for (let u = -1; u <= 1; u++)
  for (let v = -1; v <= 1; v++) if (u || v) directions.push([u, v * COLS, Math.hypot(u, v)])
const views = Array.from({ length: 68 }, (_, i) => [
  Math.cos((i * Math.PI) / 34),
  Math.sin((i * Math.PI) / 34),
])

export class GridPath {
  constructor(grid, low, ignore, axis, surface) {
    this.grid = grid
    const edge = new Uint8Array(SIZE),
      solid = new Uint8Array(SIZE)
    for (let i = 0; i < SIZE; i++) {
      const cargo = low[i] && (!ignore || distance(center(i), ignore) > 0.155)
      // The finite coordinate frame is already eroded below. Don't count an
      // observed perimeter wall *again* at the centre of its inward-shifted cell.
      const x = i % COLS,
        y = Math.floor(i / COLS)
      const border =
        grid[i] === SOLID &&
        ((axis?.[i] === 1 &&
          ((x === 0 && surface[i] < 0.01) ||
            (x === COLS - 1 && surface[i] > COLS * CELL - 0.01))) ||
          (axis?.[i] === 2 &&
            ((y === 0 && surface[i] < 0.01) ||
              (y === ROWS - 1 && surface[i] > ROWS * CELL - 0.01))))
      solid[i] = (grid[i] === SOLID && !border) || cargo ? 1 : 0
      edge[i] = (grid[i] !== FREE && !border) || cargo ? 1 : 0
    }
    this.cost = distances(edge)
    this.solid = distances(solid)
    this.blocked = new Uint8Array(SIZE)
    for (let i = 0; i < SIZE; i++) {
      const x = i % COLS,
        y = (i / COLS) | 0
      // 0.417 m swept half diagonal, 8 cm safety margin, 4 cm raster allowance.
      this.blocked[i] = this.cost[i] < 117 || Math.min(x, y, COLS - x - 1, ROWS - y - 1) < 10
    }
  }
  clearance(p, knownOnly = false) {
    const i = at(p.x, p.y)
    if (i < 0) return 0
    const d = knownOnly ? this.solid[i] : this.cost[i]
    return Math.min(p.x, p.y, COLS * CELL - p.x, ROWS * CELL - p.y, Math.sqrt(d) * CELL - 0.034)
  }
  clear(a, b, tracking = false) {
    const n = Math.ceil(distance(a, b) / 0.02) || 1
    for (let k = 0; k <= n; k++) {
      const i = at(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)
      if (i < 0) return false
      if (
        this.blocked[i] &&
        (!tracking ||
          this.cost[i] < 110 ||
          Math.min(
            i % COLS,
            COLS - 1 - (i % COLS),
            Math.floor(i / COLS),
            ROWS - 1 - Math.floor(i / COLS),
          ) < 10)
      )
        return false
    }
    return true
  }
  // Prefer an extra cell of separation under noisy ranging. This view
  // may only add forbidden cells, never clear a blocked or unseen cell.
  padded() {
    if (!this.wide) {
      const extra = Object.create(this)
      extra.blocked = this.blocked.map((b, i) =>
        b ||
        this.cost[i] < 144 ||
        Math.min(
          i % COLS,
          COLS - 1 - (i % COLS),
          Math.floor(i / COLS),
          ROWS - 1 - Math.floor(i / COLS),
        ) < 11
          ? 1
          : 0,
      )
      this.wide = extra
    }
    return this.wide
  }
  // Prefer the middle of a bend. A global inflation alone can discard an
  // otherwise spacious path because of a single narrow corridor elsewhere.
  centerBends(result) {
    const path = result.path.slice()
    const score = (a, b) => {
      const length = distance(a, b)
      const n = Math.max(1, Math.ceil(length / 0.02))
      let cost = length
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n,
          y = a.y + ((b.y - a.y) * k) / n
        const i = at(x, y)
        if (i < 0 || this.blocked[i]) return Infinity
        const margin = Math.min(
          Math.sqrt(this.cost[i]) * CELL,
          x,
          y,
          COLS * CELL - x,
          ROWS * CELL - y,
        )
        cost += (length / n) * 30 * Math.max(0, 0.68 - margin) ** 2
      }
      return cost
    }
    for (let i = 1; i < path.length - 1; i++) {
      const a = path[i - 1],
        b = path[i],
        c = path[i + 1]
      let best = score(a, b) + score(b, c)
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++) {
          const p = { x: b.x + dx * CELL, y: b.y + dy * CELL }
          const cost = score(a, p) + score(p, c)
          if (cost < best - 1e-5) {
            best = cost
            path[i] = p
          }
        }
    }
    return { ...result, path }
  }
  validRoute(p, path) {
    if (path.length < 2) return false
    for (let i = 1; i < path.length; i++)
      if (!this.clear(i === 1 ? p : path[i - 1], path[i], true)) return false
    return true
  }
  // A* for a fixed destination. Dijkstra for the frontier search, which scores
  // many destinations using a single connected-component traversal.
  search(s, g = -1) {
    const previous = new Int32Array(SIZE).fill(-1),
      cost = new Float32Array(SIZE).fill(Infinity),
      closed = new Uint8Array(SIZE),
      open = new MinHeap()
    open.push(s, 0)
    cost[s] = 0
    previous[s] = s
    while (open.heap.length) {
      const i = open.pop()
      if (closed[i]) continue
      if (i === g) break
      closed[i] = 1
      for (const [dx, dy, d] of directions) {
        const j = i + dx + dy
        if (this.blocked[j] || closed[j] || this.blocked[i + dx] || this.blocked[i + dy]) continue
        const score = cost[i] + d * (this.cost[j] < 150 ? 1.13 : 1)
        if (score >= cost[j] - 1e-5) continue
        previous[j] = i
        cost[j] = score
        open.push(
          j,
          score +
            (g < 0
              ? 0
              : Math.hypot((j % COLS) - (g % COLS), Math.floor(j / COLS) - Math.floor(g / COLS))),
        )
      }
    }
    return { cost, previous }
  }
  path(start, goal, s, g, previous) {
    const rev = [goal]
    if (g !== s)
      for (let i = previous[g]; i !== s; i = previous[i]) {
        if (i < 0 || rev.length > SIZE) return []
        rev.push(center(i))
      }
    const out = [{ ...start }]
    while (rev.length) {
      let k = 0
      while (k < rev.length && !this.clear(out.at(-1), rev[k])) k++
      if (k >= rev.length) return []
      out.push({ ...rev[k] })
      rev.length = k
    }
    return out
  }
  result(path = [], partial = false) {
    return { blocked: this.blocked, path, partial }
  }
  plan(start, goal) {
    if (!goal) return this.result()
    const s = at(start.x, start.y),
      g = at(goal.x, goal.y)
    if (s < 0 || g < 0 || this.blocked[s] || this.blocked[g]) return this.result()
    if (this.clear(start, goal)) return this.result([{ ...start }, { ...goal }])
    const { previous } = this.search(s, g)
    return this.result(previous[g] < 0 ? [] : this.path(start, goal, s, g, previous))
  }
  // Estimate visible new area without raycasting the simulator. Rays stop at the
  // first occupied cell. No reward for tiny holes or isolated unobserved pixels.
  gain(i) {
    const x = (i % COLS) + 0.5,
      y = Math.floor(i / COLS) + 0.5
    let amount = 0
    for (const [dx, dy] of views) {
      for (let k = 9; k < RANGE / CELL; k += 1) {
        const col = Math.floor(x + k * dx),
          row = Math.floor(y + k * dy)
        if (!valid(col, row)) break
        const cell = this.grid[col + row * COLS]
        if (cell === SOLID) break
        if (cell === UNKNOWN) {
          amount += 1 - ((k * CELL) / RANGE) * 0.7
          break
        }
      }
    }
    return amount
  }
  frontier(start, visited = [], toward) {
    const s = at(start.x, start.y)
    if (s < 0 || this.blocked[s]) return this.result()
    const { cost, previous } = this.search(s)
    const candidates = []
    for (let y = 11; y < ROWS - 10; y += 4)
      for (let x = 11; x < COLS - 10; x += 4) {
        const i = y * COLS + x
        if (previous[i] === -1 || cost[i] < 10) continue
        const p = center(i)
        if (visited.some((q) => distance(p, q) < 0.73)) continue
        const gain = this.gain(i)
        if (gain < 1.85) continue
        const walk = cost[i] * CELL
        let score = gain / (1 + 0.16 * walk)
        if (toward) score += 4 * (distance(start, toward) - distance(p, toward)) - 0.42 * walk
        candidates.push({ i, p, score })
      }
    candidates.sort((a, b) => b.score - a.score)
    for (const { i, p } of candidates) {
      const path = this.path(start, p, s, i, previous)
      if (path.length) return this.result(path, true)
    }
    return this.result()
  }
}
