import { parts as original } from './spec15.mjs'
import { plates as legacy } from './plates15.mjs'
// z, y, outside tread radius in mm, starting with the drive. CCW in side view.
export const wheels = [
  [-165, 80, 80],
  [150, 30, 30],
  [216, 60, 42],
]
export const rollers = [
  [-45, 30, 30],
  [50, 30, 30],
]
// Tangents and arcs of a taut belt. Offset is normal distance inward from the road face.
export function loop(offset = 5) {
  const angles = wheels.map(([z, y, r], i) => {
    const [Z, Y, R] = wheels[(i + 1) % wheels.length]
    return Math.atan2(Y - y, Z - z) - Math.asin((R - r) / Math.hypot(Y - y, Z - z))
  })
  const segments = []
  let length = 0
  for (const [i, [z, y, r]] of wheels.entries()) {
    const a = angles[i],
      [Z, Y, R] = wheels[(i + 1) % 3]
    const l = Math.sqrt((Z - z) ** 2 + (Y - y) ** 2 - (R - r) ** 2),
      b = angles[(i + 1) % 3] + (i === 2 ? 2 * Math.PI : 0)
    const start = length
    segments.push([
      (length += l),
      (u) => [
        z + (r - offset) * Math.sin(a) + (u - start) * Math.cos(a),
        y - (r - offset) * Math.cos(a) + (u - start) * Math.sin(a),
        a,
      ],
    ])
    const begin = length
    segments.push([
      (length += (R - offset) * (b - a)),
      (u) => {
        const h = a + (u - begin) / (R - offset)
        return [Z + (R - offset) * Math.sin(h), Y - (R - offset) * Math.cos(h), h]
      },
    ])
  }
  return {
    length,
    approach: (angles[1] * 180) / Math.PI,
    at(d) {
      const u = ((d % length) + length) % length
      return segments.find(([end]) => end > u)[1](u)
    },
  }
}
export const belt = loop()
// Place each flat shoe on the chord between successive outside contacts.
const outer = loop(0)
belt.shoe = (d) => {
  const u = (d * outer.length) / belt.length,
    half = outer.length / 112
  const [z, y] = outer.at(u - half),
    [Z, Y] = outer.at(u + half)
  const a = Math.atan2(Y - y, Z - z)
  return [(Z + z) / 2 - 5 * Math.sin(a), (Y + y) / 2 + 5 * Math.cos(a), a, Math.hypot(Z - z, Y - y)]
}
const hull = []
for (const [z, y, r] of wheels)
  for (const sign of [-1, 1])
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24
      hull.push(0.049 * sign, (y - r * Math.cos(a)) / 1000, (z + r * Math.sin(a)) / 1000)
    }
