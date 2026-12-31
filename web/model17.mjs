import * as T from './vendor/three.module.min.js'
import { box, cyl, group } from './model.mjs'
import { plates, belt, wheels, rollers, mount } from './spec17.mjs'
const metal = 0x97adb6,
  navy = 0x21394b,
  jade = 0x08867e,
  gold = 0xf99b38
function bearing(p, x, relieved) {
  const shape = new T.Shape()
  shape.absarc(0, 0, 0.011, 0, 2 * Math.PI, false)
  const cut = new T.Path()
  cut.absarc(0, 0, 0.005, 0, 2 * Math.PI, true)
  shape.holes.push(cut)
  const geo = new T.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }).translate(
    0,
    0,
    -0.003,
  )
  geo.userData.ring = [11, 5, 6]
  const obj = new T.Mesh(geo, new T.MeshStandardMaterial({ color: metal }))
  obj.name = '肩轴承'
  obj.rotation[relieved ? 'y' : 'x'] = Math.PI / 2
  obj.position.set(x, 0.382, 0)
  p.add(obj)
}
function shoulder(arm, seat, sign, panel, height = 12) {
  const relieved = height > 12
  const X = (n) => (n * sign) / 1000
  for (const x of [160, 186]) {
    panel(seat, 5, jade, X(x), 0.382, -0.03, true)
    bearing(seat, X(x), relieved)
  }
  for (const z of [-0.086, 0.026])
    for (const y of [0.363, 0.401]) {
      cyl(seat, metal, 0.004, 0.02, X(173), y, z, 'x')
      cyl(seat, navy, 0.002, 0.04, X(173), y, z, 'x')
      cyl(seat, gold, 0.004, 0.004, X(191), y, z, 'x')
    }
  cyl(seat, navy, 0.005, 0.112, X(212), 0.382, 0, 'x')
  cyl(seat, navy, 0.018, 0.05, X(132), 0.382, -0.06, 'x')
  cyl(seat, metal, 0.004, 0.022, X(168), 0.382, -0.06, 'x')
  for (const [z, r] of [
    [0, 0.048 / Math.PI],
    [-0.06, 0.024 / Math.PI],
  ]) {
    cyl(seat, gold, r, 0.009, X(173), 0.382, z, 'x')
  }
  const angle = Math.asin(0.024 / Math.PI / 0.06)
  for (const d of [-1, 1]) {
    box(
      seat,
      navy,
      0.009,
      0.002,
      0.06 * Math.cos(angle),
      X(173),
      0.382 + ((d * 0.036) / Math.PI) * Math.cos(angle),
      -0.03 - (0.036 / Math.PI) * Math.sin(angle),
      0,
    ).rotation.x = -angle * d
  }
  cyl(arm, navy, 0.035, relieved ? 0.046 : 0.056, 0, 0, 0, 'x')
  cyl(arm, jade, 0.028, relieved ? 0.046 : 0.06, 0, 0, 0, 'x')
  cyl(arm, gold, 0.014, relieved ? 0.046 : 0.064, 0, 0, 0, 'x')
  // Pair of rectangular tubes. Four walls, 12 × 8 with 1 mm wall.
  for (const x of relieved ? [-0.017, 0.017] : [-0.021, 0.021]) {
    for (const [start, end, y1, y2] of [
      [relieved ? 0.016 : 0, 0.128, relieved ? -0.016875 : 0, -0.135],
      [0.128, 0.284, -0.135, -0.135],
    ]) {
      const tube = group(arm, x, (y1 + y2) / 2, (start + end) / 2),
        l = Math.hypot(end - start, y2 - y1)
      tube.rotation.x = Math.atan2(y1 - y2, end - start)
      for (const d of [-1, 1]) {
        box(tube, metal, 0.001, height / 1000, l, d * 0.0035, 0, 0, 0)
        box(tube, navy, 0.006, 0.001, l, 0, (d * (height - 1)) / 2000, 0, 0)
      }
    }
    cyl(arm, jade, 0.023, 0.014, x, -0.135, 0.128, 'x')
  }
  cyl(arm, gold, 0.009, 0.064, 0, -0.135, 0.128, 'x')
  box(arm, jade, 0.059, 0.026, 0.031, 0, -0.135, 0.284)
  box(arm, navy, 0.005, 0.004, 0.14, 0, -0.132, 0.206)
}
function truckParts(truck, s, shaft = 6) {
  for (const [z, y, r] of [...rollers, wheels[1], wheels[2]]) {
    cyl(truck, metal, r === 42 ? 0.004 : shaft / 2000, 0.096, 0.182 * s, y / 1000, z / 1000, 'x')
    cyl(truck, jade, 0.008, 0.006, 0.238 * s, y / 1000, z / 1000, 'x')
  }
  for (const z of [shaft > 6 ? -0.09 : -0.1, 0.092])
    for (const y of [shaft > 6 ? 0.054 : 0.048, 0.1]) {
      cyl(truck, metal, 0.0025, 0.016, 0.131 * s, y, z, 'x')
      cyl(truck, gold, 0.0045, 0.003, (shaft > 6 ? 0.1405 : 0.1395) * s, y, z, 'x')
    }
}
export const revision = {
  mount,
  plates,
  belt,
  truckParts,
  shoulder,
  rims: [...wheels, ...rollers].map(([z, y, r]) => [
    z / 1000,
    y / 1000,
    (r - (r === 80 ? 15 : 10)) / 1000,
  ]),
}
