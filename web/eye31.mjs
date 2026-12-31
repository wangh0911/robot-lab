import {mesh31} from './objects31.mjs'
import * as T from './vendor/three.module.min.js'
import { buffer, Rasterizer } from './software.mjs'
import { loadMesh } from './stock.mjs'
import { box, cyl } from './model.mjs'
import { makeSensor } from './sensor31.mjs'
import { homePlan } from './house13.mjs'

// Same rigid transforms in both views. Only the observer view gets colored markers.
export function syncLoads(s, markers = false) {
  const stock = new Map()
  return (items) => {
    for (const obj of stock.values()) obj.visible = false
    for (const item of items) {
      let m = stock.get(item.key)
      if(m&&m.design!==item.shape){s.remove(m);if(m.ring)s.remove(m.ring);m=null}
      if (!m) {
        m = item.shape?.custom ? mesh31(s,item.shape) : loadMesh(s, item)
        m.design=item.shape
        if (markers) {
          const ring = new T.Mesh(
            new T.RingGeometry(0.112, 0.143, 48),
            new T.MeshBasicMaterial({ color: item.hex, side: T.DoubleSide }),
          )
          ring.rotation.x = -Math.PI / 2
          s.add(ring)
          m.ring = ring
        }
        stock.set(item.key, m)
      }
      m.visible = true
      m.position.copy(item.body.translation())
      m.quaternion.copy(item.body.rotation())
    }
    for (const m of stock.values())
      if (m.ring) {
        m.ring.visible = m.visible && m.position.y < 0.1
        m.ring.position.set(m.position.x, 0.013, m.position.z)
      }
  }
}
function sensor(w, h) {
  const raster = new Rasterizer(),
    frame = buffer(w, h)
  return (s, eye, color, depth) => {
    raster.draw(s, eye, frame, null)
    color.set(frame.image.data)
    for (let i = 0; i < depth.length; i++) depth[i] = 1 / frame.depth[i]
  }
}
// A clean depth pass uses full-height collision geometry, without annotations,
// floor labels or the shortened walls used by the overhead viewer.
export function head(h, canvas) {
  const s = new T.Scene()
  s.background = new T.Color(0xc0d9e3)
  box(s, 0xe5ccb0, 8, 0.08, 5.4, 4, -0.04, -2.7)
  for (const x of [-0.05, 8.05]) box(s, 0xb9d4dd, 0.1, 2.5, 5.4, x, 1.25, -2.7)
  for (const z of [0.05, -5.45]) box(s, 0xd1e3e8, 8, 2.5, 0.1, 4, 1.25, z)
  for (const p of homePlan)
    box(
      s,
      p.name === '墙' ? 0xc2d5dd : 0xbd9270,
      p.w,
      p.z,
      p.h,
      p.x + p.w / 2,
      p.z / 2,
      -p.y - p.h / 2,
    )
  // Millimetre-high joints stay below the height gate used for foreground segmentation.
  for (let row = 0; row <= 18; row++) {
    const z = -row * 0.3
    box(s, 0xc9ac90, 8, 0.001, 0.004, 4, 0, z)
    for (let col = 0; col < 6; col++)
      box(s, 0xc9ac90, 0.003, 0.001, 0.3, (col + 0.46 * (row % 2)) * 1.46, 0, z - 0.15)
  }
  const person = cyl(s, 0xef8039, 0.21, 1.62, 0, 0.81, 0)
  const sync = syncLoads(s),
    capture = makeSensor({ software: true, sensor }, s)
  return () => {
    const a = h.actor
    person.visible = !!a
    if (a) person.position.set(a.x, 0.81, -a.y)
    sync(h.r.jobs.items)
    return capture(h.r, () => {}, canvas)
  }
}
