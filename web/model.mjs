import * as T from './vendor/three.module.min.js'
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js'
import { spread, REACH } from './physics.mjs'
const ivory = 0xf4efe1,
  dark = 0x253541,
  rubber = 0x101b25,
  metal = 0x889da5,
  orange = 0xff8529,
  light = 0x62ffed
function add(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj)
  obj.position.set(x, y, z)
  return obj
}
const group = (parent, ...pos) => add(parent, new T.Group(), ...pos)
const mats = new Map(),
  geos = new Map()
function material(c) {
  if (!mats.has(c))
    mats.set(
      c,
      c === light
        ? new T.MeshBasicMaterial({ color: c })
        : new T.MeshStandardMaterial({
            color: c,
            metalness: [dark, metal].includes(c) ? 0.42 : 0.1,
            roughness: 0.56,
          }),
    )
  return mats.get(c)
}
function mesh(p, key, gen, c, x, y, z) {
  if (!geos.has(key)) geos.set(key, gen())
  return add(p, new T.Mesh(geos.get(key), material(c)), x, y, z)
}
function box(p, c, w, h, d, x, y, z, b = 0.004) {
  return mesh(
    p,
    [w, h, d, b].join(),
    () => (b ? new RoundedBoxGeometry(w, h, d, 2, b) : new T.BoxGeometry(w, h, d)),
    c,
    x,
    y,
    z,
  )
}
function cyl(p, c, r, h, x, y, z, axis = 'y') {
  const m = mesh(p, 'c' + r + ',' + h, () => new T.CylinderGeometry(r, r, h, 32), c, x, y, z)
  if (axis === 'x') m.rotation.z = Math.PI / 2
  if (axis === 'z') m.rotation.x = Math.PI / 2
  return m
}
function makeRobot(s) {
  const root = group(s),
    arms = [],
    eyes = [],
    wheels = [],
    treads = []
  box(root, dark, 0.36, 0.115, 0.33, 0, 0.128, 0, 0.026)
  box(root, ivory, 0.348, 0.25, 0.3, 0, 0.305, 0, 0.045)
  box(root, orange, 0.354, 0.049, 0.304, 0, 0.235, 0, 0.018)
  box(root, dark, 0.255, 0.11, 0.03, 0, 0.335, 0.15, 0.016)
  box(root, metal, 0.119, 0.066, 0.02, 0.044, 0.337, 0.17, 0.009)
  for (let i = 0; i < 5; i++) box(root, rubber, 0.085, 0.006, 0.008, 0.044, 0.317 + i * 0.01, 0.18)
  cyl(root, orange, 0.033, 0.018, -0.067, 0.335, 0.17, 'z')
  cyl(root, light, 0.018, 0.02, -0.067, 0.335, 0.172, 'z')
  for (const sign of [1, -1]) {
    const x = sign * 0.19
    box(root, rubber, 0.115, 0.173, 0.433, x, 0.092, 0, 0.056)
    box(root, dark, 0.12, 0.137, 0.405, x, 0.092, 0, 0.054)
    for (let i = -1; i <= 1; i++) {
      const w = group(root, sign * 0.253, 0.092, i * 0.131)
      cyl(w, rubber, 0.065, 0.018, 0, 0, 0, 'x')
      cyl(w, metal, 0.049, 0.021, 0, 0, 0, 'x')
      cyl(w, i ? dark : orange, 0.037, 0.024, 0, 0, 0, 'x')
      cyl(w, ivory, 0.016, 0.028, 0, 0, 0, 'x')
      for (let j = 0; j < 6; j++)
        cyl(w, rubber, 0.004, 0.026, 0, 0.029 * Math.sin(j * 1.047), 0.029 * Math.cos(j * 1.047), 'x')
      wheels.push(w)
    }

    const tread = []
    for (let j = 0; j < 32; j++) tread.push(box(root, dark, 0.129, 0.019, 0.023, x, 0.09, 0, 0.003))
    treads.push(tread)
    const arm = group(root, 0.218 * sign, 0.382, 0)
    cyl(arm, dark, 0.061, 0.106, 0, 0, 0, 'x')
    cyl(arm, orange, 0.047, 0.114, 0, 0, 0, 'x')
    cyl(arm, metal, 0.028, 0.121, 0, 0, 0, 'x')
    box(arm, ivory, 0.08, 0.18, 0.087, 0, -0.068, 0.068, 0.017).rotation.x = -0.73
    cyl(arm, dark, 0.043, 0.092, 0, -0.134, 0.128, 'x')
    cyl(arm, orange, 0.026, 0.098, 0, -0.134, 0.128, 'x')

    box(arm, metal, 0.054, 0.048, 0.157, 0, -0.135, 0.211, 0.009)
    const wrist = group(arm)
    const slide = box(arm, metal, 0.04, 1, 0.032, 0, -0.135, 0.284)
    box(wrist, dark, 0.163, 0.05, 0.038, 0, -0.135, 0.284, 0.012)
    box(wrist, orange, 0.101, 0.008, 0.019, 0, -0.107, 0.284)
    const jaws = [1, -1].map((k) => {
      const jaw = group(wrist, k * spread(1), -0.135, REACH)
      box(jaw, ivory, 0.018, 0.054, 0.088, k * 0.014, 0, -0.009, 0.007)
      box(jaw, rubber, 0.01, 0.048, 0.066, 0, 0, 0, 0.002)
      box(jaw, orange, 0.004, 0.023, 0.039, k * 0.023, 0, -0.009, 0.002)
      return jaw
    })
    arms.push({ arm, jaws, wrist, slide })
  }
  cyl(root, dark, 0.08, 0.11, 0, 0.455, 0)
  cyl(root, orange, 0.089, 0.026, 0, 0.478, 0)
  const head = group(root, 0, 0.586, 0)
  box(head, ivory, 0.357, 0.177, 0.207, 0, 0, 0, 0.059)
  box(head, dark, 0.329, 0.149, 0.08, 0, 0, 0.078, 0.04)
  box(head, 0x071620, 0.3, 0.127, 0.045, 0, 0, 0.104, 0.031)
  for (const sign of [-1, 1]) {
    eyes.push(box(head, light, 0.033, 0.061, 0.013, sign * 0.071, 0.007, 0.127, 0.007))
    cyl(head, dark, 0.05, 0.035, sign * 0.177, 0, -0.012, 'x')
    cyl(head, orange, 0.038, 0.04, sign * 0.179, 0, -0.012, 'x')
  }
  box(head, light, 0.032, 0.007, 0.007, 0, -0.026, 0.129)
  cyl(head, rubber, 0.047, 0.036, 0, 0.103, -0.016)
  cyl(head, orange, 0.049, 0.012, 0, 0.12, -0.016)
  cyl(head, metal, 0.042, 0.009, 0, 0.13, -0.016)
  box(head, light, 0.021, 0.009, 0.008, 0, 0.104, 0.03)
  return { root, head, arms, eyes, wheels, treads }
}

