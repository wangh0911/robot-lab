// Colour teaching and connected RGB-D regions, no segmentation IDs from the simulator.
import { median } from './scan32.mjs'
import { link } from './open32.mjs'
export const palette = { 橙: 0xf58b22, 蓝: 0x337ee5, 绿: 0x36ab65, 紫: 0x9447ce, 红: 0xe44a45, 青: 0x22bdc7 }
const tones = Object.entries(palette).map(([key, c]) => {
  const q = [c >> 16, (c >> 8) & 255, c & 255],
    m = Math.hypot(...q)
  return { key, v: q.map((x) => x / m) }
})
function label(r, g, b) {
  if (Math.max(r, g, b) - Math.min(r, g, b) < 43) return 0
  const m = Math.hypot(r, g, b)
  return 1 + tones.findIndex(({ v }) => r * v[0] + g * v[1] + b * v[2] > 0.9995 * m)
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export function regions({ w, h, f, depth, rgba, pose: p }) {
  const n = w * h,
    ids = new Uint8Array(n),
    q = new Int32Array(n),
    out = []
  const c = Math.cos(p.tilt),
    s = Math.sin(p.tilt),
    u = Math.cos(p.yaw),
    v = Math.sin(p.yaw)
  for (let k = 0; k < n; k++) {
    if (depth[k] > 0.14 && depth[k] < 1.75) ids[k] = label(rgba[4 * k], rgba[4 * k + 1], rgba[4 * k + 2])
  }
  for (let k = 0; k < n; k++) {
    const id = ids[k]
    if (!id) continue
    let count = 1,
      l = w,
      r = 0,
      t = h,
      b = 0
    ids[k] = 0
    q[0] = k
    const points = []
    for (let i = 0; i < count; i++) {
      const j = q[i],
        x = j % w,
        y = Math.floor(j / w),
        d = Math.round(depth[j] * 1000) * 0.001
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
      const up = (h / 2 - y - 0.5) / f,
        side = ((x + 0.5 - w / 2) * d) / f,
        z = p.height + (s + up * c) * d,
        along = (c - up * s) * d
      points.push([p.x + along * u + side * v, p.y + along * v - side * u, z])
      for (const a of [j + 1, j - 1, j + w, j - w])
        if (ids[a] === id && Math.abs((a % w) - x) <= 1 && Math.abs(depth[j] - depth[a]) < 0.033) {
          ids[a] = 0
          q[count++] = a
        }
    }
    if (count < 105 || r - l < 8 || b - t < 6) continue
    const heights = points.map((a) => a[2]).sort((a, b) => a - b)
    const bottom = Math.max(0, heights[Math.floor(count * 0.002)] - 0.00035),
      top = heights[Math.floor(count * 0.998)]
    if (top < 0.022 || top > 0.98) continue
    const cap = points.filter((a) => a[2] > top - 0.0013)
    const flat = cap.length > count * 0.048
    const used = flat ? cap : points
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity
    for (const a of used) {
      x0 = Math.min(a[0], x0)
      x1 = Math.max(a[0], x1)
      y0 = Math.min(a[1], y0)
      y1 = Math.max(a[1], y1)
    }
    const x = (x0 + x1) / 2,
      y = (y0 + y1) / 2,
      dx = x1 - x0 + 0.0005,
      dy = y1 - y0 + 0.0005
    const corners =
      used.filter((a) => ((a[0] - x) / dx) ** 2 + ((a[1] - y) / dy) ** 2 > 0.282).length / used.length
    const kind = !flat ? '侧面' : corners < 0.046 ? '圆罐' : '方盒'
    const clipped = l < 2 || r >= w - 2 || t < 2 || b >= h - 2
    const valid =
      !clipped && flat && Math.min(dx, dy) > 0.046 && Math.max(dx, dy) < 0.158 && top - bottom > 0.036
    const color = tones[id - 1].key
    out.push({
      x,
      y,
      dx,
      dy,
      top,
      bottom,
      kind,
      color,
      name: color + '色' + kind,
      valid,
      score: valid ? 0.97 : 0.64,
      key: color,
      rect: [l, t, r - l + 1, b - t + 1],
      pixels: count,
      clipped,
      above: [],
      below: [],
    })
  }
  for (const a of out)
    for (const b of out) {
      if (a === b || a.top >= b.top || Math.abs(a.top - b.bottom) > 0.012) continue
      if (Math.abs(a.x - b.x) < (a.dx + b.dx) * 0.49 && Math.abs(a.y - b.y) < (a.dy + b.dy) * 0.49) {
        a.above.push(b.name)
        b.below.push(a.name)
      }
    }
  return out.sort((a, b) => a.rect[0] - b.rect[0])
}
export function choose(hits, query) {
  const color = Object.keys(palette).find((c) => query.includes(c))
  if (
    !/^(?:左侧?|右侧?)?(?:[橙蓝绿紫红青]色?)?(?:方盒|纸盒|盒子?|小盒|圆罐|易碎罐|罐子?|物品|软包|包装|高盒)?$/.test(
      query,
    )
  )
    throw Error('离线无法确认该描述，请选可见物品或联网')
  const kind = /盒|箱|包/.test(query) ? '方盒' : /杯|罐|圆/.test(query) ? '圆罐' : null
  if (!color && !kind) throw Error('离线请指定色彩或轮廓，其他描述请联网')
  let list = hits.filter(
    (h) => (!color || h.color === color) && (!kind || h.kind === kind || h.kind === '侧面'),
  )
  if (list.length > 1 && /[左右]/.test(query)) list = [query.includes('左') ? list[0] : list.at(-1)]
  if (list.length > 1) throw Error('多个相似目标，请指定左侧或右侧')
  return list[0]
}
export function matchCloud(data, hits) {
  const hit = link(data, hits, true)
  if (!hit) throw Error('云端未确认目标')
  return hit
}
export function fuse33(frames) {
  if (
    frames.length !== 3 ||
    frames.some((a) => !a?.valid || a.color !== frames[0].color || a.kind !== frames[0].kind)
  )
    return null
  const g = { ...frames[2] }
  for (const k of ['x', 'y', 'bottom', 'top', 'dx', 'dy']) {
    const v = frames.map((a) => a[k])
    if (!v.every(Number.isFinite) || Math.max(...v) - Math.min(...v) > 0.004) return null
    g[k] = median(v)
  }
  return g
}
