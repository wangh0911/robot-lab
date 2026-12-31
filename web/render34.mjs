import * as T from './vendor/three.module.min.js'
import { make30 } from './bridge30.mjs'
import { scene13 } from './scene13.mjs'
import { box } from './model.mjs'
export function makeView(canvas, report) {
  let last,
    assets = []
  const camera = scene13(
    canvas,
    report,
    location.search.includes('cpu'),
    (world) => {
      const area = new T.Group()
      world.add(area)
      return ({ source: r }) => {
        if (r !== last) {
          for (const obj of assets) {
            area.remove(obj)
            if (obj.geometry.type === 'RingGeometry') {
              obj.geometry.dispose()
              obj.material.dispose()
            }
          }
          assets = []
          last = r
          for (const item of r.items) {
            const m = item.m.clone()
            area.add(m)
            assets.push(m)
          }
          for (const key of r.raised) {
            const q = r.places[key]
            assets.push(
              box(area, 0xa67044, 0.176, q.h, 0.176, q.x, q.h / 2, -q.y),
              box(area, 0xdeb581, 0.18, 0.007, 0.18, q.x, q.h, -q.y),
            )
          }
          for (const key of new Set([
            ...r.orders.map((o) => o[2]),
            ...(['chain', 'stack', 'block', 'full'].includes(r.mode) ? ['F'] : []),
          ])) {
            const p = r.places[key]
            const m = new T.Mesh(
              new T.RingGeometry(0.121, 0.145, 42),
              new T.MeshBasicMaterial({ color: key === 'F' ? 0xf39443 : 0x1a9080, side: T.DoubleSide }),
            )
            m.position.set(p.x, 0.013, -p.y)
            m.rotation.x = -Math.PI / 2
            area.add(m)
            assets.push(m)
          }
          if (r.mode === 'route') assets.push(box(area, 0xb34632, 0.13, 0.48, 5.4, 4, 0.24, -2.7))
        }
        r.items.forEach((t, i) => {
          assets[i].position.copy(t.body.translation())
          assets[i].quaternion.copy(t.body.rotation())
        })
      }
    },
    { make22: make30 },
  )
  return (r, view) => {
    r.ui28 = {
      state:
        r.result === 'ok' ? 'happy' : r.result ? 'alert' : r.lifting ? 'carry' : r.active ? 'search' : 'idle',
    }
    r.grip30 = [r.hand?.sample(), null]
    r.slam = { lost: false }
    r.goal = r.nextGoal || r.p
    const detail = [3, 4].includes(r.step) || (r.step === 5 && r.releasing)
    camera.view(view === 'auto' ? (detail ? 'grip' : r.step === 2 ? 'near' : 'wide') : view)
    const state = { ...r }
    state.path = r.leg
    state.run = r.active
    camera.render({ source: r, r: state, destination: !!r.nextGoal, job: { arm: 0, detail }, actor: null })
  }
}
