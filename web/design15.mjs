import { mech as m, armPoint, spread, parts, dryMass, armTorque } from './spec15.mjs'
// Static screening, not a component rating. Positive grade loads the rear edge.
export function assess({ arms, payload = 0, side = 0, grade = 0, accel = 0.4, watts = 30 }) {
  const kg = payload / 1000
  const mass = dryMass + kg
  const sum = (i) => parts.reduce((q, p) => q + p[1] * p[2] * p[i], 0)
  let sy = sum(3),
    sz = sum(4)
  for (const { angle, slide } of arms) {
    const p = armPoint(angle, slide * 0.38, m.armLever, m.shoulder - 0.274)
    sy += m.armMass * (p.y - 0.274)
    sz += m.armMass * (p.z - m.armLever)
  }
  const { angle, slide } = arms[side],
    grip = armPoint(angle, slide)
  const x = ((side ? -1 : 1) * kg * m.side) / mass,
    y = (sy + kg * grip.y) / mass,
    z = (sz + kg * grip.z) / mass
  const slope = (grade * Math.PI) / 180,
    normal = 9.81 * Math.cos(slope)
  const shift = (y * (9.81 * Math.sin(slope) + accel)) / normal
  const longitudinal = m.trackSpan / 2 - Math.abs(z - shift),
    lateral = m.track / 2 - Math.abs(x)
  const drive = (mass * (accel + 9.81 * Math.sin(slope) + 0.045 * normal) * m.driveRadius) / 2 / 0.8
  const torque = armTorque(angle, kg),
    peak = Math.max(...Array.from({ length: 66 }, (_, i) => armTorque(i, kg)))
  const runtime = ((m.wh * 0.8) / watts) * 60
  return {
    mass,
    x,
    y,
    z,
    shift,
    longitudinal,
    lateral,
    drive,
    torque,
    peak,
    runtime,
    grip,
    opening: 2 * (spread(arms[side].gap) - m.finger),
    belt: 2 * m.trackSpan + 2 * Math.PI * m.trackR,
    traction: (accel + 9.81 * Math.sin(slope) + 0.045 * normal) / normal,
    warnings: [
      ...(peak > m.torque ? ['肩部力矩超出仿真阈值'] : []),
      ...(Math.min(longitudinal, lateral) <= 0 ? ['重心投影越界'] : []),
    ],
  }
}
// Conservative horizontal rectangles for a level, forward-facing delivery posture.
// Minimum separating-axis gap is a lower bound on distance, in metres.
export function auditPose(r, actor) {
  const p = r.truth,
    c = Math.cos(p.a),
    s = Math.sin(p.a)
  let gap = Infinity
  function check(side, forward, width, length) {
    const x = p.x + forward * c - side * s,
      y = p.y + forward * s + side * c
    const hw = width / 2,
      hl = length / 2,
      dx = hl * Math.abs(c) + hw * Math.abs(s),
      dy = hl * Math.abs(s) + hw * Math.abs(c)
    gap = Math.min(gap, x - dx, y - dy, 8 - x - dx, 5.4 - y - dy)
    for (const b of r.base) {
      const u = x - b.x - b.w / 2,
        v = y - b.y - b.h / 2
      gap = Math.min(
        gap,
        Math.max(
          Math.abs(u) - dx - b.w / 2,
          Math.abs(v) - dy - b.h / 2,
          Math.abs(u * c + v * s) - hl - (Math.abs(c) * b.w + Math.abs(s) * b.h) / 2,
          Math.abs(v * c - u * s) - hw - (Math.abs(s) * b.w + Math.abs(c) * b.h) / 2,
        ),
      )
    }
    if (actor) {
      const u = actor.x - x,
        v = actor.y - y
      gap = Math.min(
        gap,
        Math.hypot(
          Math.max(0, Math.abs(u * c + v * s) - hl),
          Math.max(0, Math.abs(v * c - u * s) - hw),
        ) - 0.21,
      )
    }
  }
  if (r.chassis) check(0, 0, 2 * r.chassis.halfWidth, 2 * r.chassis.halfLength)
  else check(0, 0, 0.484, 0.444)
  for (const [i, a] of r.arms.entries()) {
    const dir = i ? -1 : 1
    check(dir * m.side, 0.1, 0.126, 0.31)
    if(['D20','D21','D22','D23'].includes(r.chassis?.id)){
      check(dir*m.side,.265,.04,.012)
      check(dir*m.side,.282,.188,.032)
    }else check(dir * m.side, m.rail, 0.164, 0.041)
    check(dir * m.side, m.reach - 0.009, 2 * (spread(a.gap) + 0.025), 0.088)
    if (r.jobs?.arm === i && r.jobs.target?.held) check(dir * m.side, m.reach, 0.11, 0.11)
  }
  return gap
}