export const armBudget = [
  ['双侧空心梁', 66, 132, 307],
  ['腕部导轨与拉索', 98, 284, 275],
  ['手指和横梁', 78, 324, 247],
  ['轮毂和紧固件', 58, 18, 370],
]
const grams = armBudget.reduce((s, a) => s + a[1], 0)
const mean = (i) => armBudget.reduce((s, a) => s + a[1] * a[i], 0) / grams / 1000
export const parts = original.map(
  (a, i) =>
    ({
      0: [a[0], 2, 1.54, 0.073, 0.012, '斜接近段与双支重轮'],
      1: [a[0], 2, 0.64, 0.08, -0.165, '后驱轴后移 25 mm'],
      3: [a[0], 1, 1.8, 0.09, -0.019, '下移 25 mm · 后移 37 mm'],
      4: [a[0], 1, 0.6, 0.204, -0.018, '缩短托柱 28 mm'],
      6: [a[0], 2, 0.52, 0.382, -0.038, '16/32 齿同步带减速'],
      7: [a[0], 2, grams / 1000, mean(3), mean(2), '双梁与拉索腕预算'],
    })[i] ?? a,
)
const fixed = (k) => parts.reduce((s, p, i) => s + (i === 7 ? 0 : p[1] * p[2] * (k ? p[k] : 1)), 0)
export const mount = { x: 0.136, y: 0.076, z: 0.025 }
export const B = {
  mount,
  arm: grams,
  lever: mean(2),
  armY: mean(3),
  fixed: fixed(0),
  sy: fixed(3),
  sz: fixed(4),
  front: 0.15,
  rear: 0.165,
  ratio: 32 / 16,
  eta: 0.9,
  hull: new Float32Array(hull),
}
const grid = (x, y, d) => [-x, x].flatMap((a) => [-y, y].map((b) => [a, b, d]))
export const plates = [
  { ...legacy[0], id: 'B01' },
  { ...legacy[1], id: 'B02' },
  // local u=z-25, v=y-76
  {
    id: 'B03',
    name: '履带轴座侧板',
    w: 420,
    h: 108,
    t: 4,
    holes: [
      [-190, 4, 12],
      [191, -16, 8.5, 8],
      ...rollers.concat([wheels[1]]).map(([z, y]) => [z - 25, y - 76, 6.5]),
      ...[-100, 92].flatMap((z) => [48, 100].map((y) => [z - 25, y - 76, 5.5])),
    ],
  },
  { ...legacy[3], id: 'B04' },
  {
    id: 'B05',
    name: '电控托板',
    w: 250,
    h: 212,
    t: 4,
    holes: [
      ...[-84, 84].flatMap((x) => [-60, 60].map((z) => [x, z + 10, 4.5])),
      ...[
        [-78, 8, 42, 80],
        [41, -31, 94, 78],
        [35, 56, 84, 36],
      ].flatMap(([x, z, w, h]) =>
        grid(w / 2, h / 2, 3.4).map(([a, b, d]) => [a + x, b + z + 10, d]),
      ),
    ],
  },
  {
    id: 'B06',
    name: '肩轴双支承板',
    w: 128,
    h: 52,
    t: 6,
    holes: [
      [30, 0, 22],
      [-30, 0, 12, 6],
      ...grid(56, 19, 4.5),
      ...[-15, 15].flatMap((x) => [-15, 15].map((y) => [x - 30, y, 3.4, 6])),
    ],
  },
]
B.sidePlate = plates[2]
export const hardware = [
  ['履带总成固定', 'M5×16', 8, 'B03 至侧梁 · 贴合安装，螺纹深度待核'],
  ['前导轮', 'Ø8 肩轴', 2, 'B03 槽宽 8.5 · 中心调节 ±4'],
  ['驱动轴', 'Ø10 输出轴', 2, 'B03 Ø12 避空 · 电机侧支承'],
  ['支重轮', 'Ø6 肩轴', 6, 'B03 Ø6.5 通孔'],
  ['底部立柱', 'M5×12', 8, 'B01 / B02 与四根 2020 柱端'],
  ['上部立柱', 'M5×12', 4, 'B01 至上部 2020 柱端'],
  ['抽屉导轨', 'M4×10', 4, 'B02 与导轨'],
  ['肩顶盖', 'M5×12', 4, 'B04 与上横梁'],
  ['电控托柱', 'M4 双端螺纹柱 14 mm', 4, 'B01 至 B05，另配 M4×8 共 8 枚'],
  ['板卡转接', 'M3×10', 12, 'B05 三组转接孔 · 按实板复核'],
  ['肩轴', 'Ø10×112', 2, 'B06 双支承 · 轴向定位待定'],
  ['肩部轴承', '10×22×6', 4, 'B06 名义孔 Ø22，配合公差未定'],
  ['肩板对拉', 'M4×40', 8, '两块 B06 之间 20 mm 隔套 · 配锁母'],
  ['肩部驱动座', 'M3×10', 8, '内侧 B06，槽中心调节 ±3'],
  ['肩传动', '16T / 32T 节距 3 mm', 2, '每侧一对 · 带宽 9 · 64 齿带试配'],
]
export function plateChecks(p) {
  const h = p.holes
  let edge = Infinity,
    web = Infinity
  for (const [i, [x, y, d, s = 0]] of h.entries()) {
    edge = Math.min(edge, (p.w - d - s) / 2 - Math.abs(x), (p.h - d) / 2 - Math.abs(y))
    for (const [X, Y, D, S = 0] of h.slice(0, i))
      web = Math.min(
        web,
        Math.hypot(Math.max(0, Math.abs(X - x) - (S + s) / 2), Y - y) - (D + d) / 2,
      )
  }
  return { edge, web }
}
