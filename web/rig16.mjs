// Local +Z uphill, +X left. Rotate gravity into the road frame so contact coordinates stay planar.
import R from './vendor/rapier.mjs'
import './physics.mjs'
import { mech as m } from './spec15.mjs'
import {
  G,
  rad,
  clamp,
  plan,
  balance,
  edges,
  grasp,
  electrical,
  drive,
  energy,
  surfaces,
  motor,
} from './power16.mjs'
const dt = 0.005
const idle = { current: 0, torque: 0, power: 0 }
const zero = { x: 0, y: 0, z: 0 }
function condition(p, b, hold) {
  return hold.torque > (p.design?.limit ?? m.torque) ? '肩部过载' : hold.gripN < 0 ? '夹持不足' : ''
}
function packet(t, b, hold, battery, extra = {}) {
  return {
    t,
    x: 0,
    y: 0,
    z: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    rollL: 0,
    rollR: 0,
    speed: 0,
    angle: 0,
    slide: 0,
    closed: 1,
    slip: 0,
    pitch: 0,
    bank: 0,
    front: 0,
    rear: 0,
    side: 0,
    ampL: 0,
    ampR: 0,
    torqueL: 0,
    torqueR: 0,
    phase: '就绪',
    ...battery,
    ...hold,
    cx: b.x,
    cy: b.y,
    cz: b.z,
    ...extra,
  }
}
function road(p, rows) {
  const b = balance(p),
    kg = b.mass,
    slope = rad * p.grade,
    normal = G * Math.cos(slope),
    grade = G * Math.sin(slope)
  const world = new R.World({ x: 0, y: -normal, z: -grade })
  try {
    world.timestep = dt
    world.numSolverIterations = 12
    world.integrationParameters.normalizedAllowedLinearError = 0.00008
    const ground = (z, h, l) =>
      world.createCollider(
        R.ColliderDesc.cuboid(4, h / 2, l / 2)
          .setTranslation(0, h / 2 + (z === 0 ? -h : 0), z)
          .setFriction(0),
      )
    const floors = [ground(0, 0.16, 12)]
    const ledge = p.step / 1000
    if (ledge) floors.push(ground(2.68, ledge, 4))
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(0, 0.00001, 0)
        .setCanSleep(false)
        .setCcdEnabled(true)
        .setAdditionalMassProperties(
          kg,
          { x: b.x, y: b.y, z: b.z },
          { x: kg * 0.052, y: kg * 0.041, z: kg * 0.054 },
          { x: 0, y: 0, z: 0, w: 1 },
        ),
    )
    const attach = (desc) => world.createCollider(desc.setDensity(0).setFriction(0), body)
    const belts = [1, -1].map((d) =>
      attach(
        p.design
          ? R.ColliderDesc.convexHull(p.design.hull).setTranslation((d * m.track) / 2, 0, 0)
          : R.ColliderDesc.capsule(m.trackSpan / 2, m.trackR + m.pad / 2)
              .setTranslation((d * m.track) / 2, m.trackR + m.pad / 2, 0)
              .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }),
      ),
    )
    if (p.design?.sidePlate) {
      const {
        mount: { x, y, z },
        sidePlate: { w, h, t },
      } = p.design
      for (const sign of [-1, 1]) {
        const plate=p.design.plateHull ? R.ColliderDesc.convexHull(p.design.plateHull) : R.ColliderDesc.cuboid(t/2000,h/2000,w/2000)
        attach(plate.setTranslation(sign*x,y,z))
      }
    }
    attach(R.ColliderDesc.cuboid(0.134, 0.134, 0.164).setTranslation(0, 0.175, 0))
    attach(R.ColliderDesc.cuboid(0.162, 0.122, 0.156).setTranslation(0, 0.304, 0))
    attach(R.ColliderDesc.cuboid(0.13, 0.06, 0.062).setTranslation(0, m.headY, 0))
    const power = electrical(p),
      surface = surfaces[p.ground],
      roll = [0, 0]
    const brakeAt = 1.8,
      inj = 1.35
    let blocked = 0,
      trip = '',
      message = '',
      braking = null,
      stopDist = null,
      brakeSpeed = null,
      peakSpeed = 0,
      stopped = false,
      holdTime = 0
    let previous = 0,
      smoothed = 0,
      tip = false,
      stallAt = null,
      notMoving = 0
    const touching = (col) =>
      floors.some((f) => {
        let hit = false
        world.contactPair(col, f, (man) => {
          for (let j = 0; j < man.numSolverContacts(); j++)
            if (man.solverContactDist(j) < 0.001) hit = true
        })
        return hit
      })
    const maxT = p.id === 'turn' ? 4.5 : p.id === 'brake' ? 5 : Math.max(8, 1.5 / p.speed + 2)
    for (let i = 0; i < Math.round(maxT / dt); i++) {
      const t = i * dt,
        pos = body.translation(),
        q = body.rotation(),
        vel = body.linvel()
      const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
      const sn = Math.sin(yaw),
        cs = Math.cos(yaw)
      const speed = vel.z * cs + vel.x * sn,
        strafe = vel.x * cs - vel.z * sn,
        spin = body.angvel().y
      const pitch = Math.asin(clamp(2 * (q.y * q.z - q.w * q.x), -1, 1)) / rad
      const bank = Math.asin(clamp(2 * (q.x * q.y + q.w * q.z), -1, 1)) / rad
      const brakingNow = p.id === 'brake' && t >= brakeAt
      const injected = t >= inj
      const jam = injected && p.fault === 'stall'
      if (jam && !stallAt) {
        stallAt = t
        body.setLinvel(zero, true)
        body.setAngvel(zero, true)
        body.setBodyType(R.RigidBodyType.Fixed, true)
      }
      if (brakingNow && braking === null) {
        braking = pos.z
        brakeSpeed = speed
      }
      const target = brakingNow ? 0 : p.speed
      const turn = p.turn * clamp((t - 0.55) / 0.6, 0, 1)
      const crawl = p.design?.crawl && p.id === 'step' && t>.4
      const demand = clamp((target - speed) * (crawl ? 48 : 18), -p.brake, crawl ? 2.35 : p.accel)
      const yawForce = clamp((turn - spin) * kg * 0.041 * 10, -3, 3)
      const resistance = surface.rolling * normal * kg
      const rr = Math.tanh(speed / 0.018) * resistance
      const desired = (kg * (demand + grade * cs) + rr) / 2
      const lateral = (kg * (speed * spin - grade * sn - strafe * 18)) / 2
      const friction = (surface.mu * normal * kg) / 2
      const motors = []
      let traction = 0
      for (let j = 0; j < 2; j++) {
        const sign = j ? -1 : 1
        const v = speed - (sign * spin * m.track) / 2
        const tau = (desired - (sign * yawForce) / m.track) * (p.design?.radius ?? m.driveRadius)
        const dead = p.fault === 'left' && j === 0 && injected
        const u = dead ? idle : drive(jam ? 0 : v, jam ? 100 : tau, power.voltage, p)
        motors.push(u)
        const push = u.torque / (p.design?.radius ?? m.driveRadius)
        const active = i < 2 || touching(belts[j])
        const k = active ? Math.min(1, friction / Math.max(0.0001, Math.hypot(push, lateral))) : 0
        const f = push * k - (active ? rr / 2 : 0),
          l = lateral * k
        traction += Math.abs(push) * (1 - k)
        if (!jam)
          body.applyImpulseAtPoint(
            { x: (sn * f + cs * l) * dt, y: 0, z: (cs * f - sn * l) * dt },
            {
              x: pos.x + (sign * cs * m.track) / 2,
              y: pos.y,
              z: pos.z - (sign * sn * m.track) / 2,
            },
            true,
          )
        roll[j] += jam ? 0 : (v * dt) / (p.design?.radius ?? m.driveRadius)
      }
      const battery = energy(p, power, motors, dt, 1.5)
      const accel = (speed - previous) / dt
      previous = speed
      smoothed += 0.08 * (accel - smoothed)
      const load = grasp(p, b, smoothed, 0, speed * spin)
      const margins = edges(p, b, smoothed, speed * spin, yaw)
      const lostSupport = Math.min(margins.front, margins.side, margins.rear) < 0
      if (lostSupport) tip = true
      if (Math.abs(speed) < 0.013 && target > 0 && !jam) notMoving += dt
      else notMoving = 0
      if (brakingNow && Math.abs(speed) < 0.008) holdTime += dt
      else holdTime = 0
      if (jam) blocked += dt
      const protection =
        (p.design?.motor && speed > p.speed * 1.25 + .02 ? '超速中止' : '') ||
        battery.cut ||
        (Math.max(Math.abs(bank), Math.abs(pitch)) > 32
          ? '姿态越限'
          : p.fault === 'link' && t >= inj + 0.1 - 1e-9
            ? '通信超时'
            : p.fault === 'sensor' && injected
              ? '测距失效'
              : p.fault === 'left' && injected && Math.abs(spin) > 0.32
                ? '左右失配'
                : blocked >= 0.45 + dt - 1e-8
                  ? '堵转锁止'
                  : speed < -0.045
                    ? '反向滑移'
                    : notMoving > 0.65
                      ? '通行受阻'
                      : condition(p, b, load))
      if (protection) {
        trip = protection
        message = trip
      } else if (brakingNow && holdTime >= 0.16) {
        stopDist = pos.z - braking
        stopped = true
        message = brakeSpeed > p.speed * 0.8 ? '制动完成' : '未达到制动初速'
      } else if (p.id === 'turn' && t >= 4) {
        stopped = true
        message =
          Math.abs(spin - p.turn) <= 0.15 * p.turn && Math.abs(speed - p.speed) <= 0.15 * p.speed
            ? '转弯完成'
            : '未跟上转弯指令'
      } else if (!['brake', 'turn', 'fault'].includes(p.id) && pos.z >= 1.25) {
        stopped = true
        message = '抵达终点'
      }
      peakSpeed = Math.max(peakSpeed, speed)
      const last = i === Math.round(maxT / dt) - 1
      if (last && !message) message = '未完成'
      if (i % 4 === 0 || trip || stopped || last)
        rows.push(
          packet(t, b, load, battery, {
            ...pos,
            qx: q.x,
            qy: q.y,
            qz: q.z,
            qw: q.w,
            angle: p.angle,
            speed,
            pitch,
            bank,
            spin,
            rollL: roll[0],
            rollR: roll[1],
            ...margins,
            ampL: motors[0].current,
            ampR: motors[1].current,
            torqueL: motors[0].torque,
            torqueR: motors[1].torque,
            traction,
            acceleration: smoothed,
            phase:
              message ||
              (injected && p.fault !== 'none'
                ? faultName(p)
                : brakingNow
                  ? '紧急制动'
                  : turn
                    ? '持物转弯'
                    : speed < p.speed * 0.9
                      ? '加速 / 爬升'
                      : '行驶中'),
          }),
        )
      if (trip || stopped) break
      world.step()
    }
    return {
      message,
      trip,
      stopDist,
      brakeSpeed,
      tip,
      peakSpeed,
      pass: stopped && !message.startsWith('未') && !tip,
    }
  } finally {
    world.free()
  }
}
function faultName(p) {
  return { left: '左侧失驱', stall: '模拟卡死', link: '通信中断' }[p.fault] || '故障注入'
}
function gripTest(p, rows) {
  const cup = p.object === 'cup'
  const height = cup ? 0.116 : 0.048
  const stroke = 0.247 - Math.max(0.029, height / 2)
  const T = Math.max(p.design?.assist ? 1.5*stroke/(p.design.wristSpeed??.02094) : .6, Math.sqrt((6 * stroke) / p.accel)),
    e = electrical(p)
  let slip = 0,
    fall = 0,
    trip = '',
    maxSlip = 0
  const end = 2.2 + T * 2
  for (let i = 0; i <= Math.ceil(end / 0.01); i++) {
    const t = i * 0.01,
      down = t >= 1.55 + T,
      start = down ? 1.55 + T : 0.65
    const u = clamp((t - start) / T, 0, 1),
      s = u * u * (3 - 2 * u)
    const slide = stroke * (down ? s : 1 - s)
    const ay = u > 0 && u < 1 ? ((down ? -1 : 1) * stroke * (6 - 12 * u)) / (T * T) : 0
    const hold = t >= 0.65 && t < 1.55 + 2 * T
    const b = balance(p, 0, slide, hold)
    const load = grasp(p, b, 0, ay)
    const closed = clamp(Math.min(t / 0.55, (end - t) / 0.55), 0, 1)
    if (hold) {
      if (load.torque > (p.design?.limit ?? m.torque)) trip = '肩部过载'
      if (p.grams) {
        fall = Math.max(0, fall - (0.01 * load.gripN) / (p.grams / 1000))
        slip = Math.min(slip + fall * 0.01, stroke - slide)
        maxSlip = Math.max(maxSlip, slip)
      }
      if (slip >= 0.012) trip = '夹持滑移'
    }
    const battery = energy(p, e, [idle, idle], 0.01, 2 + load.torque ** 2 * 3 + Math.abs(ay) * 0.5)
    trip = trip || battery.cut
    rows.push(
      packet(t, b, load, battery, {
        slide,
        closed,
        slip,
        ...edges(p, b),
        objectY: height / 2 + Math.max(0, stroke - slide - slip),
        phase:
          trip || (t < 0.65 ? '夹紧' : !hold ? '松开' : u === 1 ? '保持' : down ? '下放' : '提升'),
      }),
    )
    if (trip) break
  }
  return { message: trip || '取放完成', trip, maxSlip, pass: !trip }
}
function endurance(p, rows) {
  const b = balance(p),
    e = electrical(p),
    n = G * Math.cos(p.grade * rad)
  const rolling = surfaces[p.ground].rolling
  const load = grasp(p, b),
    margins = edges(p, b, 0)
  const required = (b.mass * (G * Math.sin(p.grade * rad) + rolling * n) * (p.design?.radius ?? m.driveRadius)) / 2
  let trip = '',
    distance = 0,
    running = 0
  for (let i = 0; i < Math.round(60 * p.minutes); i++) {
    const on = i % 60 < Math.round(0.6 * p.duty)
    const u = on ? drive(p.speed, required, e.voltage, p) : idle
    const battery = energy(p, e, [u, u], 1, 1.5)
    const feasible =
      Math.abs(u.torque - required) < 1e-6 &&
      Math.abs(required) <= (b.mass * n * surfaces[p.ground].mu * (p.design?.radius ?? m.driveRadius)) / 2
    trip = battery.cut || condition(p, b, load) || (on && !feasible ? '持续驱动力不足' : '')
    if (on && feasible) {
      distance += p.speed
      running++
    }
    rows.push(
      packet(i + 1, b, load, battery, {
        ...margins,
        angle: p.angle,
        distance,
        speed: on && feasible ? p.speed : 0,
        rollL: distance / (p.design?.radius ?? m.driveRadius),
        rollR: distance / (p.design?.radius ?? m.driveRadius),
        ampL: u.current,
        ampR: u.current,
        torqueL: u.torque,
        torqueR: u.torque,
        phase: trip || (on ? '负载运行' : '间歇停机'),
      }),
    )
    if (trip) break
  }
  return { message: trip || '运行完成', trip, distance, running, pass: !trip }
}
export function trial(id, overrides = {}, design = null) {
  const p = plan(id, design ? { arm: design.arm, d20: !!design.assist, ...overrides } : overrides),
    rows = []
  if (design) p.design = design
  const result =
    id === 'grip'
      ? gripTest(p, rows)
      : id === 'cycle' || p.fault === 'hot'
        ? endurance(p, rows)
        : road(p, rows)
  const peak = (key) => rows.reduce((a, r) => Math.max(a, r[key]), -Infinity)
  const minGap = rows.reduce((a, r) => Math.min(a, r.front, r.rear, r.side), Infinity)
  const last = rows.at(-1)
  if (minGap <= 0) {
    result.tip = true
    result.pass = false
  }
  if (
    !rows.every((r) => Object.values(r).every((v) => typeof v !== 'number' || Number.isFinite(v)))
  )
    throw Error('仿真数值异常')
  return {
    p,
    rows,
    ...result,
    minGap,
    maxTemp: peak('temp'),
    maxCurrent: Math.max(peak('ampL'), peak('ampR')),
    maxTorque: peak('torque'),
    seconds: last.t,
    used:
      (m.wh * (p.fault === 'low' ? Math.min(19, p.soc) : p.soc)) / 100 - (last.soc * m.wh) / 100,
  }
}
