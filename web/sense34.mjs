import * as T from './vendor/three.module.min.js'
import { poseEye } from './sensor31.mjs'
import { buffer } from './software.mjs'
import { gripper, spread } from './physics.mjs'
import { regions, dist } from './sight33.mjs'
import { mech } from './spec15.mjs'
export function mesh(parent, x, y, z, w, h, d, color, round = false) {
  const m = new T.Mesh(
    round ? new T.CylinderGeometry(w / 2, w / 2, h, 40) : new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color }),
  )
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
export function buildMask(r) {
  const model = (r.maskScene = new T.Scene()),
    root = new T.Group()
  model.add(root)
  const part = (g, x, y, z, w, h, d) => mesh(g, x, y, z, w, h, d, 0x344853)
  part(root, 0, 0.172, 0, 0.4, 0.34, 0.35)
  part(root, 0, 0.399, 0, 0.244, 0.108, 0.172)
  const sides = [1, -1].map((sign) => {
    const shoulder = new T.Group()
    shoulder.position.set(sign * mech.side, mech.shoulder, 0)
    root.add(shoulder)
    for (const offset of [-0.023, 0.023]) part(shoulder, offset, 0, 0.17, 0.011, 0.031, 0.35)
    const rod = part(shoulder, 0, 0, 0.35, 0.023, 0.135, 0.025)
    const tips = [1, -1].map(() => part(shoulder, 0, 0, 0.35, 0.01, 0.028, 0.06))
    return { shoulder, rod, tips }
  })
  r.maskImage = buffer(640, 400)
  return () => {
    root.position.set(r.p.x, 0, -r.p.y)
    root.rotation.y = Math.PI / 2 + r.p.a
    sides.forEach(({ shoulder, rod, tips }, i) => {
      const a = r.arms[i],
        len = mech.drop + a.slide
      shoulder.rotation.x = (-a.angle * Math.PI) / 180
      rod.position.y = -len / 2
      rod.scale.y = len / mech.drop
      tips.forEach((m, k) => {
        m.position.set((k ? -1 : 1) * spread(a.gap), -len, 0.35)
      })
    })
  }
}
// Both sensors see the same world. Depth-test a separate self mesh and never fill pixels hidden by it.
export function capture(r, aux = false, aim = null) {
  r.sync()
  r.poseMask()
  const cam = r.eye,
    p = r.p
  let pose
  if (!aux) pose = poseEye(cam, r)
  else {
    const x = p.x + 0.183 * Math.cos(p.a),
      y = p.y + 0.183 * Math.sin(p.a),
      height = 0.482
    const yaw = Math.atan2(aim.y - y, aim.x - x),
      tilt = Math.atan2(aim.top - 0.046 - height, Math.hypot(aim.y - y, aim.x - x))
    pose = { x, y, yaw, tilt, height }
    cam.position.set(x, height, -y)
    cam.rotation.set(tilt, yaw - Math.PI / 2, 0, 'YXZ')
  }
  r.raster.draw(r.scene, cam, r.img, null)
  r.raster.draw(r.maskScene, cam, r.maskImage, null)
  const depth = new Float32Array(640 * 400),
    rgba = r.img.image.data.slice()
  let masked = 0
  for (let i = 0; i < depth.length; i++) {
    if (r.maskImage.depth[i] > r.img.depth[i] + 0.0001) {
      masked++
      depth[i] = NaN
      const v = ((i % 640) + Math.floor(i / 640)) % 13 < 2 ? 26 : 0
      rgba[4 * i] = 39 + v
      rgba[4 * i + 1] = 63 + v
      rgba[4 * i + 2] = 72 + v
    } else depth[i] = 1 / r.img.depth[i]
  }
  const f = cam.projectionMatrix.elements[5] * 200
  r.frame = { depth, rgba, pose, w: 640, h: 400, f, masked, aux }
  if (r.cameraOut || (r.mode === 'blind' && r.haul)) {
    depth.fill(NaN)
    for (let i = 0; i < depth.length; i++) {
      rgba[4 * i] = 45
      rgba[4 * i + 1] = 60
      rgba[4 * i + 2] = 64
    }
    r.frame.offline = true
  }
  r.hits = regions(r.frame)
  return r.hits
}
export function expected(r) {
  const a = r.arms[r.arm],
    p = gripper(r.p, r.arm, a.angle, 0, a.slide).pos
  return { x: p.x, y: -p.z, top: p.y + r.objectHeight / 2 }
}
export function evidence(r, at, color) {
  const hits = r.hits.filter(
    (o) => o.color === color && dist(o, at) < 0.045 && Math.abs(o.top - at.top) < 0.022 && o.pixels > 160,
  )
  return hits.length === 1 ? hits[0] : null
}
