// SI units except explicit UI fields. Hypothetical equivalent output shaft motor, not component data.
import { mech as m, parts, armPoint, dryMass } from './spec15.mjs'
export const G = 9.81,
  rad = Math.PI / 180,
  clamp = (v, l, h) => Math.min(h, Math.max(l, v))
export const motor = Object.freeze({
  K: 1.4,
  R: 1.6,
  eta: 0.8,
  maxI: 3.5,
  I0: 0.18,
  ambient: 25,
  thermalR: 10,
  thermalC: 85,
  cut: 75,
  wireR: 0.085,
  baseW: 9,
  reserve: 0.2,
})
export const surfaces = {
  hard: { name: '硬地', rolling: 0.045, mu: 0.67 },
  rug: { name: '地毯', rolling: 0.14, mu: 0.56 },
  wet: { name: '低附着', rolling: 0.035, mu: 0.18 },
}
const configs = {
  slope: ['坡道通行', { grade: 10 }],
  carpet: ['地毯通行', { ground: 'rug' }],
  step: ['垂直门槛', { step: 12 }],
  brake: ['紧急制动', { speed: 0.4, grade: -8, brake: 3.8 }],
  turn: ['持物转弯', { speed: 0.32, turn: 1.15, angle: 40 }],
  grip: ['夹持与提升', {}],
  cycle: ['连续运行', { grade: 5, minutes: 240 }],
  fault: ['故障注入', { fault: 'stall' }],
}
export const cases = Object.fromEntries(Object.entries(configs).map(([k, [label]]) => [k, label]))
export const faults = {
  stall: '双侧堵转',
  left: '左侧失驱',
  link: '通信中断',
  sensor: '测距失效',
  hot: '散热衰减',
  low: '剩余电量不足',
}
export const defaults = {
  speed: 0.28,
  grade: 0,
  ground: 'hard',
  step: 0,
  angle: 0,
  turn: 0,
  brake: 2.7,
  grams: 90,
  arm: 180,
  side: 0,
  force: 3,
  friction: 0.45,
  object: 'box',
  accel: 1.2,
  minutes: 120,
  duty: 75,
  base: 9,
  fault: 'none',
  soc: 100,
  current: 3.5,
}
export function plan(id, changes = {}) {
  if (!Object.hasOwn(configs, id)) throw Error('未知试验')
  const hot = changes.fault === 'hot' ? { grade: 20, duty: 100 } : {}
  const p = { ...defaults, ...configs[id][1], ...hot, ...changes, id }
  for (const [k, v] of Object.entries(defaults))
    if (typeof v === 'number' && !Number.isFinite(p[k])) throw Error('参数无效 ' + k)
  if (
    !Object.hasOwn(surfaces, p.ground) ||
    !['box', 'cup'].includes(p.object) ||
    ![0, 1].includes(p.side) ||
    !(p.fault === 'none' || Object.hasOwn(faults, p.fault))
  )
    throw Error('参数无效')
  for (const [k, l, h] of [
    ['speed', 0.05, 0.5],
    ['grade', -30, 30],
    ['step', 0, 65],
    ['angle', 0, m.lift],
    ['turn', 0, 3],
    ['brake', 0.5, 8],
    ['grams', 0, 800],
    ['arm', 100, changes.d20 ? 1200 : 800],
    ['force', 0.1, 15],
    ['friction', 0.05, 1.5],
    ['accel', 0.1, 4],
    ['minutes', 1, 360],
    ['duty', 0, 100],
    ['base', 5, 50],
    ['soc', 0, 100],
    ['current', 0.5, 6],
  ])
    if (p[k] < l || p[k] > h) throw Error('超出试验范围 ' + k)
  return p
}
const fixed = (k) => parts.reduce((s, b) => s + b[1] * b[2] * b[k], 0)
const sy = fixed(3) - 2 * m.armMass * 0.274,
  sz = fixed(4) - 2 * m.armMass * m.armLever
