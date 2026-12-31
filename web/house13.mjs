import { auditPose } from './design15.mjs'
import R from './vendor/rapier.mjs'
import { at, FREE, center, GridPath } from './grid-path.mjs'
import { Robot, dist } from './sim.mjs'
import { Slam } from './slam.mjs'
import { Motion } from './motion12.mjs'
import { Workshop } from './physics.mjs'
export const rooms = {
  客厅: { x: 1.35, y: 1.35, a: 0 },
  厨房: { x: 6.1, y: 1.45, a: 1.4 },
  卧室: { x: 1.6, y: 4.1, a: -0.82 },
  书房: { x: 6.52, y: 4.12, a: 2.76 },
}
export const homePlan = [
  [3.94, 0, 0.12, 0.78],
  [3.94, 2.33, 0.12, 0.84],
  [3.94, 4.69, 0.12, 0.71],
  [0, 2.64, 1.94, 0.12],
  [3.43, 2.64, 1.2, 0.12],
  [6.19, 2.64, 1.81, 0.12],
  [0.06, 0.39, 0.54, 1.61, '沙发'],
  [1.78, 0.06, 1.38, 0.4, '电视柜'],
  [4.74, 0.06, 2.82, 0.48, '橱柜'],
  [7.46, 0.54, 0.49, 1.43, '冰箱'],
  [0.08, 3.22, 0.86, 1.88, '床'],
  [1.36, 4.85, 1.53, 0.5, '衣柜'],
  [5.81, 4.82, 1.47, 0.52, '书桌'],
  [7.35, 3.1, 0.57, 2.05, '书架'],
  [4.12, 3.27, 0.42, 0.46, '矮柜'],
].map(([x, y, w, h, name = '墙']) => ({ x, y, w, h, name, z: name === '墙' ? 1.1 : 0.64 }))
export function buildRoom(chassis = null) {
  const r = new Robot({ mapping: true })
  r.chassis = chassis
  r.base = homePlan
  r.slam = new Slam(r.p)
  r.motion = new Motion(r.p)
  r.physics = new Workshop(r)
  r.goal = { x: rooms.书房.x, y: rooms.书房.y }
  r.sense()
  r.replan()
  return r
}

