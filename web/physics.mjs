import { mech as M, dryMass, rest, armPoint, spread } from './spec15.mjs'
// Metres, kilograms, seconds. Map (x,y) -> world (x, height, -y).
import R from './vendor/rapier.mjs'
import { W, H, TRACK, clamp, dist } from './sim.mjs'
await R.init()
export const rapierVersion = R.version()
const zero = { x: 0, y: 0, z: 0 }
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
const dt = 0.005
export const SIDE = M.side,
  REACH = M.reach,
  REST = rest,
  HALF = 0.034,
  BENCH = REST - HALF
export { spread }
export function gripper(p, i, angle, cross = 0, slide = 0) {
  const a = (angle * Math.PI) / 180,
    b = p.a + Math.PI / 2
  const { z: along, y } = armPoint(angle, slide),
    side = (i ? -SIDE : SIDE) + cross
  const c = Math.cos(b / 2),
    s = Math.sin(b / 2),
    u = Math.cos(a / 2),
    v = -Math.sin(a / 2)
  return {
    pos: {
      x: p.x + along * Math.cos(p.a) - side * Math.sin(p.a),
      y,
      z: -p.y - along * Math.sin(p.a) - side * Math.cos(p.a),
    },
    rot: { x: c * v, y: s * u, z: -s * v, w: c * u },
  }
}
export class Workshop {
  constructor(r) {
    this.hw = r.hw
    this.world = new R.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = dt
    this.world.numSolverIterations = 10
    this.world.integrationParameters.normalizedAllowedLinearError = 0.0001
    this.objects = new Map()
    this.walls = new Map()
    this.stations = [null, null]
    this.jaws = []
    this.roll = [0, 0]
    this.velocity = 0
    this.collisions = 0
    this.floor = this.fixed(W, 0.1, H, W / 2, -0.05, -H / 2)
    for (const x of [-0.05, W + 0.05]) this.fixed(0.1, 2.5, H, x, 1.25, -H / 2, null)
    for (const z of [0.05, -H - 0.05]) this.fixed(W, 2.5, 0.1, W / 2, 1.25, z, null)
    this.sync(r)
    const chassis = R.RigidBodyDesc.dynamic()
      .setTranslation(r.p.x, 0.15, -r.p.y)
      .setRotation(yaw(r.p.a))
      .enabledRotations(false, true, false)
      .setCanSleep(false)
      .setCcdEnabled(true)
    this.base = this.world.createRigidBody(chassis)
    // Flat-ground skid steer: upright rigid chassis, traction controlled independently of floor friction.
    this.accel = r.chassis?.accel ?? 2.7
    const length = r.chassis?.halfLength ?? M.hullX,
      width = r.chassis?.halfWidth ?? M.hullZ
    this.hull = this.world.createCollider(
      R.ColliderDesc.cuboid(length, M.hullY, width)
        .setMass(r.chassis?.mass ?? dryMass)
        .setFriction(0)
        .setFrictionCombineRule(R.CoefficientCombineRule.Min),
      this.base,
    )
    this.inertia = (this.base.mass() * (length ** 2 + width ** 2)) / 3
    for (let i = 0; i < 2; i++) {
      this.jaws[i] = [-1, 1].map((sign) => {
        const { pos, rot } = gripper(r.p, i, 0, sign * spread(1))
        const body = this.world.createRigidBody(
          R.RigidBodyDesc.kinematicPositionBased()
            .setTranslation(pos.x, pos.y, pos.z)
            .setRotation(rot),
        )
        const col = this.world.createCollider(
          R.ColliderDesc.cuboid(M.finger, r.chassis?.padHalfHeight ?? M.fingerHalfHeight,
            r.chassis?.padHalfLength ?? M.fingerHalfLength)
            .setFriction(r.chassis?.padMu ?? 2.2)
            .setFrictionCombineRule(r.chassis?.padMu != null ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Average)
            .setRestitution(0),
          body,
        )
        return { body, col, sign }
      })
    }
    this.world.step()
  }
  fixed(w, h, d, x, y, z, obstacle = undefined) {
    const desc = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
      .setTranslation(x, y, z)
      .setFriction(0.85)
    if (obstacle !== undefined) desc.setCollisionGroups(0x0002ffff)
    const col = this.world.createCollider(desc)
    if (obstacle !== undefined) this.walls.set(col.handle, obstacle)
    return col
  }
  sync(r) {
    const scene = r.world
    this.hasLow = scene.some((o) => o.z < M.laserY)
    for (const [b, c] of this.objects)
      if (!scene.includes(b)) {
        this.walls.delete(c.handle)
        this.world.removeCollider(c, true)
        this.objects.delete(b)
      }
    for (const b of scene)
      if (!this.objects.has(b)) {
        const col = this.fixed(b.w, b.z, b.h, b.x + b.w / 2, b.z / 2, -b.y - b.h / 2, b)
        this.objects.set(b, col)
      }
  }
  // Fuse an idealized lower obstacle band where furniture can pass below the roof scanner.
  ray(p, a) {
    const high = this.slice(p, a, M.laserY)
    if (!this.hasLow) return high
    const low = this.slice(p, a, 0.32)
    return !high || (low && low.d < high.d) ? low : high
  }
  slice(p, a, height) {
    const u = Math.cos(a),
      v = Math.sin(a)
    const result = this.world.castRay(
      new R.Ray({ x: p.x, y: height, z: -p.y }, { x: u, y: 0, z: -v }),
      12,
      true,
      undefined,
      0xffff0002,
      undefined,
      undefined,
      (col) => this.walls.has(col.handle),
    )
    if (!result) return null
    const d = result.timeOfImpact
    return {
      x: p.x + u * d,
      y: p.y + v * d,
      d,
      height,
      hit: this.walls.get(result.collider.handle),
    }
  }
  // A supplementary horizontal short-range sensor at 3 cm catches cargo below
  // the main lidar. The upper scan clips it at walls. Return distance only.
  lowRay(p, a, limit) {
    const hit = this.world.castRay(
      new R.Ray({ x: p.x, y: 0.03, z: -p.y }, { x: Math.cos(a), y: 0, z: -Math.sin(a) }),
      limit,
      true,
      undefined,
      0xffff0004,
      undefined,
      undefined,
      (col) => col.collisionGroups() >>> 16 === 4,
    )
    return hit?.timeOfImpact ?? limit
  }
  brake() {
    this.velocity = 0
    this.base.setLinvel(zero, true)
    this.base.setAngvel(zero, true)
  }
  pose() {
    const t = this.base.translation(),
      q = this.base.rotation()
    const a = Math.atan2(2 * q.y * q.w, 1 - 2 * q.y * q.y)
    return { x: t.x, y: -t.z, a }
  }
  cargo(p, shape = { w: 0.068, h: 0.068, d: 0.068, mass: 0.08 }) {
    const { w, h, d, mass, round } = shape
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, h / 2 + 0.015, -p.y)
        .setCcdEnabled(true)
        .setCanSleep(false)
        .setAngularDamping(0.55),
    )
    const cube = this.world.createCollider(
      (round ? R.ColliderDesc.cylinder(h / 2, w / 2) : R.ColliderDesc.cuboid(w / 2, h / 2, d / 2))
        .setMass(mass + this.hw.grams / 1000)
        .setCollisionGroups(0x0004ffff)
        .setFriction(1.6)
        .setRestitution(0.02),
      body,
    )
    return { body, cube, nominal: mass, contacts: 0, held: false, supported: false }
  }
  remove(i) {
    const s = this.stations[i]
    if (!s) return
    this.world.removeRigidBody(s.body)
    this.world.removeCollider(s.stand, true)
    this.stations[i] = null
  }
  place(p, i, offset = 0) {
    this.remove(i)
    const { pos } = gripper(p, i, 0)
    const stand = this.fixed(0.135, BENCH, 0.11, pos.x, BENCH / 2, pos.z)
    stand.setRotation(yaw(p.a))
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x + offset, REST + 0.09, pos.z)
        .setRotation(yaw(p.a))
        .setCcdEnabled(true)
        .setCanSleep(false)
        .setAngularDamping(0.5),
    )
    const cube = this.world.createCollider(
      R.ColliderDesc.cuboid(HALF, HALF, HALF)
        .setMass(0.08 + this.hw.grams / 1000)
        .setFriction(1.6)
        .setRestitution(0.07),
      body,
    )
    this.stations[i] = {
      body,
      cube,
      stand,
      nominal: 0.08,
      contacts: 0,
      held: false,
      supported: false,
      peak: 0,
    }
  }
  touching(c1, c2) {
    let touch = false
    this.world.contactPair(c1, c2, (m) => {
      for (let j = 0; j < m.numSolverContacts(); j++)
        if (m.solverContactDist(j) < 0.0006) touch = true
    })
    return touch
  }
  traction(l, r) {
    const pose = this.pose(),
      c = Math.cos(pose.a),
      s = Math.sin(pose.a)
    const vel = this.base.linvel(),
      spin = this.base.angvel().y
    const v = (r + l) / 2,
      omega = (r - l) / TRACK
    const forward = clamp(v - (vel.x * c - vel.z * s), -this.accel * dt, this.accel * dt)
    const side = clamp(vel.x * s + vel.z * c, -3 * dt, 3 * dt)
    const mass = this.base.mass()
    this.base.applyImpulse(
      { x: mass * (forward * c - side * s), y: 0, z: mass * (-forward * s - side * c) },
      true,
    )
    this.base.applyTorqueImpulse(
      { x: 0, y: clamp(omega - spin, -16 * dt, 16 * dt) * this.inertia, z: 0 },
      true,
    )
  }
  advance(r, previous) {
    this.sync(r)
    const start = r.truth
    const requested = [r.mcu?.drive[0] ?? r.left, r.mcu?.drive[1] ?? r.right]
    const [left, right] = r.motion ? r.motion.actuate(requested, r) : requested
    const sl = (left * this.hw.config.left) / 100,
      sr = (right * this.hw.config.right) / 100
    for (let n = 1; n <= 4; n++) {
      const p = this.pose()
      this.traction(left - sl, right - sr)
      for (let i = 0; i < 2; i++) {
        const a = r.arms[i],
          b = previous[i],
          angle = b.angle + ((a.angle - b.angle) * n) / 4,
          gap = b.gap + ((a.gap - b.gap) * n) / 4
        for (const j of this.jaws[i]) {
          const slide = b.slide + ((a.slide - b.slide) * n) / 4
          const { pos, rot } = gripper(p, i, angle, j.sign * spread(gap), slide)
          j.body.setNextKinematicTranslation(pos)
          j.body.setNextKinematicRotation(rot)
        }
      }
      this.world.step()
    }
    const p = this.pose()
    const ds = (p.x - start.x) * Math.cos(p.a) + (p.y - start.y) * Math.sin(p.a)
    this.velocity = Math.abs(ds) < 1e-6 ? 0 : ds / 0.02
    const da = Math.atan2(Math.sin(p.a - start.a), Math.cos(p.a - start.a))
    // Add lost travel to each measured ground arc to model wheel spin.
    const gl = ds - (da * TRACK) / 2,
      gr = ds + (da * TRACK) / 2
    const dl = gl + sl * dt * 4,
      dr = gr + sr * dt * 4
    this.hw.travel(gl, gr, dl, dr)
    const measured = r.motion?.observe(da)
    this.roll[0] += (measured ? measured.belt[0] : dl) / M.driveRadius
    this.roll[1] += (measured ? measured.belt[1] : dr) / M.driveRadius
    r.truth = { ...p }
    // Only differential travel crosses the simulator / odometry boundary.
    const travel = r.mcu ? r.mcu.encoders(dl, dr) : [dl, dr]
    r.p = r.slam
      ? r.slam.predict(...(measured?.belt ?? travel), measured?.delta)
      : measured
        ? r.motion.pose
        : p
    if (r.run?.nav) r.run.remain -= measured ? Math.abs(measured.delta.ds) : dist(p, start)
    if (dist(r.p, r.trail.at(-1)) > 0.045) r.trail.push({ ...r.p })
    if (
      r.run &&
      ([...this.objects.values()].some((c) => this.touching(c, this.hull)) ||
        this.stations.some((st) => st && this.touching(st.stand, this.hull)))
    ) {
      this.collisions++
      r.stop('底盘发生碰撞，驱动已停止')
    }
    for (const item of r.jobs?.items || []) {
      const i = r.jobs.arm
      item.contacts = this.jaws[i].filter((j) => this.touching(j.col, item.cube)).length
      item.held = item.contacts === 2 && r.arms[i].gap < (r.jobs.grip || 0) + 0.04
      item.supported = this.touching(item.cube, this.floor)
    }
    for (let i = 0; i < 2; i++) {
      const st = this.stations[i]
      if (!st) continue
      const a = r.arms[i]
      st.contacts = this.jaws[i].filter((j) => this.touching(j.col, st.cube)).length
      st.supported = this.touching(st.cube, st.stand)
      st.held = st.contacts === 2 && a.gap < 0.12
      st.peak = Math.max(st.peak, st.body.translation().y)
      if (a.item !== 'none' || st.held) a.item = st.held ? 'held' : 'table'
    }
  }
  dispose() {
    this.world.free()
  }
}
