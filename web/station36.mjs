import * as T from './vendor/three.module.min.js'
import { mesh, capture } from './sense34.mjs'
import { wrap } from './drive35.mjs'
import { STAGE } from './energy36.mjs'
export const FACE = 0.7,
  REACH = 0.426,
  SEAT = 0.418,
  ID = '1011001'
// Optional additional west-facing bays for SIM 37. Earlier scenes use the original station.
export const bays = [
  { x: FACE, y: STAGE.y },
  { x: FACE, y: 1.01 },
  { x: 1.04, y: 3.98 },
]
const physical = (c) => c.mount ?? bays[c.bay ?? 0] ?? bays[0]
export function station(c) {
  if (c.mount) {
    const { x, y, a } = c.mount,
      u = Math.cos(a),
      v = Math.sin(a)
    const w = 0.08 * Math.abs(u) + 0.452 * Math.abs(v),
      h = 0.08 * Math.abs(v) + 0.452 * Math.abs(u)
    return { x: x - 0.04 * u - w / 2, y: y - 0.04 * v - h / 2, w, h, z: 0.66, name: '充电桩' }
  }
  return {
    x: physical(c).x - 0.08,
    y: physical(c).y + c.offset / 1000 - 0.226,
    w: 0.08,
    h: 0.452,
    z: 0.66,
    name: '充电桩',
  }
}
export function buildStation(scene, c) {
  const root = new T.Group()
  scene.add(root)
  root.position.set(physical(c).x, 0, -physical(c).y - c.offset / 1000)
  root.rotation.y = c.mount?.a ?? 0
  const panel = (x, y, z, w, h, d, hex) => mesh(root, x, y, z, w, h, d, hex)
  panel(-0.04, 0.327, 0, 0.076, 0.654, 0.442, 0x23444c)
  panel(-0.003, 0.336, 0, 0.007, 0.571, 0.409, 0xf0e3c2)
  panel(0.002, 0.535, 0, 0.006, 0.162, 0.255, 0x172d36)
  const code = c.fault === 'wrong' ? '0010110' : ID
  const ink = []
  for (const k of [-1, 1]) {
    ink.push(panel(0.006, 0.535, k * 0.099, 0.004, 0.095, 0.017, 0x12ffff))
    panel(0.002, 0.127, k * 0.094, 0.01, 0.065, 0.058, 0xde994c)
  }
  for (let i = 0; i < 7; i++)
    if (code[i] === '1') ink.push(panel(0.006, 0.535, (3 - i) * 0.022, 0.004, 0.048, 0.014, 0xfffdf3))
  const lamp = panel(0.006, 0.374, 0, 0.009, 0.022, 0.22, 0x169880)
  return { root, lamp, hide: (flag) => ink.forEach((o) => (o.visible = !flag)) }
}
// All inputs to the decoder are rendered pixels, optical depth and camera calibration.
// Outer bars define scale. Payload bits run left to right in the camera image.
export function decode({ w, h, f, rgba, depth }) {
  const rows = []
  for (let y = 6; y < h - 6; y += 2) {
    const runs = []
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        k = i * 4
      if (
        rgba[k] < rgba[k + 1] * 0.42 &&
        rgba[k + 1] > 90 &&
        rgba[k + 2] > 90 &&
        depth[i] > 0.12 &&
        depth[i] < 1.25
      ) {
        const last = runs.at(-1)
        if (last && x === last[1] + 1) last[1] = x
        else runs.push([x, x])
      }
    }
    const good = runs.filter((a) => a[1] - a[0] >= 3)
    if (good.length !== 2) continue
    const [l, r] = good.map(([a, b]) => (a + b + 1) / 2)
    if (r - l > 66) rows.push({ y, l, r })
  }
  if (rows.length < 15) return null
  const { y, l, r } = rows[rows.length >> 1]
  const at = (x) => y * w + Math.floor(x)
  const dl = depth[at(l)],
    dr = depth[at(r)]
  const xl = ((w / 2 - l) * dl) / f,
    xr = ((w / 2 - r) * dr) / f
  const span = Math.hypot(xl - xr, dl - dr)
  if (!Number.isFinite(span) || Math.abs(span - 0.198) > 0.008) return null
  let code = ''
  for (let j = 0; j < 7; j++) {
    const fraction = (0.099 + (j - 3) * 0.022) / 0.198
    const x = l + ((r - l) * fraction * dr) / (dl * (1 - fraction) + fraction * dr)
    let white = 0
    for (let k = -1; k <= 1; k++) {
      const i = 4 * (at(x) + k)
      if (Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) > 130) white++
    }
    code += white >= 2 ? '1' : '0'
  }
  const angle = Math.atan2(dr - dl, xl - xr),
    x = (dl + dr) / 2 + 0.07,
    z = (xl + xr) / 2
  return {
    code,
    l,
    r,
    y,
    angle,
    range: x * Math.cos(angle) + z * Math.sin(angle) + 0.008,
    cross: z * Math.cos(angle) - x * Math.sin(angle),
  }
}
export function see(h, blind = false) {
  h.station.hide(blind)
  h.pan = 0
  h.tilt = 0
  capture(h)
  h.station.hide(false)
  return decode(h.frame)
}
// Geometric spring switches are independent of the decoded vision estimate.
export function switches(p, c) {
  if (c.mount) {
    const { x, y, a } = c.mount,
      u = Math.cos(a),
      v = Math.sin(a)
    return switches(
      { x: FACE + (p.x - x) * u + (p.y - y) * v, y: STAGE.y - (p.x - x) * v + (p.y - y) * u, a: p.a - a },
      { offset: 0 },
    )
  }
  const yaw = wrap(p.a - Math.PI),
    lat = p.y - physical(c).y - c.offset / 1000
  const pair = [-1, 1].map((k) => {
    const travel = physical(c).x - (p.x - REACH * Math.cos(yaw) + k * 0.094 * Math.sin(yaw))
    const shift = lat - REACH * Math.sin(yaw) + k * 0.094 * (1 - Math.cos(yaw))
    return { travel, shift, ok: travel > 0.002 && travel < 0.014 && Math.abs(shift) < 0.006 }
  })
  return {
    pair,
    closed: pair.every((t) => t.ok) && Math.abs(yaw) < 0.01745,
    mm: 1000 * lat,
    yaw: (yaw * 180) / Math.PI,
    gap: 1000 * (p.x - FACE - SEAT),
  }
}
