import { clamp, dist, plan } from './sim.mjs'
import { REST } from './physics.mjs'

// A single, explicitly authorized run from the home pose to a fixed work station.
// The workpiece exists in world space before the chassis starts moving.
export const stages = [
  '绕障行驶',
  '对准夹爪',
  '闭合夹爪',
  '抬起试块',
  '保持夹持',
  '放回台面',
  '张开夹爪',
]
export function startDemo(r) {
  if (!r.ready || r.run || r.mission || !r.physics) return r.log('请停车并解除故障后再演示')
  if (r.arms.some((a) => a.item !== 'none' || a.angle || a.target || a.gap !== 1 || a.open !== 1))
    return r.log('请先复位机械臂并清空试块')
  if (dist(r.p, { x: 1.35, y: 1.35 }) > 0.01 || Math.abs(r.p.a) > 0.01)
    return r.log('演示从起点出发，请先重置场景')
  if (r.extra.some((b) => b.x < 7.22 && b.x + b.w > 6.98 && b.y < 3.96 && b.y + b.h > 3.7))
    return r.log('取物台被遮挡，请移除障碍后重试')
  if (!r.extra.length) r.add({ x: 2.45, y: 1.25 })
  r.setGoal({ x: 6.75, y: 4.05 })
  const approach = { x: 5.85, y: r.goal.y }
  const route = plan(r.p, approach, r.boxes).path
  if (!route.length || plan(approach, r.goal, r.boxes).path.length !== 2)
    return r.log('工位通道受阻，请重置场景')
  r.path = [...route, r.goal]
  r.physics.place({ ...r.goal, a: 0 }, 1)
  r.run = { nav: true, name: stages[0], remain: Infinity, ttl: 180 }
  r.mission = new Pick()
  return r.log('单次演示已授权，绕开障碍前往取物台')
}
class Pick {
  phase = stages[0]
  elapsed = 0
  update(r, dt) {
    const a = r.arms[1],
      station = r.physics.stations[1]
    if (r.run) return
    this.elapsed += dt
    const next = (i) => {
      this.phase = stages[i]
      this.elapsed = 0
      r.log(this.phase)
    }
    const fail = (reason) => {
      r.stop('演示中止 · ' + reason)
    }
    if (this.elapsed > 6) return fail('动作超时')
    switch (this.phase) {
      case '对准夹爪': {
        const delta = -r.p.a
        if (Math.abs(delta) > 0.001) {
          r.right = clamp(delta * 0.55, -0.07, 0.07)
          r.left = -r.right
        } else {
          r.left = r.right = 0
          r.physics.brake()
          if (this.elapsed > 0.85) {
            a.item = 'table'
            a.open = 0
            next(2)
          }
        }
        break
      }
      case '闭合夹爪':
        if (this.elapsed > 0.9) {
          if (!station.held) return fail('两侧夹指未同时接触')
          a.target = 65
          next(3)
        }
        break
      case '抬起试块':
        if (!station.held) return fail('试块滑落')
        if (a.angle >= 65 && station.body.translation().y > REST + 0.32) next(4)
        break
      case '保持夹持':
        if (!station.held) return fail('夹持失效')
        if (this.elapsed > 1.8) {
          a.target = 0
          next(5)
        }
        break
      case '放回台面':
        if (!station.held) return fail('夹持失效')
        if (this.elapsed > 1.3 && station.supported) {
          a.open = 1
          next(6)
        }
        break
      case '张开夹爪':
        if (this.elapsed > 0.85) {
          if (!station.supported || station.contacts) return fail('未稳定放回')
          r.completed = true
          r.stop('演示完成 · 试块已放回，授权结束')
          r.replan()
        }
    }
  }
}