function poseRobot(bot, r) {
  bot.root.position.set(r.truth.x, r.physics.base.translation().y - 0.149, -r.truth.y)
  bot.root.rotation.y = Math.PI / 2 + r.truth.a
  bot.head.rotation.set((-r.tilt * Math.PI) / 180, (r.pan * Math.PI) / 180, 0, 'YXZ')
  bot.eyes.forEach((m) => (m.scale.y = r.time % 4.6 > 4.44 ? 0.13 : 1))
  bot.wheels.forEach((m, i) => (m.rotation.x = r.physics.roll[i < 3 ? 0 : 1]))
  bot.arms.forEach(({ arm, jaws, wrist, slide }, i) => {
    const a = r.arms[i]
    arm.rotation.x = (-a.angle * Math.PI) / 180
    wrist.position.y = -a.slide
    slide.scale.y = a.slide + 0.012
    slide.position.y = -0.135 - a.slide / 2
    jaws.forEach((j, k) => (j.position.x = (k ? -1 : 1) * spread(a.gap)))
  })
  const L = 0.28,
    R = 0.081,
    U = R * Math.PI,
    P = 2 * (L + U)
  bot.treads.forEach((side, i) =>
    side.forEach((m, j) => {
      const u = ((((j * P) / side.length - r.physics.roll[i] * 0.065) % P) + P) % P
      let a = 0,
        z,
        y
      if (u < L) {
        z = u - L / 2
        y = -R
      } else if (u < L + U) {
        a = (u - L) / R
        z = L / 2 + R * Math.sin(a)
        y = -R * Math.cos(a)
      } else if (u < 2 * L + U) {
        a = Math.PI
        z = L / 2 - (u - L - U)
        y = R
      } else {
        a = Math.PI + (u - 2 * L - U) / R
        z = -L / 2 + R * Math.sin(a)
        y = -R * Math.cos(a)
      }
      m.position.y = 0.091 + y
      m.position.z = z
      m.rotation.x = -a
    }),
  )
}
export { add, group, box, cyl, makeRobot, poseRobot }
