import { Service38 } from './service38.mjs'
import { survey } from './explore39.mjs'
import { lidar } from './mapping38.mjs'
import { rect, guard } from './drive35.mjs'
import { room } from './home35.mjs'
export class Service39 extends Service38 {
  constructor(spec, provider) {
    super(spec, provider)
    this.grips = []
  }
  *survey() {
    this.floorBlocks = null
    const sensors = () =>
      lidar(
        this.p,
        [
          ...this.cfg.furniture,
          ...this.props,
          ...this.newWalls,
          ...this.items.map((i) => {
            const p = i.body.translation()
            return rect({ x: p.x, y: -p.z }, i.w / 2)
          }),
        ],
        this.cfg.energy.mount,
        540,
      )
    yield* survey(this, sensors)
  }
  *seatPads(a, width, t) {
    const preload = this.target.kind === '圆罐' ? 0.22 : 0.3
    const start = a.gap,
      end = Math.min(start, (width - preload - 66) / 62)
    yield* this.move(0.12, (f) => (a.gap = start + (end - start) * f))
    yield* this.wait(0.07)
    guard(t.supported && t.contacts === 2, '柔性夹爪接触失效')
    this.grips.push({ width, preload, kind: this.target.kind, room: room(this.drive35.pose) })
  }
  summary() {
    return { ...super.summary(), exploration: this.exploration, grips: this.grips }
  }
}
