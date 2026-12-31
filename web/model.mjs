import * as T from './vendor/three.module.min.js'
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js'
import { mech as M, spread } from './spec15.mjs'
import { plates } from './plates15.mjs'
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
  const obj = mesh(
    p,
    [w, h, d, b].join(),
    () => (b ? new RoundedBoxGeometry(w, h, d, 2, b) : new T.BoxGeometry(w, h, d)),
    c,
    x,
    y,
    z,
  )
  obj.geometry.userData.stock = [w, h, d, b]
  return obj
}
function cyl(p, c, r, h, x, y, z, axis = 'y') {
  const m = mesh(p, 'c' + r + ',' + h, () => new T.CylinderGeometry(r, r, h, 32), c, x, y, z)
  if (axis === 'x') m.rotation.z = Math.PI / 2
  if (axis === 'z') m.rotation.x = Math.PI / 2
  return m
}
function plate(parent, id, color, x, y, z, vertical = false, list = plates) {
  const part = list[id],
    w = part.w / 2000,
    h = part.h / 2000
  const obj = mesh(
    parent,
    'plate' + JSON.stringify(part),
    () => {
      const shape = new T.Shape()
      shape.moveTo(-w, -h)
      shape.lineTo(w, -h)
      shape.lineTo(w, h)
      shape.lineTo(-w, h)
      shape.closePath()
      for (const [a, b, d, s = 0] of part.holes) {
        const hole = new T.Path(),
          r = d / 2000
        if (!s) hole.absarc(a / 1000, b / 1000, r, 0, 2 * Math.PI, false)
        else {
          hole.absarc((a + s / 2) / 1000, b / 1000, r, -Math.PI / 2, Math.PI / 2, false)
          hole.absarc((a - s / 2) / 1000, b / 1000, r, Math.PI / 2, (3 * Math.PI) / 2, false)
          hole.closePath()
        }
        shape.holes.push(hole)
      }
      return new T.ExtrudeGeometry(shape, {
        depth: part.t / 1000,
        bevelEnabled: false,
        curveSegments: 10,
      }).translate(0, 0, -part.t / 2000)
    },
    color,
    x,
    y,
    z,
  )
  if (vertical) obj.rotation.y = -Math.PI / 2
  else obj.rotation.x = Math.PI / 2
  obj.name = part.id
}
function makeRobot(s, revision = null) {
  const relief = revision?.relieved
  const rev = !!revision,
    driveZ = rev ? -0.165 : -0.14
  const panel = (...args) => plate(...args, revision?.plates)

  const root = group(s),
    arms = [],
    eyes = [],
    wheels = [],
    treads = [],
    modules = []
  root.name = rev ? 'XL650_B' : 'XIAOLI_650'
  function unit(name, key, dx, dy, dz) {
    const g = group(root)
    g.name = name
    modules.push({ g, key, offset: new T.Vector3(dx, dy, dz) })
    return g
  }
  const frame = unit('主框架', 'frame', 0, 0, 0),
    power = unit('动力电池', 'power', 0, 0, 0.35),
    controls = unit('控制与配电', 'controls', 0, 0.115, -0.18),
    skin = unit('可拆外壳', 'skin', 0, 0.19, -0.44)
  panel(frame, 0, metal, 0, 0.171, 0, false)
  panel(frame, 1, dark, 0, 0.043, 0, false)
  panel(frame, 3, metal, 0, 0.411, 0, false)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      box(frame, metal, 0.02, 0.124, 0.02, i * 0.125, 0.107, j * 0.109, 0)
      box(frame, dark, 0.02, 0.236, 0.02, i * 0.144, 0.291, j * 0.135, 0)
      cyl(frame, metal, 0.005, 0.004, i * 0.144, 0.411, j * 0.135)
    }
    if (relief) {
      for (const [z, d, y, h] of [
        [-0.115, 0.06, 0.4, 0.018],
        [-0.06, 0.05, 0.4055, 0.007],
        [0.055, 0.18, 0.4, 0.018],
      ])
        box(frame, metal, 0.018, h, d, i * 0.143, y, z, 0)
    } else box(frame, metal, 0.02, 0.018, 0.29, i * 0.144, 0.4, 0, 0)
    box(frame, metal, 0.021, 0.052, rev ? 0.078 : 0.1, i * (relief ? 0.141 : 0.143), 0.37, 0, 0)
    box(frame, dark, 0.012, 0.126, 0.312, i * (relief ? 0.129 : 0.128), 0.107, 0.002, 0)
    for (const j of [-1, 1])
      box(frame, orange, 0.018, 0.014, 0.03, i * (relief ? 0.125 : 0.13), 0.115, j * 0.087, 0)
    cyl(frame, metal, 0.019, 0.095, i * 0.061, 0.08, driveZ, 'x')
    cyl(frame, dark, 0.021, 0.024, i * 0.113, 0.08, driveZ, 'x')
    cyl(
      frame,
      orange,
      rev ? 0.005 : 0.004,
      rev ? 0.1 : 0.049,
      i * (rev ? 0.175 : 0.147),
      0.08,
      driveZ,
      'x',
    )
  }
  const pack = rev ? group(power, 0, -0.025, -0.037) : power
  box(pack, 0x214958, 0.22, 0.076, 0.158, 0, 0.115, 0.018, 0.01)
  for (const side of [-1, 1])
    box(pack, rubber, 0.021, 0.08, 0.162, 0.076 * side, 0.115, 0.018, 0.003)
  box(pack, orange, 0.11, 0.022, 0.005, 0, 0.115, 0.099)
  box(pack, metal, 0.215, 0.004, 0.196, 0, 0.074, 0.012, 0)
  for (const i of [-1, 1])
    box(power, metal, 0.016, rev ? 0.0025 : 0.028, 0.162, 0.094 * i, rev ? 0.04575 : 0.059, 0, 0)
  // Isolated controller, driver and DC converter envelopes on a raised tray.
  const board = rev ? group(controls, 0, -0.028, 0) : controls
  if (rev) panel(board, 4, metal, 0, 0.217, -0.01, false)
  else box(controls, metal, 0.25, 0.004, 0.212, 0, 0.217, -0.01, 0)
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      cyl(controls, dark, 0.005, rev ? 0.014 : 0.042, 0.084 * i, rev ? 0.18 : 0.195, 0.06 * j)
  for (const [i, x, z, w, d] of [
    [0, -0.078, 0.008, 0.053, 0.092],
    [1, 0.041, -0.031, 0.104, 0.088],
    [2, 0.035, 0.056, 0.094, 0.046],
  ]) {
    box(board, i === 1 ? 0x126053 : 0x186585, w, 0.005, d, x, 0.224, z, 0)
    box(board, i ? dark : metal, w * 0.56, 0.014, d * 0.53, x, 0.234, z, 0.001)
    for (const side of [-1, 1])
      box(
        board,
        i ? orange : rubber,
        0.009,
        0.013,
        d * 0.76,
        x + side * (w / 2 - 0.007),
        0.232,
        z,
        0,
      )
    if (i)
      for (let k = -2; k <= 2; k++)
        box(board, metal, 0.004, 0.012, d * 0.52, x + k * 0.011, 0.246, z, 0)
  }
  // Split service covers, speaker grille, status lamp and rear harness access.
  for (const sign of [1, -1]) {
    box(skin, ivory, 0.008, rev ? 0.162 : 0.222, 0.284, 0.159 * sign, rev ? 0.267 : 0.297, 0, 0.003)
    box(skin, ivory, 0.32, 0.224, 0.016, 0, 0.299, (relief ? 0.154 : 0.151) * sign, 0.007)
    box(skin, orange, 0.327, 0.032, 0.019, 0, 0.213, (relief ? 0.156 : 0.154) * sign, 0.008)
    box(skin, orange, 0.01, 0.032, 0.3, 0.159 * sign, 0.213, 0, 0.004)
    for (const xx of [-0.134, 0.134])
      for (const yy of [0.253, 0.383]) cyl(skin, dark, 0.006, 0.005, xx, yy, sign * 0.16, 'z')
  }
  box(skin, ivory, 0.328, 0.016, 0.318, 0, 0.421, 0, 0.008)
  box(skin, dark, 0.225, 0.102, 0.023, 0, 0.321, 0.164, 0.011)
  box(skin, metal, 0.103, 0.064, 0.012, 0.042, 0.321, 0.179, 0.006)
  for (let i = -2; i <= 2; i++)
    box(skin, rubber, 0.08, 0.006, 0.005, 0.042, 0.321 + i * 0.01, 0.185, 0.002)
  cyl(skin, orange, 0.032, 0.014, -0.065, 0.321, 0.18, 'z')
  cyl(skin, light, 0.017, 0.017, -0.065, 0.321, 0.181, 'z')
  box(skin, dark, 0.202, 0.128, 0.008, 0, 0.316, -0.162)
  for (let i = -2; i <= 2; i++)
    box(skin, metal, 0.149, 0.007, 0.01, 0, 0.315 + i * 0.017, -0.164, 0.002)
  for (const sign of [1, -1]) {
    const x = (sign * M.track) / 2,
      side = sign > 0 ? 'L' : 'R'
    const truck = unit(side + '_履带', 'track', sign * 0.235, -0.053, 0)
    if (rev)
      panel(truck, 2, dark, sign * revision.mount.x, revision.mount.y, revision.mount.z, true)
    else plate(truck, 2, dark, sign * 0.147, 0.08, 0, true)
    // Roller faces sit inside the belt. Idler + tension screw at the nose.
    for (const [z, y, r] of rev
      ? revision.rims
      : [
          [-0.14, 0.08, M.driveRadius],
          [0.14, 0.08, M.driveRadius],
          [-0.045, 0.045, 0.035],
          [0.045, 0.045, 0.035],
          [0, 0.124, 0.026],
        ]) {
      const w = group(truck, x, y, z)
      cyl(w, rubber, r, 0.079, 0, 0, 0, 'x')
      cyl(w, metal, r * 0.83, 0.082, 0, 0, 0, 'x')
      cyl(w, dark, r * 0.74, 0.084, 0, 0, 0, 'x')
      cyl(w, z < 0 ? orange : ivory, r * 0.42, 0.087, 0, 0, 0, 'x')
      cyl(w, metal, r * 0.19, 0.092, 0, 0, 0, 'x')
      for (let j = 0; j < 5; j++)
        cyl(
          w,
          rubber,
          0.003,
          0.086,
          0,
          r * 0.59 * Math.sin(j * 1.257),
          r * 0.59 * Math.cos(j * 1.257),
          'x',
        )
      wheels.push({ w, side: sign > 0 ? 0 : 1, r })
    }
    if (rev) revision.truckParts(truck, sign)
    else {
      box(truck, metal, 0.008, 0.013, 0.058, 0.151 * sign, 0.106, 0.141, 0)
      cyl(truck, orange, 0.007, 0.016, 0.151 * sign, 0.106, 0.175, 'z')
    }
    const tread = []
    const pitch = rev ? revision.belt.length / 56000 : (M.trackSpan + Math.PI * M.trackR) / 24
    for (let j = 0; j < (rev ? 56 : 48); j++) {
      const shoe = group(truck, x, 0.08, 0)
      box(shoe, rubber, M.treadWidth, M.pad, pitch * 0.95, 0, 0, 0, 0)
      box(shoe, dark, M.treadWidth + (relief ? 0 : 0.002), 0.005, pitch * 0.46, 0, -0.002, 0, 0)
      tread.push(shoe)
    }
    treads.push(tread)
    const mount = unit(side + '_机械臂', 'arm', sign * 0.32, 0.125, 0.068)
    const arm = group(mount, M.side * sign, M.shoulder, 0)
    if (rev)
      revision.shoulder(
        arm,
        unit(side + '_减速座', 'gear', sign * 0.165, 0.055, -0.15),
        sign,
        panel,
      )
    else {
      cyl(arm, dark, 0.055, 0.107, 0, 0, 0, 'x')
      cyl(arm, orange, 0.041, 0.112, 0, 0, 0, 'x')
      cyl(arm, metal, 0.025, 0.118, 0, 0, 0, 'x')
      cyl(arm, dark, 0.011, 0.124, 0, 0, 0, 'x')
      box(arm, ivory, 0.074, 0.182, 0.076, 0, -0.068, 0.064, 0.014).rotation.x = -0.76
      cyl(arm, dark, 0.042, 0.083, 0, -M.drop, 0.128, 'x')
      cyl(arm, orange, 0.025, 0.091, 0, -M.drop, 0.128, 'x')
      box(arm, metal, 0.055, 0.041, 0.163, 0, -M.drop, 0.208, 0.007)
    }
    const wrist = group(arm)
    const slides = [0, 1, 2].map((j) =>
      box(
        arm,
        j === 1 ? metal : dark,
        0.045 - 0.008 * j,
        1,
        0.031 - 0.006 * j,
        0,
        0,
        M.rail,
        0.002,
      ),
    )
    box(wrist, dark, 0.163, 0.048, 0.038, 0, -M.drop, M.rail, 0.01)
    box(wrist, orange, 0.101, 0.008, 0.019, 0, -M.drop + 0.026, M.rail)
    const jaws = [1, -1].map((k) => {
      const jaw = group(wrist, k * spread(1), -M.drop, M.reach)
      box(jaw, ivory, 0.018, 0.054, 0.088, k * 0.014, 0, -0.009, 0.006)
      box(jaw, rubber, M.finger * 2, M.fingerHalfHeight * 2, M.fingerHalfLength * 2, 0, 0, 0, 0.002)
      box(jaw, orange, 0.004, 0.023, 0.039, k * 0.023, 0, -0.009, 0.002)
      return jaw
    })
    arms.push({ arm, jaws, wrist, slides })
  }
  const mast = unit('云台与相机', 'head', 0, 0.343, 0)
  cyl(mast, dark, 0.072, 0.018, 0, 0.438, 0)
  cyl(mast, orange, 0.074, 0.007, 0, 0.444, 0)
  const yaw = group(mast)
  box(yaw, dark, 0.288, 0.01, 0.06, 0, 0.452, 0)
  for (const sign of [-1, 1]) {
    box(yaw, dark, 0.012, 0.088, 0.052, sign * 0.138, 0.494, 0)
    cyl(yaw, metal, 0.031, 0.03, sign * 0.136, M.headY, 0, 'x')
    cyl(yaw, orange, 0.022, 0.035, sign * 0.136, M.headY, 0, 'x')
  }
  const head = group(yaw, 0, M.headY, 0)
  box(head, ivory, 0.249, 0.116, 0.112, 0, 0, 0, 0.032)
  box(head, dark, 0.233, 0.1, 0.043, 0, 0, 0.038, 0.019)
  box(head, 0x071620, 0.212, 0.087, 0.014, 0, 0, 0.057, 0.006)
  for (const sign of [-1, 1])
    eyes.push(box(head, light, 0.024, 0.043, 0.007, sign * 0.051, 0.004, 0.065, 0.003))
  box(head, light, 0.026, 0.005, 0.006, 0, -0.025, 0.065, 0.002)
  cyl(head, metal, 0.011, 0.006, 0, 0, 0.066, 'z')
  cyl(head, 0x224558, 0.007, 0.006, 0, 0, M.lens - 0.003, 'z')
  const tower = unit('水平雷达', 'laser', 0, 0.486, 0)
  box(tower, dark, 0.044, 0.19, 0.015, 0, 0.524, -0.177, 0.005)
  box(tower, dark, 0.044, 0.012, 0.068, 0, 0.435, -0.152, 0.003)
  box(tower, metal, 0.046, 0.008, 0.224, 0, 0.618, -0.072, 0.003)
  cyl(tower, rubber, 0.043, M.laserH, 0, M.laserY, 0)
  cyl(tower, orange, 0.045, 0.006, 0, M.laserY + 0.008, 0)
  cyl(tower, metal, 0.034, 0.004, 0, M.height - 0.002, 0)
  box(tower, light, 0.018, 0.005, 0.004, 0, M.laserY - 0.004, 0.042, 0.001)
  return { root, head, yaw, arms, eyes, wheels, treads, modules, revision }
}

