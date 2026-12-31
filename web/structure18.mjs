// Engineering screening only. mm, N, MPa, kg. All material data and limits are hypotheses.
import { B, parts, plates, plateChecks, armBudget } from './spec17.mjs'
import { armPoint, mech } from './spec15.mjs'
export const material = { E: 69000, yield: 180, rho: 2.7e-6, shaftYield: 250, limit: 2 }
const count = [1, 1, 2, 1, 1, 4]
const positions = [
  [171, 0],
  [43, 0],
  [76, 25],
  [411, 0],
  [189, -10],
  [382, -30],
]
const holes = [
  [-124, -64, 0, 64, 124].map((y) => [0, y, 40, 112]),
  [-117, -58, 0, 58, 117].map((y) => [0, y, 38, 94]),
  [
    [-158, 0, 28, 22],
    [-32, 0, 32, 94],
    [128, 0, 28, 40],
  ],
  [
    [-94, 0, 32, 56],
    [94, 0, 32, 56],
  ],
  [
    [-78, 18, 24, 0],
    [39, -21, 40, 36],
    [35, 66, 18, 44],
  ],
  [],
]
export function net(p) {
  let area = p.w * p.h,
    x = 0,
    y = 0
  for (const [u, v, d, s = 0] of p.holes) {
    const a = (Math.PI * d * d) / 4 + s * d
    area -= a
    x -= a * u
    y -= a * v
  }
  // Conservative upper bound on removed width in a cut perpendicular to local u.
  let width = p.h
  for (const [u, , d, s = 0] of p.holes) {
    const edge = u - (s + d) / 2
    const cut = p.holes.reduce(
      (q, [a, , b, c = 0]) => q + (Math.abs(a - edge) <= (b + c) / 2 + 1e-8 ? b : 0),
      0,
    )
    width = Math.min(width, p.h - cut)
  }
  return { kg: area * p.t * material.rho, x: x / area, y: y / area, width, ...plateChecks(p) }
}
export function layout(scales, reinforced = false) {
  const shaft = reinforced ? 7 : 6,
    height = reinforced ? 14 : 12
  const shaftExtra = ((3 * (shaft ** 2 - 36) * Math.PI) / 4) * 96 * 7.85e-6
  const beamExtra = 2 * (height - 12) * 684 * material.rho
  const arm = B.arm + 1000 * beamExtra
  const sheets = plates.map((p, i) => {
    const f = scales[i]
    return {
      ...p,
      id: (f ? 'L' : 'B') + p.id.slice(1),
      holes: [
        ...p.holes.map((h) =>
          reinforced && i === 2 && h[2] === 5.5
            ? [h[0] === -125 ? -115 : h[0], h[1] === -28 ? -22 : h[1], 5.5]
            : i === 2 && h[2] === 6.5
              ? [h[0], h[1], shaft + 0.5]
              : h,
        ),
        ...(f ? holes[i].map(([x, y, d, s]) => [x, y, Math.round(d * f), Math.round(s * f)]) : []),
      ],
    }
  })
  // Remove all sheets from group estimates before adding measured section volumes.
  const other = [1.14, null, 1.06, null, 0.35, null, 0.4]
  const budget = parts.map(([name, n, m, y, z], i) => [name, n, other[i] ?? m, y, z])
  budget[0][2] += shaftExtra
  budget[7][2] += beamExtra
  for (const [i, axis] of [
    [3, 307],
    [4, 132],
  ])
    budget[7][i] = (parts[7][i] * B.arm + beamExtra * axis) / arm
  const data = sheets.map((p, i) => {
    const m = net(p),
      [y, z] = positions[i],
      upright = i === 2 || i === 5
    budget.push([
      p.id + p.name,
      count[i],
      m.kg,
      (y + (upright ? m.y : 0)) / 1000,
      (z + (upright ? m.x : m.y)) / 1000,
    ])
    return m
  })
  const fixed = (k) =>
    budget.reduce((q, [, n, kg, y, z], i) => q + (i === 7 ? 0 : n * kg * [1, y, z][k]), 0)
  const spec = {
    ...B,
    mount: reinforced ? { ...B.mount, x: 0.137 } : B.mount,
    arm,
    armY: budget[7][3],
    lever: budget[7][4],
    fixed: fixed(0),
    sy: fixed(1),
    sz: fixed(2),
    sidePlate: sheets[2],
  }
  return {
    budget,
    sheets,
    data,
    spec,
    scales,
    height,
    shaft,
    beamExtra,
    mass: spec.fixed + (2 * arm) / 1000,
  }
}
export const base = layout(plates.map(() => 0))
export const standard = { grams: 250, load: 1.5, angle: 0, slide: 0 }
export function checkInput(p) {
  for (const [k, l, h] of [
    ['grams', 0, 800],
    ['load', 1, 4],
    ['angle', 0, 65],
    ['slide', 0, 218],
  ])
    if (!Number.isFinite(p[k]) || p[k] < l || p[k] > h) throw Error('参数越界 ' + k)
  if (p.angle && p.slide) throw Error('先收腕再抬臂')
}
function row(name, stress, deflection, limit, strength = material.yield) {
  const factor = strength / Math.max(1e-9, stress)
  return {
    name,
    stress,
    deflection,
    limit,
    factor,
    pass: factor >= material.limit && deflection <= limit,
  }
}
export function sheetLoads(model, p) {
  const { grams, load } = p
  const kg = model.mass + grams / 1000
  const cases = [
    [250, kg - 6, 1],
    [250, 1.8 + model.data[1].kg, 0.85],
    [124, kg * 0.05, 0.55],
    [284, 1.12 + model.data[3].kg, 0.55],
    [168, 0.35 + model.data[4].kg, 0.45],
    [26, 0.3 + grams / 1000, 0.25],
  ]
  return model.sheets.map((panel, i) => {
    const { width: b, edge, web } = model.data[i],
      t = panel.t
    const [L, m, limit] = cases[i],
      F = m * 9.81 * load
    const cant = i === 2 || i === 5
    const stress = (6 * F * L) / (b * t * t * (cant ? 1 : 4))
    const deflection = ((F * L ** 3) / (material.E * b * t ** 3)) * (cant ? 4 : 1 / 4)
    const r = row(panel.id + ' ' + panel.name, stress, deflection, limit)
    const clearance = Math.min(edge, web)
    return { ...r, force: F, clearance, width: b, pass: b > 0 && r.pass && clearance >= 4 }
  })
}
export const options = [0, 0.6, 0.8, 1, 1.2]
export function optimize(p = standard) {
  checkInput(p)
  // Each choice is tested with full uncut mass, so later cuts never reduce the design loads.
  const reinforced = layout(
    plates.map(() => 0),
    true,
  )
  const trials = options.map((f) => {
    const m = layout(
      plates.map((_, i) => (i === 5 ? 0 : f)),
      true,
    )
    return { f, m, rows: sheetLoads({ ...m, mass: reinforced.mass }, p) }
  })
  const chosen = plates.map((_, i) =>
    i === 5 ? 0 : (trials.filter((t) => t.rows[i].pass).at(-1)?.f ?? 0),
  )
  return { model: layout(chosen, true), trials }
}
export const light = optimize().model
export const models = { B: base, L: light }
export function driveLoad(angle, slide, mass, d = B) {
  const a = (angle * Math.PI) / 180
  const arm = d.lever * Math.cos(a) + (mech.shoulder - d.armY + 0.38 * slide) * Math.sin(a)
  return (9.81 * ((d.arm / 1000) * arm + mass * armPoint(angle, slide).z)) / (B.ratio * B.eta)
}
// Virtual work along the two inclined/straight segments, plus rigid wrist offset.
// Each station carries all outboard dead loads, shared by two parallel hollow beams.
export function beam(p, model = base) {
  checkInput(p)
  const a = (p.angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  const transform = (z, y) => [c * z - s * y, s * z + c * y]
  const path = [
    [0, 0],
    [128, -135],
    [284, -135],
  ].map((v) => transform(...v))
  const [tip] = transform(350, -135 - p.slide)
  const loads = [
    ...armBudget.map(([label, g, z, y], i) => [
      transform(z, y - 382 - (i === 1 || i === 2 ? p.slide : 0))[0],
      g + (i === 0 ? model.beamExtra * 1000 : 0),
    ]),
    [tip, p.grams],
  ]
  const H = model.height,
    I = (2 * (8 * H ** 3 - 6 * (H - 2) ** 3)) / 12,
    A = 2 * (8 * H - 6 * (H - 2))
  let peak = 0,
    deflection = 0
  const stations = []
  for (let i = 0; i < 2; i++) {
    const [x, y] = path[i],
      dx = path[i + 1][0] - x,
      dy = path[i + 1][1] - y,
      L = Math.hypot(dx, dy)
    for (let j = 0; j <= 64; j++) {
      const z = x + (dx * j) / 64
      let M = 0,
        N = 0
      for (const [u, g] of loads)
        if (u >= z) {
          const F = g * 0.00981 * p.load
          M += F * (u - z)
          N += (F * dy) / L
        }
      const stress = (Math.abs(M) * H) / 2 / I + Math.abs(N) / A
      peak = Math.max(peak, stress)
      stations.push({ x: z, y: y + (dy * j) / 64, stress })
      const ds = (L / 64) * (j === 0 || j === 64 ? 0.5 : 1)
      deflection += (ds / material.E) * ((M * (tip - z)) / I + (N * dy) / L / A)
    }
  }
  const moment = loads.reduce((s, [x, g]) => s + x * g * 0.00981 * p.load, 0)
  return {
    ...row('单臂双梁', peak, deflection, 1),
    moment,
    stations,
    drive: moment / (1000 * B.ratio * B.eta),
  }
}
export function assess(model, p) {
  const arm = beam(p, model),
    sheets = sheetLoads(model, p),
    g = 9.81 * p.load
  const total = (model.mass + p.grams / 1000) * g
  const W = (model.spec.arm / 1000 + p.grams / 1000) * g
  const belt = arm.moment / (48 / Math.PI)
  const R = W * (1 + 32 / 26) + belt / 2
  const bend = ((W * 32 + (belt * 26) / 4) * 32) / (Math.PI * 10 ** 3)
  const tau = (16 * arm.moment) / (Math.PI * 10 ** 3)
  const steel = material.shaftYield
  const joints = [
    row('肩轴 Ø10 · 弯扭', Math.hypot(bend, Math.sqrt(3) * tau), 0, 0, steel),
    row(
      '支重轮 Ø' + model.shaft + ' · 弯曲',
      (((32 * total) / 4) * 54) / (Math.PI * model.shaft ** 3),
      0,
      0,
      steel,
    ),
    row('侧梁 M5 · 单剪', (Math.sqrt(3) * total) / 8 / 14.2, 0, 0, steel),
    row('肩座 M4 · 单剪', (Math.sqrt(3) * R) / 2 / 8.78, 0, 0, steel),
    row('肩板轴承孔 · 挤压', R / (6 * 22), 0, 0),
  ]
  const all = [arm, ...sheets, ...joints]
  return {
    arm,
    sheets,
    joints,
    all,
    R,
    belt,
    pass: all.every((r) => r.pass) && arm.drive <= mech.torque,
  }
}
