import { House, rooms, roomOf } from './house13.mjs'
import { Delivery, point } from './delivery.mjs'
import { Motion } from './motion12.mjs'
import { dist } from './sim.mjs'
import { nameOf } from './loads.mjs'
import { head } from './eye14.mjs'

export const pads = {
  客厅: { x: 1.38, y: 2.13 },
  厨房: { x: 6.69, y: 1.08 },
  书房: { x: 6.73, y: 4.44 },
  卧室: { x: 1.63, y: 4.42 },
}
export const layouts = {
  日常: { 杯: [6.91, 2.12], 盒: [6.86, 3.24] },
  换位: { 盒: [6.91, 2.12], 杯: [6.86, 3.24] },
  卧室: { 杯: [1.46, 3.17], 盒: [1.2, 0.68] },
  缺货: { 盒: [6.86, 3.24] },
}
const tidy = (s) => s.replace(/[，,。！？!?\s]/g, '').replace(/^小[砾丽力]/, '')
export function parseOrder(text) {
  const q = tidy(text)
  const m = q.match(
    /^(授权)?(?:请)?(?:帮我)?(?:寻找|找到|搜索|找|拿起|抓取)?(?:把|将)?(杯子|水杯|茶杯|盒子|纸盒|小盒子)(?:并|然后|并把它|然后把它)?(?:送到|放到|送去|送至|搬到|送往)(客厅|厨房|书房|卧室)$/,
  )
  if (!m) return null
  return { key: m[2].includes('杯') ? '杯' : '盒', name: m[3], authorized: !!m[1] }
}
class Runner extends Delivery {
  constructor(h) {
    super(h.r)
    this.home = h
    this.history = []
    this.checked = []
    this.pads = structuredClone(pads)
  }
  start(order, walker) {
    this.order = order
    this.walker = walker
    this.history = []
    this.checked = []
    this.seen = null
    this.confirmed = null
    this.found = null
    this.frames = 0
    this.height = 0
    this.lifted = false
    this.error = null
    this.success = false
    this.started = this.timeoutStart = this.r.time
    this.finished = null
    this.observed = []
    this.trace = []
    return this.begin(order.key, this.pads[order.name], order.name)
  }
  set(step) {
    super.set(step)
    if (step === 'pick' && !this.found) this.found = { ...this.measure, room: roomOf(this.measure) }
    if (step === 'dock') this.confirmed = { ...this.measure }
    if (step === 'lift') this.lifted = true
    this.history.push({ t: this.r.time, step, room: roomOf(this.r.p), phase: this.phase })
  }
  scan() {
    super.scan()
    this.r.pan = 0
    this.r.tilt = -32
    this.home.destination = null
    const name = roomOf(this.r.p)
    this.r.log('头部相机扫描 · ' + name)
  }
  explore() {
    const r = this.r
    const here = roomOf(r.p)
    this.observed.push({ ...r.p })
    if (!this.checked.includes(here)) this.checked.push(here)
    const order = ['客厅', '厨房', '书房', '卧室']
    for (const secondary of [false, true])
      for (let k = 1; k <= 4; k++) {
        const name = order[(order.indexOf(here) + k) % 4]
        const anchor = rooms[name]
        const p = secondary ? { x: anchor.x < 4 ? 2.67 : 5.32, y: anchor.y } : anchor
        if (this.observed.some((v) => dist(v, p) < 0.46) || this.observed.length >= 9) continue
        const route = r.boxes.plan(r.p, p)
        if (route.path.length) return this.navigate('explore', route)
      }
    return this.finish('可达房间搜索结束，未找到' + nameOf(this.key))
  }
  observe() {
    if (this.step === 'explore') return false
    return super.observe()
  }
  capture() {
    this.frames++
    const hits = super.capture()
    if (hits.length) this.seen = { ...hits[0], room: roomOf(hits[0]) }
    return hits
  }
  navigate(step, result) {
    const r = this.r
    r.goal = { ...result.path.at(-1) }
    if (step !== 'dock') {
      const field = r.slam.field(step === 'carry' ? this.measure : null)
      const safer = r.planRoute(field)
      if (safer.path.length) result = safer
    }
    this.home.destination = roomOf(r.goal)
    super.navigate(step, result)
    if (step === 'carry' && this.walker && !this.home.actor) this.home.placeWalker()
  }
  update(r, dt) {
    if (this.step === 'park' && this.zoneBusy(this.zone))
      return r.stop('到站发现收货点被占用，持物停车')
    if (this.target) this.height = Math.max(this.height, this.target.body.translation().y)
    if (r.time - this.timeoutStart > 260 && !this.paused) return r.stop('配送超时，已停车')
    super.update(r, dt)
  }
  finish(msg) {
    if (!this.busy) return
    if (this.target) this.error = dist(point(this.target), this.zone) * 1000
    if (msg.startsWith('配送完成') && this.error > 20) msg = '放置误差超过 20 mm，请检查收货点'
    this.success = msg.startsWith('配送完成')
    this.finished = this.r.time
    this.home.destination = null
    this.home.epoch++
    return super.finish(msg)
  }
}
export class Courier extends House {
  constructor(data, layout = '日常', canvas, chassis = null) {
    super(data, chassis)
    const r = this.r
    this.job = r.jobs = new Runner(this)
    const read = head(this, canvas)
    r.vision = () => (this.lastHits = read())
    this.layout = layout
    for (const [key, [x, y]] of Object.entries(layouts[layout])) this.job.place(key, { x, y })
    for (let i = 0; i < 12; i++) r.step(0.02)
    this.samples = []
    r.log('房间就绪，等待单次配送授权')
  }
  losePosition() {
    this.stop('模拟定位丢失，已停车并撤销授权')
    const r = this.r
    r.slam.lost = true
    r.scan = []
    r.path = []
    this.retry = r.time + 0.35
  }
  localize() {
    if (!this.job?.paused) return super.localize()
    const r = this.r
    this.retry = r.time + 1
    r.locate()
    if (r.slam.lost) return false
    this.retry = 0
    r.motion = new Motion(r.p)
    return true
  }
  step() {
    const j = this.job,
      r = this.r,
      active = this.busy,
      stage = j.step
    super.step()
    if (!active) return
    const t = j.target
    if (this.actor && this.busy) {
      const physics = r.physics,
        person = this.actor.collider
      const contact =
        physics.jaws.some((pair) => pair.some((f) => physics.touching(person, f.col))) ||
        j.items.some((item) => physics.touching(person, item.cube))
      if (contact) {
        this.contacts++
        this.stop('行人与夹爪或物品接触，已暂停')
      }
    }
    const pos = t?.body.translation()
    const row = [
      r.time,
      stage,
      r.p.x,
      r.p.y,
      j.frames,
      j.seen?.score || 0,
      t?.contacts || 0,
      +(t?.held || false),
      pos?.y || 0,
      +r.yielding,
      this.actor ? dist(this.actor, r.truth) : -1,
      r.physics.collisions + this.contacts,
      j.success ? j.error : '',
    ]
    j.trace.push(row)
    if (!this.busy && j.paused) this.epoch++
  }
  csv() {
    return [
      'time_s,stage,x_m,y_m,frames,last_score,fingers,held,center_height_m,yielding,person_center_m,collisions,drop_error_mm',
      ...(this.job.trace || []).map((row) =>
        row.map((x) => (typeof x === 'number' ? +x.toFixed(6) : x)).join(','),
      ),
    ].join('\r\n')
  }
  edit(key, p) {
    const j = this.job,
      r = this.r
    if (this.busy || j.busy || !this.ready) return r.log('请先结束任务')
    if (key === '收货点') {
      if (r.boxes.clearance(p, true) < 0.25 || j.zoneBusy(p) || j.overlaps(p, 0.26))
        return r.log('请选择远离物品与墙体的空地')
      const name = roomOf(p)
      j.pads[name] = { ...p }
      return r.log(name + '收货点已移动，下一趟生效')
    }
    if (!['杯', '盒', '擦除'].includes(key)) return r.log('请先选择摆放工具')
    const result = j.place(key, p)
    r.slam.low.fill(0)
    r.slam.fields.clear()
    for (let i = 0; i < 12; i++) r.step(0.02)
    this.removeActor()
    j.confirmed = j.seen = j.found = null
    j.success = j.lifted = false
    j.finished = null
    j.frames = 0
    j.trace = []
    this.samples = []
    return result
  }
  get busy() {
    return !!(this.r.run || this.r.mission)
  }
  command(text, walker = true) {
    const q = tidy(text),
      j = this.job,
      r = this.r
    if (['停车', '停止', '停', '急停', '紧急停止'].includes(q)) return super.command(q)
    if (!this.ready || this.busy) return r.log('需先停车、复位并定位')
    if (q === '授权继续配送' && j.paused) {
      j.timeoutStart = r.time
      if (this.tracker.blocked) {
        this.tracker.blocked = false
        this.tracker.waiting = 0
      }
      return j.resume()
    }
    if (j.busy) return r.log('任务已暂停，请授权继续配送或重置场景')
    const order = parseOrder(text)
    if (!order) return r.log('请明确指定一种物品和一个房间')
    this.order = order
    if (!order.authorized) return r.log('待授权 · ' + nameOf(order.key) + ' → ' + order.name)
    if (j.zoneBusy(j.pads[order.name])) return r.log('收货点已被占用，已拒绝配送')
    this.stop()
    this.removeActor()
    this.samples = []
    this.min = Infinity
    this.contacts = 0
    return j.start(order, walker)
  }
}
