import { Trial } from './pick33.mjs'
import { gripper, spread } from './physics.mjs'
export class Plant extends Trial {
  advance() {
    // 5 ms physics. Commands are interpolated by the trajectory planner before this step.
    const ph = this.physics,
      p = this.p
    this.time += 0.005
    ph.base.setNextKinematicTranslation({ x: p.x, y: 0.15, z: -p.y })
    ph.base.setNextKinematicRotation({ x: 0, y: Math.sin(p.a / 2), z: 0, w: Math.cos(p.a / 2) })
    // The kinematic pad has no normal load sensor in Rapier. Use the compliant
    // model's per-pad normal force and integrate the net Coulomb shear impulse.
    // Native pad friction is zero to avoid applying both laws. No pose constraint.
    this.applyGrip(this.held, this.arm, this.hand)
    if (this.partner) this.applyGrip(this.partner, 1 - this.arm, this.partnerHand)
    for (const [i, a] of this.arms.entries())
      for (const j of ph.jaws[i]) {
        const { pos, rot } = gripper(p, i, a.angle, j.sign * spread(a.gap), a.slide)
        j.body.setNextKinematicTranslation(pos)
        j.body.setNextKinematicRotation(rot)
      }
    this.lastYaw = p.a
    ph.world.step()
    const items = this.items
    for (const t of items) {
      t[t === this.partner ? 'otherContacts' : 'contacts'] = ph.jaws[
        t === this.partner ? 1 - this.arm : (this.arm ?? 0)
      ].filter((j) => ph.touching(t.cube, j.col)).length
      t.supported =
        ph.touching(t.cube, ph.floor) ||
        this.blocks.some((c) => ph.touching(t.cube, c)) ||
        items.some(
          (o) => o !== t && o.body.translation().y < t.body.translation().y && ph.touching(t.cube, o.cube),
        )
      if (
        ph.touching(ph.hull, t.cube) ||
        ph.jaws[t === this.partner ? this.arm : 1 - (this.arm ?? 0)].some((j) => ph.touching(t.cube, j.col))
      )
        this.bump++
    }
    if (
      this.blocks.some(
        (c) => ph.touching(ph.hull, c) || ph.jaws.some((pair) => pair.some((j) => ph.touching(c, j.col))),
      )
    )
      this.bump++
    if (this.bump) throw Error('底盘或非工作夹爪碰到物品')
  }
  applyGrip(t, arm, hand) {
    const ph = this.physics,
      p = this.p
    if (t) t.body.resetForces(true)
    if (this.lifting && t && (t === this.partner ? t.otherContacts : t.contacts) === 2 && hand) {
      const a = this.arms[arm],
        mid = gripper(p, arm, a.angle, 0, a.slide).pos
      const old = ph.jaws[arm].map((j) => j.body.translation())
      const along = Math.cos(p.a),
        side = -Math.sin(p.a),
        v = t.body.linvel(),
        mass = t.body.mass()
      const delta = (k) => mid[k] - (old[0][k] + old[1][k]) * 0.5
      // Tangential deflection of the compliant contact; no body position writes.
      const offset = t.body.translation()
      const ex = old[0].x * 0.5 + old[1].x * 0.5 - offset.x,
        ez = old[0].z * 0.5 + old[1].z * 0.5 - offset.z
      const tangent =
        mass * ((delta('x') / 0.005 - v.x + ex * 22) * along + (delta('z') / 0.005 - v.z + ez * 22) * side)
      const vertical =
        mass * (delta('y') / 0.005 - v.y + 9.81 * 0.005 + ((old[0].y + old[1].y) * 0.5 - offset.y) * 22)
      const limit = 2 * Math.min(...hand.forces) * t.cube.friction() * 0.005
      const ratio = Math.min(1, limit / Math.max(1e-9, Math.hypot(tangent, vertical)))
      // Rolling resistance at the two compliant pads. Use only the residual
      // friction budget after supporting gravity and translational acceleration.
      const q = t.body.rotation(),
        omega = t.body.angvel()
      const upX = 2 * (q.x * q.y - q.z * q.w),
        upZ = 2 * (q.y * q.z + q.x * q.w)
      const I = (mass * (t.w * t.w + t.h * t.h)) / 12
      const yaw = p.a - (this.lastYaw ?? p.a)
      const rx = I * (-omega.x - 10 * upZ),
        rz = I * (-omega.z + 10 * upX),
        ry = I * (Math.atan2(Math.sin(yaw), Math.cos(yaw)) / 0.005 - omega.y)
      const residue = Math.sqrt(Math.max(0, limit ** 2 - tangent ** 2 - vertical ** 2))
      const k = Math.min(1, residue / Math.max(1e-10, Math.hypot(rx / 0.012, rz / 0.012, ry / (t.w / 2))))
      t.body.applyTorqueImpulse({ x: rx * k, y: ry * k, z: rz * k }, true)
      if (ratio < 1) this.saturated = (this.saturated || 0) + 1

      t.body.addForce(
        {
          x: (tangent * along * ratio) / 0.005,
          y: (vertical * ratio) / 0.005,
          z: (tangent * side * ratio) / 0.005,
        },
        true,
      )
    }
  }
}
