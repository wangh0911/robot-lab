import R from './vendor/rapier.mjs'
import './physics.mjs'
import * as T from './vendor/three.module.min.js'
import { poseRobot } from './model.mjs'
// Narrow phase on nominal cylinders and oriented boxes, mm for Rapier queries.
// Fixed mate interfaces are checked separately in the solid model.
export function pose18({ angle = 0, slide = 0, pan = 0, tilt = 0, gap = 1 } = {}) {
  return {
    truth: { x: 0, y: 0, a: -Math.PI / 2 },
    physics: { roll: [0, 0], base: { translation: () => ({ y: 0.15 }) } },
    time: 0,
    pan,
    tilt,
    arms: [0, 1].map(() => ({ angle, slide: slide / 1000, gap })),
  }
}
function pieces(root) {
  const list = []
  root.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    const v = g.boundingBox.getSize(new T.Vector3())
    list.push({
      o,
      v,
      box: new T.Box3(),
      p: new T.Vector3(),
      q: new T.Quaternion(),
      s: new T.Vector3(),
    })
  })
  return list
}
function update(list) {
  for (const f of list) {
    const { o, p, q, s, v, box } = f
    o.matrixWorld.decompose(p, q, s)
    p.multiplyScalar(1000)
    const dim = v.clone().multiply(s).multiplyScalar(500)
    const radius = o.geometry.parameters?.radiusTop
    const bevel = Math.min(
      (o.geometry.userData.stock?.[3] ?? 0) * 1000,
      dim.x * 0.99,
      dim.y * 0.99,
      dim.z * 0.99,
    )
    f.shape = radius
      ? new R.Cylinder(dim.y, radius * 1000)
      : bevel
        ? new R.RoundCuboid(dim.x - bevel, dim.y - bevel, dim.z - bevel, bevel)
        : new R.Cuboid(dim.x, dim.y, dim.z)
    box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
  }
}
export function clearanceProbe(bot) {
  const group = (key) => bot.modules.filter((v) => v.key === key).flatMap((v) => pieces(v.g))
  const arm = group('arm'),
    head = pieces(bot.yaw),
    track = group('track'),
    skin = group('skin'),
    laser = group('laser')
  poseRobot(bot, pose18())
  bot.root.updateMatrixWorld(true)
  update([...skin, ...laser, ...track])
  const pairs = [
    ['armTrack', arm, track],
    ['armCover', arm, skin],
    ['armHead', arm, head],
    ['headLaser', head, laser],
    ['headCover', head, skin],
  ]
  return function probe(options) {
    poseRobot(bot, pose18(options))
    bot.root.updateMatrixWorld(true)
    update(arm)
    update(head)
    const result = {
      floor: Math.min(...arm.map((f) => f.box.min.y * 1000)),
      height: Math.max(
        650,
        ...arm.map((f) => f.box.max.y * 1000),
        ...head.map((f) => f.box.max.y * 1000),
      ),
    }
    for (const [key, one, two] of pairs) {
      let gap = 30
      for (const a of one)
        for (const b of two) {
          const u = a.box,
            v = b.box
          const lower =
            Math.max(
              v.min.x - u.max.x,
              u.min.x - v.max.x,
              v.min.y - u.max.y,
              u.min.y - v.max.y,
              v.min.z - u.max.z,
              u.min.z - v.max.z,
            ) * 1000
          if (lower > Math.max(0, gap)) continue
          const hit = a.shape.contactShape(a.p, a.q, b.shape, b.p, b.q, 30)
          if (hit) gap = Math.min(gap, hit.distance)
        }
      result[key] = gap
    }
    return result
  }
}
export function scenarios() {
  const poses = []
  for (const gap of [0, 1]) {
    for (let angle = 0; angle <= 65; angle++) poses.push({ angle, slide: 0, pan: 0, tilt: 0, gap })
    for (let slide = 2; slide <= 218; slide += 2)
      poses.push({ angle: 0, slide, pan: 0, tilt: 0, gap })
  }
  for (let pan = -95; pan <= 95; pan += 5)
    for (let tilt = -45; tilt <= 35; tilt += 5)
      poses.push({ angle: 0, slide: 0, pan, tilt, gap: 1 })
  for (const angle of [20, 45, 65])
    for (let pan = -95; pan <= 95; pan += 5)
      for (const tilt of [-45, 0, 35]) poses.push({ angle, slide: 0, pan, tilt, gap: 1 })
  return poses
}