export const mapKey = 'xiaoli.home13.8x5.4.v1'
const route = ['厨房', '书房', '卧室', '客厅']
const radius = 0.21
function rest(r) {
  r.motion.halt()
  r.physics.brake()
  r.left = r.right = 0
}
function complete(m) {
  const field = m.field()
  return (
    m.percent >= 74 &&
    Object.values(rooms).every(
      (p) => m.grid[at(p.x, p.y)] === FREE && field.plan(rooms.客厅, p).path.length,
    )
  )
}
export function archive(data) {
  const m = Slam.restore(data)
  if (!complete(m)) throw Error('地图未连通四个房间或观测不足')
  return m
}
export function roomOf(p) {
  return p.y > 2.7 ? (p.x > 4 ? '书房' : '卧室') : p.x > 4 ? '厨房' : '客厅'
}
// Synthetic labelled moving returns. A pedestrian can occlude walls but never
// votes into the static SLAM grid. The tracker sees beams, not actor positions.
function pedestrianScan(frame, pose, actor) {
  const { ranges } = frame,
    mask = new Uint8Array(360)
  const dx = actor.x - pose.x,
    dy = actor.y - pose.y,
    d2 = dx * dx + dy * dy
  for (let i = 0; i < 360; i++) {
    const a = pose.a + (i * Math.PI) / 180,
      u = dx * Math.cos(a) + dy * Math.sin(a)
    const disc = u * u + radius * radius - d2
    if (u <= 0 || disc < 0) continue
    const d = u - Math.sqrt(disc)
    if (d < ranges[i]) {
      ranges[i] = Math.max(0.026, Math.round(d * 1000) / 1000)
      mask[i] = 1
    }
  }
  return { ...frame, mask }
}
export class Tracker {
  detours = 0
  seen = null
  count = 0
  waiting = 0
  clear = 0
  hold = false
  blocked = false
  detect(frame, p, t) {
    let k = -1
    for (let i = 0; i < 360; i++)
      if (frame.mask[i] && (k < 0 || frame.ranges[i] < frame.ranges[k])) k = i
    if (k < 0) return
    const a = p.a + (k * Math.PI) / 180,
      d = frame.ranges[k] + radius
    const x = p.x + d * Math.cos(a),
      y = p.y + d * Math.sin(a)
    const prev = this.seen,
      dt = prev ? t - prev.t : 0
    let vx = 0,
      vy = 0
    if (dt > 0 && dt < 0.5) {
      vx = 0.64 * prev.vx + (0.36 * (x - prev.x)) / dt
      vy = 0.64 * prev.vy + (0.36 * (y - prev.y)) / dt
    }
    this.seen = { x, y, vx, vy, t }
  }
  update(r) {
    const q = this.seen
    if (q && r.time - q.t > 0.55) this.seen = null
    if (!r.run) return
    let risk = false
    if (this.seen) {
      const next = r.path[1] || r.p
      const len = Math.max(0.001, dist(r.p, next))
      // Leave time to observe the walking direction before swinging the open grippers.
      const fullSpan = r.chassis && !r.jobs
      for (let i = 0; i <= (fullSpan ? 64 : 30); i++) {
        const t = i / 10,
          f = Math.min(1, (0.24 * t) / len)
        const x = r.p.x + f * (next.x - r.p.x),
          y = r.p.y + f * (next.y - r.p.y)
        if (Math.hypot(x - q.x - q.vx * t, y - q.y - q.vy * t) < 0.79) {
          risk = true
          break
        }
      }
    }
    if (this.observing > 0) {
      this.observing--
      risk = true
    }
    if (risk) {
      this.clear = 0
      if (this.waiting > 0.8 && q && Math.hypot(q.vx, q.vy) < 0.065 && this.detours < 2) {
        const m = r.slam,
          low = m.low.slice()
        // Add a 30 cm temporary radius for loaded deliveries. GridPath adds the
        // chassis envelope separately. Never mask the person's own cells.
        const radius = r.jobs?.carrying ? 0.3 : 0.33
        for (let i = 0; i < low.length; i++) if (dist(center(i), q) < radius) low[i] = 1
        const route = r.planRoute(new GridPath(m.grid, low, null, m.axis, m.surface))
        if (route.path.length) {
          r.applyRoute(route)
          m.replans++
          this.detours++
          this.waiting = 0
          this.hold = false
          r.yielding = false
          r.log('行人停留，绕开临时占用区')
          return
        }
      }
      if (!this.hold) {
        this.count++
        r.log('预测路径交叉，停车礼让')
        rest(r)
      }
      this.hold = true
    } else if (this.hold && (this.clear += 0.02) >= 0.55) {
      this.hold = false
      this.waiting = 0
      if (r.mission && r.mission === r.jobs) {
        r.yielding = false
        r.jobs.obstructed()
        if (r.run) r.log('通道已清，继续本次授权配送')
        return
      }
      r.replan()
      if (!r.path.length) r.stop('行人通过后无可行路线，已撤销授权')
      else r.log('通道已清，继续本次授权路线')
    }
    r.yielding = this.hold
    if (this.hold && (this.waiting += 0.02) > 9) this.blocked = true
  }
}
export class House {
  constructor(data = null, chassis = null) {
    this.r = buildRoom(chassis)
    this.minEnvelope = Infinity
    this.tracker = new Tracker()
    this.samples = []
    this.messages = []
    this.visited = []
    this.epoch = 0
    this.retry = 0
    this.min = Infinity
    this.contacts = 0
    const r = this.r,
      measure = r.measurements.bind(r),
      log = r.log.bind(r)
    r.measurements = () => {
      const f = measure()
      if (!this.actor) return f
      const frame = pedestrianScan(f, r.truth, this.actor)
      if (!r.slam.lost) this.tracker.detect(frame, r.p, r.time)
      return frame
    }
    r.log = (msg) => {
      this.messages.unshift({ msg, t: r.time })
      this.messages.length = Math.min(this.messages.length, 8)
      return log(msg)
    }
    r.planRoute = (field) => {
      if (this.mapped) {
        const wide = field.padded(),
          result = wide.plan(r.p, r.goal)
        if (result.path.length) return wide.centerBends(result)
      }
      const route = field.plan(r.p, r.goal)
      return this.mapped ? field.centerBends(route) : route
    }
    r.full = true
    if (data) {
      try {
        this.load(data)
      } catch (e) {
        this.dispose()
        throw e
      }
    } else r.log('仅有起点扫描，等待授权建图')
  }
  get mapped() {
    return !!this.reference
  }
  get busy() {
    return !!this.r.run
  }
  get ready() {
    return this.r.ready && this.mapped
  }
  dispose() {
    this.r.physics.dispose()
  }
  removeActor() {
    if (this.actor) this.r.physics.world.removeRigidBody(this.actor.body)
    this.actor = null
    this.tracker = new Tracker()
    this.r.yielding = false
  }
  placeWalker() {
    const r = this.r
    const x = r.p.x < 4 ? 2.72 : 5.41,
      sign = r.p.y < 2.7 ? -1 : 1
    const y = sign < 0 ? 4.55 : 0.78
    if (dist({ x, y }, r.p) < 1.1) return
    const w = r.physics.world
    const body = w.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.81, -y),
    )
    const collider = w.createCollider(
      R.ColliderDesc.cylinder(0.81, radius).setCollisionGroups(0x0008ffff),
      body,
    )
    this.actor = { x, y, sign, body, collider, age: 0, walking: true }
  }
  stop(msg = '已停车，原授权已撤销') {
    this.epoch++
    this.task = null
    this.r.yielding = false
    this.tracker.hold = false
    this.r.stop(msg)
    return msg
  }
  emergency() {
    this.stop()
    return this.r.emergency()
  }
  load(data) {
    if (this.busy) throw Error('请先停车再读取地图')
    const map = archive(data)
    this.stop()
    this.removeActor()
    this.destination = null
    this.samples = []
    this.visited = []
    this.min = Infinity
    this.contacts = 0
    this.r.slam = map
    this.reference = data
    return this.localize()
  }
  localize() {
    const r = this.r
    if (!this.mapped || !r.sensor || this.busy) return false
    this.retry = r.time + 1
    r.slam.lost = true
    r.path = []
    r.scan = []
    r.locate(this.reference)
    if (r.slam.lost) {
      r.log('定位不唯一，锁定驱动并等待新扫描')
      return false
    }
    this.retry = 0
    r.motion = new Motion(r.p)
    return true
  }
  moveTo(name) {
    if (!this.mapped || !Object.hasOwn(rooms, name)) return false
    const r = this.r,
      p = rooms[name]
    this.stop('模拟搬动，撤销原授权')
    this.removeActor()
    r.physics.base.setTranslation({ x: p.x, y: 0.15, z: -p.y }, true)
    r.physics.base.setRotation({ x: 0, y: Math.sin(p.a / 2), z: 0, w: Math.cos(p.a / 2) }, true)
    r.physics.world.step()
    r.truth = r.physics.pose()
    r.losePosition()
    this.retry = r.time + 0.28
    return true
  }
  csv() {
    return [
      'time_s,true_x_m,true_y_m,x_m,y_m,fused_mm,imu_odo_mm,odo_mm,observed_pct,match_ratio,yielding,person_center_m,contacts',
      ...this.samples.map((row) => row.map((v) => +v.toFixed(6)).join(',')),
    ].join('\r\n')
  }
  save() {
    if (this.busy || this.r.slam.lost || !this.mapped) throw Error('请在建图成功且已定位停车后保存')
    const data = this.r.slam.save()
    archive(data)
    return data
  }
  survey() {
    const r = this.r
    if (this.busy || !r.ready) return r.log('请先停车并检查定位')
    this.stop()
    this.removeActor()
    r.slam = new Slam(r.p)
    this.reference = null
    r.sense()
    this.visited = []
    this.task = { survey: true, queue: route.slice() }
    this.samples = []
    return this.next()
  }
  next() {
    const r = this.r,
      t = this.task
    while (t.queue.length) {
      const name = t.queue.shift()
      if (dist(r.p, rooms[name]) < 0.025) {
        this.destination = name
        r.setGoal(rooms[name])
        this.visited.push(name)
        continue
      }
      this.destination = name
      r.setGoal(rooms[name])
      if (!r.path.length) return this.stop('目标不可达，授权终止')
      r.drive('授权到达')
      if (!r.run) return this.stop('无法启动本次行驶')
      return r.log((t.survey ? '全屋建图 · ' : '单次授权 · ') + '前往' + name)
    }
    this.task = null
    if (t.survey) {
      if (!complete(r.slam)) return r.log('本轮覆盖不足，请重新授权建图')
      this.reference = r.slam.save()
      return r.log('四个房间已连通，建图完成，已停车')
    }
    return r.log('已到达' + this.destination + '，本次授权结束')
  }
  command(text, walker = false) {
    const q = text.replace(/[，,。！？!?\s]/g, '').replace(/^小[砾丽力]/, '')
    const r = this.r
    if (['急停', '紧急停止'].includes(q)) return this.emergency()
    if (['停车', '停止', '停'].includes(q)) return this.stop()
    if (this.busy) return r.log('行驶中，请先停车再更换任务')
    if (q === '授权全屋建图') return this.survey()
    if (!this.ready) return r.log('地图、定位或联锁未就绪，禁止运动')
    const match = q.match(/^(授权去|授权前往|去|规划去|前往)(客厅|厨房|卧室|书房)$/)
    if (!match) return r.log('未识别明确口令，未行驶')
    const name = match[2]
    if (!match[1].startsWith('授权')) {
      r.setGoal(rooms[name])
      this.destination = name
      return r.log(r.path.length ? '已规划去' + name + '，请说“授权去' + name + '”' : '目标不可达')
    }
    this.stop()
    this.removeActor()
    this.task = { survey: false, queue: [name] }
    this.samples = []
    this.min = Infinity
    this.contacts = 0
    this.destination = name
    if (r.chassis && !r.jobs) this.tracker.observing = 20
    const result = this.next()
    if (this.busy && walker) this.placeWalker()
    return result
  }
  step() {
    const r = this.r,
      a = this.actor
    if (r.slam.lost) {
      if (this.task || r.run) this.stop('定位丢失，终止本次任务')
      if (this.mapped && r.sensor && r.time >= this.retry) this.localize()
    }
    if (a && r.run) {
      a.age += 0.02
      const next = a.y + a.sign * 0.54 * 0.02
      if (next < 0.78 || next > 4.55) a.walking = false
      if (a.walking) a.y = next
      a.body.setNextKinematicTranslation({ x: a.x, y: 0.81, z: -a.y })
      this.tracker.update(r)
      if (this.tracker.blocked && this.busy) this.stop('行人持续占道，授权已撤销')
    }
    const moving = !!(r.run || r.mission)
    r.step(0.02)
    if (a && moving) {
      this.min = Math.min(this.min, dist(a, r.truth))
      if (r.physics.touching(a.collider, r.physics.hull)) {
        this.contacts++
        this.stop('行人接触，已停车')
      }
    }
    if (moving && r.chassis) {
      // Simulator-only contact watchdog. Ground truth never enters the route planner.
      const clearance = auditPose(r, a)
      this.minEnvelope = Math.min(this.minEnvelope, clearance)
      if (clearance <= 0 && this.busy) {
        this.contacts++
        this.stop('整机扫掠包络接触，撤销授权')
      }
    }
    if (moving) {
      this.samples.push([
        r.time,
        r.truth.x,
        r.truth.y,
        r.p.x,
        r.p.y,
        dist(r.p, r.truth) * 1000,
        dist(r.motion.pose, r.truth) * 1000,
        dist(r.motion.raw, r.truth) * 1000,
        r.slam.percent,
        r.slam.quality || 0,
        +r.yielding,
        a ? dist(a, r.truth) : -1,
        r.physics.collisions + this.contacts,
      ])
      if (!r.run && this.task) {
        if (!r.lock && !r.slam.lost && r.logs[0]?.msg.includes('已到达目标')) {
          this.visited.push(this.destination)
          this.next()
        } else {
          this.task = null
          this.epoch++
        }
      }
    }
  }
}