function poseRobot(bot, r) {
  bot.root.position.set(r.truth.x, r.physics.base.translation().y - M.hullY, -r.truth.y)
  bot.root.rotation.y = Math.PI / 2 + r.truth.a
  bot.yaw.rotation.y = (r.pan * Math.PI) / 180
  bot.head.rotation.x = (-r.tilt * Math.PI) / 180
  bot.eyes.forEach((m) => (m.scale.y = r.time % 4.6 > 4.44 ? 0.13 : 1))
  bot.wheels.forEach(
    ({ w, side, r: radius }) => (w.rotation.x = (r.physics.roll[side] * M.driveRadius) / radius),
  )
  bot.arms.forEach(({ arm, jaws, wrist, slides }, i) => {
    const a = r.arms[i]
    arm.rotation.x = (-a.angle * Math.PI) / 180
    wrist.position.y = -a.slide
    slides.forEach((m, j) => {
      m.scale.y = 0.087
      m.position.y = -M.drop + 0.0435 - (a.slide * (j + 1)) / 3
    })
    jaws.forEach((j, k) => (j.position.x = (k ? -1 : 1) * spread(a.gap)))
  })
  const L = M.trackSpan,
    R = M.trackR,
    U = R * Math.PI,
    P = 2 * (L + U)
  bot.treads.forEach((side, i) =>
    side.forEach((m, j) => {
      if (bot.revision) {
        const path = bot.revision.belt
        const [z, y, a, len] = path.shoe(
          (j * path.length) / side.length - r.physics.roll[i] * M.driveRadius * 1000,
        )
        m.scale.z = (len * 56) / path.length
        m.position.y = y / 1000
        m.position.z = z / 1000
        m.rotation.x = -a
        return
      }
      const u = ((((j * P) / side.length - r.physics.roll[i] * M.driveRadius) % P) + P) % P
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
      m.position.y = R + M.pad / 2 + y
      m.position.z = z
      m.rotation.x = -a
    }),
  )
}
export { add, group, box, cyl, makeRobot, poseRobot }