export function balance(p, angle = p.angle, stroke = 0, held = true) {
  const a = p.arm / 1000,
    load = held ? p.grams / 1000 : 0
  const d = p.design,
    lever = d?.lever ?? m.armLever,
    armY = d?.armY ?? 0.274
  const mass = d ? d.fixed + 2 * a + load : dryMass + 2 * (a - m.armMass) + load
  const limb = armPoint(angle, stroke * (d?.slideFraction ?? 0.38), lever, m.shoulder - armY)
  const grip = armPoint(angle, stroke)
  const x = ((p.side ? -1 : 1) * m.side * load) / mass
  const y = ((d?.sy ?? sy) + a * (limb.y + armY) + load * grip.y) / mass
  const z = ((d?.sz ?? sz) + a * (limb.z + lever) + load * grip.z) / mass
  return { x, y, z, mass, grip, limb }
}
export function edges(p, b, acceleration = 0, lateral = 0, yaw = 0) {
  const g = p.grade * rad,
    normal = G * Math.cos(g)
  const forward = b.z - (b.y * (G * Math.sin(g) * Math.cos(yaw) + acceleration)) / normal
  const left = b.x - (b.y * (-G * Math.sin(g) * Math.sin(yaw) + lateral)) / normal
  return {
    front: 1000 * ((p.design?.front ?? m.trackSpan / 2) - forward),
    rear: 1000 * ((p.design?.rear ?? m.trackSpan / 2) + forward),
    side: 1000 * (m.track / 2 - Math.abs(left)),
  }
}
export function grasp(p, b, az = 0, ay = 0, ax = 0) {
  const angle = p.grade * rad,
    acc = G * Math.cos(angle) + ay,
    along = G * Math.sin(angle) + az
  const kg = p.grams / 1000,
    a = p.arm / 1000
  // Wrist jaws oppose across X. Tangential load is the YZ resultant.
  const need = kg * Math.hypot(acc, along)
  const capacity = 2 * p.friction * p.force
  const torque = Math.abs(
    kg * (acc * b.grip.z + along * (m.shoulder - b.grip.y)) +
      a * (acc * b.limb.z + along * (m.shoulder - b.limb.y)),
  )
  return {
    joint: torque,
    torque: p.design ? Math.abs(torque - (p.design.assist?.(p.angle) ?? 0)) / (p.design.ratio * p.design.eta) : torque,
    gripN: Math.min(capacity - need, 2 * p.force - Math.abs(ax) * kg),
    need,
    capacity,
  }
}
export function electrical(p) {
  const c = motor
  const remaining = p.fault === 'low' ? Math.min(p.soc, 19) : p.soc
  return {
    wh: (remaining * m.wh) / 100,
    temp: [c.ambient, c.ambient],
    voltage: 10.5 + (2.1 * remaining) / 100,
  }
}
export function drive(v, demand, supply, p) {
  const c = p.design?.motor ?? motor,
    w = v / (p.design?.radius ?? m.driveRadius)
  const resistance = c.R
  // Current and torque limited by terminal voltage and opposing back EMF.
  const oppose = demand * v < 0
  const maxI = Math.max(
    0,
    Math.min(p.current, c.maxI, (supply + (oppose ? 1 : -1) * Math.abs(w) * c.K) / resistance),
  )
  const current = Math.min(Math.min(Math.abs(demand), p.design?.limit ?? Infinity) / (c.eta * c.K) + c.I0, maxI)
  const torque = Math.sign(demand) * Math.max(0, current - c.I0) * c.eta * c.K
  const power =
    Math.max(0, w * torque) / c.eta +
    current ** 2 * resistance +
    Math.abs(w) * c.K * Math.min(c.I0, current)
  return { torque, current, power }
}
export function energy(p, e, motors, dt, extra = 0) {
  const c = motor
  const power = p.base + extra + motors.reduce((s, q) => s + q.power, 0)
  const voc = 10.5 + (2.1 * e.wh) / m.wh
  const discriminant = voc * voc - 4 * c.wireR * power
  e.voltage = (voc + Math.sqrt(Math.max(0, discriminant))) / 2
  const amps = power / e.voltage
  e.wh = Math.max(0, e.wh - (voc * amps * dt) / 3600)
  for (const [i, u] of motors.entries()) {
    const resistance = c.thermalR * (p.fault === 'hot' ? 5 : 1)
    const steady = c.ambient + resistance * (p.design?.motor?.R ?? c.R) * u.current ** 2
    e.temp[i] = steady + (e.temp[i] - steady) * Math.exp(-dt / (resistance * c.thermalC))
  }
  const temp = Math.max(...e.temp),
    soc = (e.wh / m.wh) * 100
  const cut =
    discriminant < 0 || e.voltage < 9.6
      ? '欠压'
      : soc <= c.reserve * 100
        ? '低电量'
        : temp >= c.cut
          ? '过热'
          : ''
  return { power, amps, soc, temp, voltage: e.voltage, cut }
}
