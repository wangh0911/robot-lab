import { Controller as Parent, initial as create, preview as preview38 } from '../sim38/controller.mjs'
import { prepare, examples, layouts } from '../../web/plan39.mjs'
import { Service39 } from '../../web/service39.mjs'
import { room } from '../../web/home35.mjs'
import { dist } from '../../web/sim.mjs'
export function initial(o = {}, last = null) {
  const index = o.layout ?? 0
  const homes = structuredClone(last?.homes || {})
  const cutoff = Date.now() - 30 * 86400000
  for (const archive of Object.values(homes)) {
    archive.history = (archive.history || []).filter((t) => t.seen >= cutoff)
    archive.memory = Object.fromEntries(Object.entries(archive.memory).filter(([, t]) => t.seen >= cutoff))
  }
  const previous = homes[index]
  const text = o.text ?? examples.explore
  const s = create({ ...o, text }, previous ? { archive: previous } : null, prepare, Service39)
  s.generation = 39
  s.homes = homes
  Object.assign(s.preferences, { layout: index, brief: !!o.brief, face: !!o.face })
  return s
}
export const preview = (s) => preview38(s, Service39)
export class Controller extends Parent {
  constructor(s, save, provider) {
    super(s, save, provider, 39)
  }
  make(spec) {
    return new Service39(spec, this.bridge)
  }
  finish() {
    const h = this.h,
      s = this.s
    if (
      h.result === 'ok' &&
      !h.bump &&
      !h.drive35.collision &&
      h.finished.length === h.spec.steps.length &&
      h.ledger.every((t) => t.actual === t.observed)
    ) {
      const index = h.cfg.layout
      const history = s.archive.history || []
      for (const [name, item] of Object.entries(h.memory)) {
        const prev = s.archive.memory[name]
        if (prev?.seen === item.seen) continue
        const near = h.cfg.furniture
          .filter((b) => b.name !== '墙')
          .map((b) => ({
            ...b,
            d: Math.hypot(
              Math.max(b.x - item.x, 0, item.x - b.x - b.w),
              Math.max(b.y - item.y, 0, item.y - b.y - b.h),
            ),
          }))
          .sort((a, b) => a.d - b.d)[0]
        const landmark = near && near.d < 1.8 ? near.name : '房间中央'
        item.landmark = landmark
        history.push({
          name,
          room: room(item),
          landmark,
          x: item.x,
          y: item.y,
          seen: item.seen,
          changed: !!prev && dist(prev, item) > 0.15,
        })
      }
      s.archive.history = history.filter((i) => Date.now() - i.seen < 30 * 86400000).slice(-100)
      s.homes[index] = s.archive
    }
    super.finish()
  }
  view() {
    const v = super.view()
    v.history = (this.s.archive.history || []).slice(-8)
    v.layout = layouts[this.s.home.scene.layout]
    v.edits = this.s.home.edits
    const d = this.h?.drive35
    if (d?.beams && this.s.mode === 'run')
      v.sensors = { pose: d.pose, odom: d.odo, ranges: d.beams, t: this.h.time }

    return v
  }
}
