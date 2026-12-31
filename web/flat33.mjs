import * as T from './vendor/three.module.min.js'
import R from './vendor/rapier.mjs'
import { Workshop, gripper, spread } from './physics.mjs'
import { poseEye } from './sensor31.mjs'
import { buffer, Rasterizer } from './software.mjs'
import { palette, regions } from './sight33.mjs'

export const X = 3,
  Y = 2.7,
  rad = Math.PI / 180
export const cases = {
  hide: ['遮挡寻物', '橙色方盒'],
  stack: ['堆叠取上层', '橙色方盒'],
  under: ['下层被压', '蓝色方盒'],
  move: ['目标移位', '橙色方盒'],
  drift: ['持续移动', '橙色方盒'],
  low: ['低层置物架', '橙色方盒'],
  tea: ['茶几取物', '橙色方盒'],
  high: ['高台超界', '橙色方盒'],
  soft: ['柔软包装', '橙色方盒'],
  fragile: ['易碎圆罐', '橙色圆罐'],
  slick: ['光滑重物', '橙色方盒'],
  clear: ['透明弱深度', '橙色方盒'],
  same: ['同色相似物', '橙色方盒'],
  basic: ['多物品混放', '橙色方盒'],
}
// Virtual material response. Only the transducer and physical plant consume these parameters.
const surfaces = { paper: [3.8, 0.63], soft: [1.15, 0.73], fragile: [10, 0.49], slick: [9, 0.22] }
function bare(s, w, h, d, x, y, z, color) {
  const a = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color }))
  s.add(a)
  a.position.set(x, y, z)
  return a
}
export class Flat {
  constructor(kind = 'hide') {
    if (!Object.hasOwn(cases, kind)) throw Error('场景不存在')
    this.kind = kind
    this.time = 0
    this.items = []
    this.blocks = []
    this.hits = []
    this.bump = 0
    this.p = this.truth = { x: X - 0.92, y: Y, a: 0 }
    this.arms = [0, 1].map(() => ({ angle: 0, slide: 0, gap: 1 }))
    this.scene = new T.Scene()
    this.world = []
    this.hw = { grams: 0 }
    this.chassis = { padHalfLength: 0.03, padHalfHeight: 0.014, padMu: 0 }
    const ph = (this.physics = new Workshop(this))
    ph.base.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    this.eye = new T.PerspectiveCamera(42, 1.6, 0.025, 12)
    this.raster = new Rasterizer()
    this.img = buffer(640, 400)
    bare(this.scene, 4, 0.05, 4, X, -0.025, -Y, 0xdcc5a7)
    bare(this.scene, 4, 1.35, 0.06, X, 0.67, -Y - 1.97, 0xe5e9e2)
    this.blocks.push(
      ph.fixed(1.55, 0.46, 0.4, X - 0.43, 0.23, -Y - 1.72),
      ph.fixed(0.24, 0.5, 2.41, X + 1.32, 0.25, -Y - 0.03),
    )
    bare(this.scene, 0.06, 1.35, 3, X + 1.48, 0.67, -Y, 0xd1e3df)
    for (let j = -8; j <= 8; j++) bare(this.scene, 3.5, 0.0004, 0.003, X, 0, -Y + j * 0.2, 0xcbb497)
    const shelf = (h, w = 0.16) => {
      const col = ph.fixed(w, h, w, X, h / 2, -Y)
      this.blocks.push(col)
      bare(this.scene, w, h, w, X, h / 2, -Y, 0xab805b)
      bare(this.scene, w + 0.001, 0.008, w + 0.001, X, h - 0.004, -Y, 0xf2d4a4)
    }
    const add = (color, x, y, w, h, bottom = 0, round = false, mat = 'paper', g = 65) => {
      const t = ph.cargo({ x: X + x, y: Y + y }, { w, d: w, h, mass: g / 1000, round })
      const m = new T.Mesh(
        round ? new T.CylinderGeometry(w / 2, w / 2, h, 48) : new T.BoxGeometry(w, h, w),
        new T.MeshStandardMaterial({ color: palette[color] }),
      )
      this.scene.add(m)
      Object.assign(t, { m, mat, h, w, color })
      t.body.setTranslation({ x: X + x, y: bottom + h / 2 + 0.00025, z: -Y - y }, true)
      t.cube.setFriction(surfaces[mat][1])
      this.items.push(t)
      return t
    }
    const stack = ['stack', 'under'].includes(kind)
    let level = { low: 0.135, tea: 0.32, high: 0.455 }[kind] || 0
    if (level) shelf(level)
    if (stack) {
      add('蓝', 0, 0, 0.111, 0.079)
      level = 0.079
    }
    const mode = surfaces[kind] ? kind : 'paper'
    this.primary = add(
      '橙',
      0,
      0,
      0.084,
      kind === 'tea' ? 0.094 : 0.078,
      level,
      kind === 'fragile',
      mode,
      kind === 'slick' ? 125 : kind === 'fragile' ? 48 : kind === 'soft' ? 55 : 74,
    )
    if (kind === 'hide') add('紫', -0.22, 0, 0.132, 0.265, 0, false, 'paper', 220)
    add(kind === 'same' ? '橙' : '红', 0.21, 0.23, 0.084, 0.082)
    add('绿', 0.33, -0.155, 0.087, 0.115, 0, true, 'fragile', 52)
    if (!stack) add('蓝', 0.02, 0.315, 0.098, 0.095)
    for (const col of this.blocks) col.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL)
    for (let i = 0; i < 55; i++) ph.world.step()
    this.aim({ x: X, y: Y, top: 0.275 })
    this.snap()
  }
  aim(at = { x: X, y: Y, top: 0.135 }) {
    const q = this.p
    const a = Math.atan2(at.y - q.y, at.x - q.x) - q.a
    this.pan = Math.max(-95, Math.min(95, Math.atan2(Math.sin(a), Math.cos(a)) / rad))
    this.tilt = Math.max(
      -45,
      Math.min(35, Math.atan2((at.top ?? 0.135) - 0.573, Math.hypot(at.x - q.x, at.y - q.y)) / rad),
    )
  }
  sync() {
    for (const t of this.items) {
      t.m.position.copy(t.body.translation())
      t.m.quaternion.copy(t.body.rotation())
    }
  }
  snap() {
    this.sync()
    const pose = poseEye(this.eye, this)
    this.raster.draw(this.scene, this.eye, this.img, null)
    const depth = new Float32Array(640 * 400),
      rgba = this.img.image.data.slice()
    for (let i = 0; i < depth.length; i++) {
      const weak =
        this.kind === 'clear' &&
        rgba[4 * i] > 135 &&
        rgba[4 * i + 1] < rgba[4 * i] * 0.63 &&
        rgba[4 * i + 2] < 54
      depth[i] = weak ? NaN : 1 / this.img.depth[i]
    }
    this.frame = { rgba, w: 640, h: 400, f: this.eye.projectionMatrix.elements[5] * 200, depth, pose }
    return (this.hits = regions(this.frame))
  }
  nudge(dx = 0, dy = 0.068, duration = 0.45) {
    const t = this.primary
    if (
      this.motion ||
      this.grasping ||
      this.probing ||
      !['move', 'drift', 'basic', 'same', 'soft', 'fragile'].includes(this.kind)
    )
      return false
    const p = t.body.translation()
    t.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    this.motion = { t, p, dx, dy, duration, elapsed: 0 }
    return true
  }
  advance() {
    // 5 ms physics. Commands are interpolated by the trajectory planner before this step.
    const ph = this.physics,
      p = this.p
    this.time += 0.005
    if (this.motion) {
      const m = this.motion,
        t = m.t
      m.elapsed += 0.005
      const f = Math.min(1, m.elapsed / m.duration)
      t.body.setNextKinematicTranslation({ x: m.p.x + f * m.dx, y: m.p.y, z: m.p.z - f * m.dy })
      if (f >= 1 && m.elapsed > m.duration + 0.01) {
        t.body.setBodyType(R.RigidBodyType.Dynamic, true)
        t.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        this.motion = null
      }
    }
    ph.base.setNextKinematicTranslation({ x: p.x, y: 0.15, z: -p.y })
    ph.base.setNextKinematicRotation({ x: 0, y: Math.sin(p.a / 2), z: 0, w: Math.cos(p.a / 2) })
    // The kinematic pad has no normal load sensor in Rapier. Use the compliant
    // model's per-pad normal force and integrate the net Coulomb shear impulse.
    // Native pad friction is zero to avoid applying both laws. No pose constraint.
    const t = this.held
    if (this.lifting && t?.contacts === 2 && this.hand) {
      const a = this.arms[this.arm],
        mid = gripper(p, this.arm, a.angle, 0, a.slide).pos
      const old = ph.jaws[this.arm].map((j) => j.body.translation())
      const along = Math.cos(p.a),
        side = -Math.sin(p.a),
        v = t.body.linvel(),
        mass = t.body.mass()
      const delta = (k) => mid[k] - (old[0][k] + old[1][k]) * 0.5
      const tangent = mass * ((delta('x') / 0.005 - v.x) * along + (delta('z') / 0.005 - v.z) * side)
      const vertical = mass * (delta('y') / 0.005 - v.y + 9.81 * 0.005)
      const limit = 2 * Math.min(...this.hand.forces) * t.cube.friction() * 0.005
      const ratio = Math.min(1, limit / Math.max(1e-9, Math.hypot(tangent, vertical)))
      if (ratio < 1) this.saturated = (this.saturated || 0) + 1
      t.body.resetForces(true)
      t.body.addForce(
        {
          x: (tangent * along * ratio) / 0.005,
          y: (vertical * ratio) / 0.005,
          z: (tangent * side * ratio) / 0.005,
        },
        true,
      )
    }
    for (const [i, a] of this.arms.entries())
      for (const j of ph.jaws[i]) {
        const { pos, rot } = gripper(p, i, a.angle, j.sign * spread(a.gap), a.slide)
        j.body.setNextKinematicTranslation(pos)
        j.body.setNextKinematicRotation(rot)
      }
    ph.world.step()
    const items = this.items
    for (const t of items) {
      t.contacts = ph.jaws[this.arm ?? 0].filter((j) => ph.touching(t.cube, j.col)).length
      t.supported =
        ph.touching(t.cube, ph.floor) ||
        this.blocks.some((c) => ph.touching(t.cube, c)) ||
        items.some(
          (o) => o !== t && o.body.translation().y < t.body.translation().y && ph.touching(t.cube, o.cube),
        )
      if (
        ph.touching(ph.hull, t.cube) ||
        ph.jaws[1 - (this.arm ?? 0)].some((j) => ph.touching(t.cube, j.col))
      )
        this.bump++
    }
    if (this.blocks.some((c) => ph.touching(ph.hull, c) || ph.jaws.flat().some((j) => ph.touching(c, j.col))))
      this.bump++
    if (this.bump) throw Error('底盘或非工作夹爪碰到物品')
  }
  probe(t) {
    const [k, mu] = surfaces[t.mat]
    return {
      loads: [0.04, 0.08, 0.12].map((d) => Math.round(k * d * 100) / 100),
      shear: Math.round(mu * 50) / 100,
    }
  }
  dispose() {
    this.physics.dispose()
    this.scene.traverse((m) => {
      if (m.isMesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
  }
}
