import { mech } from './spec15.mjs'
import { Board } from './mcu.mjs'
import { Hardware } from './hardware.mjs'
import { Slam, LOW_RANGE } from './slam.mjs'
import { RANGE } from './grid-path.mjs'
// Right-handed map in metres. Yaw is positive counterclockwise.
export const W = 8,
  H = 5.4,
  C = 0.1,
  N = 80,
  M = 54,
  TRACK = mech.track,
  BODY = Math.hypot(0.58, 0.6) / 2,
  CLEAR = BODY + 0.08
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const index = (p) => Math.floor(p.y / C) * N + Math.floor(p.x / C)
const center = (i) => ({ x: ((i % N) + 0.5) * C, y: (Math.floor(i / N) + 0.5) * C })
const furniture = [
  [0.4, 3.4, 1.4, 1.35, '工作台', 0.77],
  [3.1, 1.7, 0.85, 1.8, '储物柜', 1.12],
  [5.25, 0.5, 2.2, 0.85, '矮柜', 0.42],
  [4.7, 4.65, 1.35, 0.75, '花架', 0.71],
  [7.3, 2.1, 0.7, 0.8, '纸箱', 0.45],
].map(([x, y, w, h, name, z]) => ({ x, y, w, h, name, z }))
export const objects = [
  { x: 5.34, y: 1.12, z: 0.5, name: '杯子', color: '红色', hex: 0xf04739 },
  { x: 6.12, y: 0.85, z: 0.54, name: '盒子', color: '蓝色', hex: 0x418bff },
  { x: 1.34, y: 3.68, z: 0.91, name: '花盆', color: '黄色', hex: 0xffbd34 },
]
function rectDist(p, b) {
  return Math.hypot(
    Math.max(0, b.x - p.x, p.x - b.x - b.w),
    Math.max(0, b.y - p.y, p.y - b.y - b.h),
  )
}
export function clearance(p, rects) {
  if (rects.clearance) return rects.clearance(p)
  let d = Math.min(p.x, W - p.x, p.y, H - p.y)
  for (const r of rects) d = Math.min(d, rectDist(p, r))
  return d
}
export function ray(p, a, boxes) {
  const u = Math.cos(a) || 1e-10,
    v = Math.sin(a) || 1e-10
  let d = Math.min(((u > 0 ? W : 0) - p.x) / u, ((v > 0 ? H : 0) - p.y) / v),
    hit = null
  for (const r of boxes) {
    let x = (r.x - p.x) / u,
      X = (r.x + r.w - p.x) / u,
      y = (r.y - p.y) / v,
      Y = (r.y + r.h - p.y) / v
    const near = Math.max(Math.min(x, X), Math.min(y, Y))
    if (near >= 0 && near < d && near <= Math.min(Math.max(x, X), Math.max(y, Y))) {
      d = near
      hit = r
    }
  }
  return { x: p.x + d * u, y: p.y + d * v, d, hit }
}
export function integrate(p, l, r, dt) {
  const da = ((r - l) / TRACK) * dt,
    ds = (r + l) * 0.5 * dt
  return {
    x: p.x + ds * Math.cos(p.a + da / 2),
    y: p.y + ds * Math.sin(p.a + da / 2),
    a: wrap(p.a + da),
  }
}
function segmentFree(a, b, boxes) {
  const n = Math.ceil(dist(a, b) / 0.025) || 1
  for (let k = 0; k <= n; k++)
    if (
      clearance({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }, boxes) <
      CLEAR + 0.004
    )
      return false
  return true
}
// A* on inflated obstacles. Diagonal steps may not cut across a blocked corner.
export function plan(start, goal, boxes) {
  if (boxes.plan) return boxes.plan(start, goal)
  const blocked = new Uint8Array(N * M)
  for (let i = 0; i < N * M; i++) blocked[i] = clearance(center(i), boxes) < CLEAR + 0.025
  const fail = { blocked, path: [] }
  if (!goal || clearance(start, boxes) < CLEAR + 0.004 || clearance(goal, boxes) < CLEAR + 0.004)
    return fail
  if (segmentFree(start, goal, boxes)) return { blocked, path: [{ ...start }, goal] }
  const s = index(start),
    g = index(goal)
  blocked[s] = blocked[g] = 0
  const cost = new Float64Array(N * M).fill(Infinity),
    parent = new Int32Array(N * M).fill(-1)
  cost[s] = 0
  const open = new Set([s]),
    priority = new Float64Array(N * M)
  const at = (i) => (i === s ? start : i === g ? goal : center(i))
  while (open.size) {
    let i = -1
    for (const j of open) if (i === -1 || priority[j] < priority[i]) i = j
    open.delete(i)
    if (i === g) {
      const rev = []
      for (let j = g; j >= 0; j = parent[j]) rev.push({ ...at(j) })
      const path = [rev.pop()]
      while (rev.length) {
        let k = 0
        while (k < rev.length && !segmentFree(path.at(-1), rev[k], boxes)) k++
        if (k === rev.length) return fail
        path.push(rev[k])
        rev.length = k
      }
      return { blocked, path }
    }
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const j = i + dx + dy * N,
          score = cost[i] + C * Math.hypot(dx, dy)
        if (blocked[j] || blocked[i + dx] || blocked[i + dy * N] || score >= cost[j]) continue
        if ((i === s || j === g) && !segmentFree(at(i), at(j), boxes)) continue
        cost[j] = score
        parent[j] = i
        priority[j] = score + dist(at(j), goal)
        open.add(j)
      }
  }
  return fail
}
export class Robot {
  constructor({
    mapping = false,
    previousHardware,
    mcu = false,
    bench = false,
    previousBoard,
  } = {}) {
    this.bench = bench
    this.contactor = false
    this.mcu = mcu || bench ? new Board(previousBoard, bench ? 6533 : 2048) : null
    this.hw = new Hardware(previousHardware)
    this.p = { x: 1.35, y: 1.35, a: 0 }
    this.truth = { ...this.p }
    if (mapping) this.slam = new Slam(this.p)
    this.goal = { x: 6.75, y: 4.05 }
    this.base = furniture
    this.extra = []
    this.known = []
    this.scan = []
    this.scanHeights = new Float32Array(360)
    this.grid = new Uint8Array(N * M)
    this.time = 0
    this.nextScan = 0
    this.speed = 0.28
    this.left = 0
    this.right = 0
    this.run = null
    this.lock = false
    this.sensor = true
    this.overload = false
    this.full = false
    this.logs = []
    this.revision = 0
    this.arms = [0, 1].map(() => ({
      angle: 0,
      target: 0,
      gap: 1,
      open: 1,
      slide: 0,
      extension: 0,
      item: 'none',
    }))
    this.pan = 0
    this.tilt = 0
    this.trail = [{ ...this.p }]
    this.sense()
    this.replan()
    this.log(mapping ? '首帧扫描完成，等待授权探索' : '车间地图已加载，等待授权')
  }
  get world() {
    return this.base.concat(this.extra)
  }
  get boxes() {
    if (this.slam) return this.slam.field()
    return this.base.concat(this.known, this.jobs?.footprints() || [])
  }
  get length() {
    return this.path.slice(1).reduce((sum, v, i) => sum + dist(i ? this.path[i] : this.p, v), 0)
  }
  get ready() {
    return (!this.bench || this.contactor) && this.interlocks
  }
  power(on) {
    if (!this.bench) return
    if (!on) {
      this.contactor = false
      return this.stop('K1 断开 · 逻辑供电保留，运动授权撤销')
    }
    if (
      this.contactor ||
      !this.interlocks ||
      !this.mcu.link ||
      this.mcu.age ||
      this.mcu.active ||
      !this.mcu.received ||
      this.run ||
      this.mission
    )
      return this.log('请先排除故障，等待有效停车帧')
    this.contactor = true
    return this.log('K1 已吸合 · 等待新指令')
  }
  get interlocks() {
    return (
      !this.mcu?.faultBits &&
      !this.hw.fault &&
      !this.lock &&
      this.sensor &&
      !this.overload &&
      !this.slam?.lost
    )
  }
  get status() {
    if (this.bench && !this.contactor && this.interlocks) return 'K1 未吸合'
    return this.lock
      ? '急停锁定'
      : !this.sensor
        ? '雷达失联'
        : this.mcu?.faultBits
          ? this.mcu.fault
          : this.hw.fault
            ? this.hw.fault
            : this.overload
              ? '机械臂过载'
              : this.slam?.lost
                ? '定位丢失'
                : this.mission?.phase ||
                  this.run?.name ||
                  (dist(this.p, this.goal) < 0.035
                    ? '已到达'
                    : this.path.length
                      ? '等待授权'
                      : '目标不可达')
  }
  log(msg) {
    this.logs.unshift({ t: this.time, msg })
    this.logs.length = Math.min(100, this.logs.length)
    return msg
  }
  // Simulation boundary. Raw contact identity and world-space endpoints are
  // deliberately stripped from both sensor streams before mapping.
  measurements() {
    const ranges = new Float32Array(360),
      lower = new Float32Array(360)
    const obstacles = this.physics ? null : this.world
    let sum = 0,
      count = 0
    for (let i = 0; i < 360; i++) {
      const a = this.truth.a + (i * Math.PI) / 180
      const raw = obstacles ? ray(this.truth, a, obstacles) : this.physics.ray(this.truth, a)
      this.scanHeights[i] = raw?.height ?? mech.laserY
      const ideal = raw?.d ?? RANGE
      // Repeatable millimetre resolution and bounded range ripple.
      const noise = 0.0008 * Math.sin(i * 1.71 + this.time * 11) + this.hw.perturb(i, this.time)
      ranges[i] =
        ideal >= RANGE ? RANGE : Math.min(RANGE, Math.round((ideal + noise) * 1000) / 1000)
      if (ideal < RANGE) {
        sum += (ranges[i] - ideal) ** 2
        count++
      }
      const limit = Math.min(LOW_RANGE, ranges[i], ideal)
      const low =
        this.physics && this.jobs?.items.length ? this.physics.lowRay(this.truth, a, limit) : limit
      lower[i] = low < limit ? low : LOW_RANGE
    }
    this.hw.rms = Math.sqrt(sum / Math.max(1, count)) * 1000
    return { ranges, lower }
  }
  scanMap() {
    const { ranges, lower, mask } = this.measurements()
    const m = this.slam
    let changed
    try {
      changed = m.update(ranges, lower, mask)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      m.lost = true
    }
    if (m.lost) {
      if (this.run || this.mission) this.stop()
      this.path = []
      this.scan = []
      return this.log('扫描匹配不足，已锁定底盘。请重新定位')
    }
    this.p = m.pose
    this.scan = m.scan
    this.front = Math.max(0, ranges[0] - 0.3)
    this.back = Math.max(0, ranges[180] - 0.3)
    if (!changed) return
    const job = this.mission && this.mission === this.jobs
    if (this.run?.nav) {
      const field = m.field(job ? this.jobs.ignore : null)
      if (!field.validRoute(this.p, this.path)) {
        this.physics?.brake()
        this.left = this.right = 0
        m.replans++
        if (job) return this.jobs.obstructed()
        if (this.run.survey) return this.nextFrontier(true)
        this.replan()
        if (!this.path.length) return this.stop('路线被阻断，已停车，目标坐标保留')
        if (Number.isFinite(this.run.remain))
          return this.stop('路线变化，已停车重规划，分段行驶需重新授权')
        return this.log('雷达发现路线变化，已重新规划本次到点路线')
      }
    } else if (!this.run && !this.mission && !this.jobs?.busy && !this.jobs?.layout) {
      // Refresh a preview without ever converting a preview into a drive command.
      if (
        !this.path?.length ||
        !m.field().validRoute(this.p, this.path) ||
        (this.partial && m.known > this.previewCells + 180)
      )
        this.replan()
    }
  }
  locate(data) {
    if (
      !this.slam ||
      !this.sensor ||
      this.run ||
      this.mission ||
      (this.jobs?.busy && !(this.jobs.paused && this.slam.lost && data === undefined))
    )
      return this.log('请先停车，结束配送并检查雷达')
    let map = this.slam
    if (data !== undefined) {
      try {
        map = Slam.restore(data)
      } catch {
        return this.log('存档无效，已保留当前地图')
      }
    }
    const { ranges, lower, mask } = this.measurements()
    try {
      if (!map.locate(ranges, mask)) return this.log('匹配不足或有多个可能位置，未采用新定位')
      map.update(ranges, lower, mask)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      map.lost = true
      return this.log('测距数据无效，未采用新定位')
    }
    this.slam = map
    this.p = map.pose
    this.trail = [{ ...this.p }]
    this.scan = map.scan
    this.front = Math.max(0, ranges[0] - 0.3)
    this.back = Math.max(0, ranges[180] - 0.3)
    this.completed = false
    this.replan()
    return this.log('已重新定位 · 扫描匹配 ' + Math.round(map.quality * 100) + '% · 等待授权')
  }
  newMap() {
    if (!this.slam || this.slam.lost || !this.sensor || this.run || this.mission || this.jobs?.busy)
      return this.log('请先停车并检查机器人定位')
    this.slam = new Slam(this.p)
    this.trail = [{ ...this.p }]
    this.scanMap()
    this.replan()
    return this.log('已从当前位置重新建图 · 本地存档保留')
  }
  losePosition() {
    if (!this.slam || this.jobs?.busy) return this.log('请先进入自主建图并结束配送')
    this.stop()
    this.slam.lost = true
    this.scan = []
    this.path = []
    return this.log('模拟定位丢失，底盘已锁定。点「重新定位」恢复')
  }
  survey() {
    if (!this.slam) return this.log('请先选择自主建图模式')
    if (
      !this.ready ||
      this.run ||
      this.mission ||
      this.jobs?.busy ||
      this.arms.some(
        (a) => a.item !== 'none' || a.target !== a.angle || a.open !== a.gap || a.slide,
      )
    )
      return this.log('请先停车、解除故障并结束当前操作')
    this.completed = false
    this.slam.finished = false
    this.slam.stops = 0
    if (this.jobs) this.jobs.layout = false
    this.run = {
      name: '自主探索',
      nav: true,
      survey: true,
      visited: [],
      remain: Infinity,
      ttl: 180,
    }
    return this.nextFrontier(false)
  }
  nextFrontier(blocked) {
    const run = this.run
    const m = this.slam
    this.physics?.brake()
    this.left = this.right = 0
    if (!blocked) run.visited.push({ ...this.p })
    const field = m.field()
    if (field.clearance(this.p) < 0.495) return this.stop('周围净空不足，已停止探索')
    const limit = run.visited.length > 18
    const result = limit ? null : field.frontier(this.p, run.visited)
    if (!result?.path.length) {
      this.stop()
      m.finished = !limit
      this.replan()
      return this.log(
        (limit ? '达到探索点上限' : '可达区域探索完成') +
          ' · 已观测 ' +
          m.percent.toFixed(1) +
          '% · 已停车',
      )
    }
    m.stops = run.visited.length
    this.applyRoute(result)
    return this.log(
      (blocked ? '路线变化，重新规划' : '单次探索已授权') + ' · 第 ' + m.stops + ' 个观察点',
    )
  }
  applyRoute(result) {
    this.path = result.path
    this.blocked = result.blocked
    this.partial = !!result.partial
    this.previewCells = this.slam?.known
    this.revision++
  }

  sense() {
    if (!this.sensor || this.slam?.lost) return
    if (this.slam) return this.scanMap()
    const seen = new Set(),
      world = this.world,
      scan = []
    for (let j = 0; j < 360; j++) {
      const a = this.truth.a + (j * Math.PI) / 180,
        u = Math.cos(a),
        v = Math.sin(a)
      const r = this.physics?.ray(this.truth, a) ?? ray(this.truth, a, world)
      scan.push(r)
      if (r.hit?.dynamic) seen.add(r.hit)
      for (let d = 0; d < r.d - 0.025; d += 0.05)
        this.grid[index({ x: this.p.x + u * d, y: this.p.y + v * d })] = 1
      if (r.hit) this.grid[index({ x: r.x + u * 0.001, y: r.y + v * 0.001 })] = 2
    }
    this.scan = scan
    this.front = Math.max(0, scan[0].d - 0.3)
    this.back = Math.max(0, scan[180].d - 0.3)
    // Simulated cluster fitting returns the observed box dimensions. Retain occluded boxes.
    const old = this.known.length
    for (const x of seen) if (!this.known.includes(x)) this.known.push(x)
    if (old !== this.known.length) {
      this.stop()
      this.replan()
      this.log(
        this.path.length
          ? '雷达发现新障碍，已停车重规划，请重新授权'
          : '障碍封路，目标不可达，已停车',
      )
    }
  }
  replan() {
    if (this.slam?.lost) {
      this.partial = false
      this.path = []
      return
    }
    const field = this.boxes
    let result = this.planRoute ? this.planRoute(field) : plan(this.p, this.goal, field)
    if (this.slam && !result.path.length && field.clearance(this.goal, true) >= 0.5) {
      const visited = this.run?.visited || []
      if (visited.length < 16) result = field.frontier(this.p, visited, this.goal)
    }
    this.applyRoute(result)
  }
  setGoal(p) {
    this.completed = false
    this.stop()
    if (this.jobs && !this.jobs.busy) this.jobs.layout = false
    this.goal = { x: p.x, y: p.y }
    if (this.slam) this.slam.finished = false
    this.replan()
    return this.log(
      this.partial
        ? '目标已固定，先规划到可见区域边界'
        : this.path.length
          ? '目标已固定，路线已更新'
          : '目标不可达，请换一个位置',
    )
  }
  add(p) {
    const b = { x: p.x - 0.25, y: p.y - 0.25, w: 0.5, h: 0.5, z: 0.64, dynamic: true, name: '障碍' }
    if (this.jobs?.overlaps(p, 0.37)) return this.log('障碍物与物品或收货点重叠')
    if (
      clearance(p, this.world) < 0.36 ||
      rectDist(this.truth, b) < BODY + (this.slam ? 0.17 : 0.025)
    )
      return this.log('放置位置过近或重叠')
    const oldRevision = this.revision
    const previousLog = this.logs[0]
    this.extra.push(b)
    this.physics?.sync(this)
    this.physics?.world.step()
    this.sense()
    if (this.slam) {
      if (
        previousLog !== this.logs[0] &&
        (this.revision !== oldRevision || this.jobs?.paused || this.slam.lost || !this.run)
      )
        return this.logs[0].msg
      return this.log(
        this.slam.newReturns >= 3 ? '已测得新障碍，地图已更新' : '已放置障碍，雷达按视线更新',
      )
    }
    if (this.jobs?.paused && this.known.includes(b))
      return this.log('已识别障碍并停车，确认路线后说「继续配送」')
    return this.log(
      this.known.includes(b) ? '障碍已识别 · ' + this.status : '障碍在雷达盲区，等待观测',
    )
  }
  remove() {
    this.stop()
    this.extra = []
    this.known = []
    this.physics?.sync(this)
    this.grid.fill(0)
    if (this.slam) this.physics?.world.step()
    this.sense()
    this.replan()
    return this.log('已清空临时障碍，重新规划')
  }
  stop(msg) {
    this.motion?.halt()
    this.armGuard?.hold()
    this.mcu?.halt()
    this.hw.endTrial(this)
    this.physics?.brake()
    if (this.mission === this.jobs && this.jobs) this.jobs.interrupt()
    else if (this.mission && this.arms[1].item === 'none') this.physics.remove(1)
    this.mission = null
    const updatePreview = this.run && (!this.run.nav || this.run.survey)
    this.run = null
    if (updatePreview) this.replan()
    this.left = this.right = 0
    for (const a of this.arms) {
      a.target = a.angle
      a.open = a.gap
      a.extension = a.slide
    }
    if (msg) return this.log(msg)
  }
  emergency() {
    if (this.bench) this.contactor = false
    this.lock = true
    return this.stop('紧急停止，驱动锁定')
  }
  reset() {
    if (this.mcu?.faultBits || this.hw.fault || this.overload || !this.sensor || this.slam?.lost)
      return this.log('请先排除故障')
    if (this.armGuard && !this.armGuard.reset()) return this.log('防坠或电源联锁未就绪')
    this.stop()
    this.lock = false
    this.replan()
    return this.log('已复位，仍需新指令')
  }
  fault(key, value) {
    this.stop()
    this[key] = value
    if (this.sensor) this.sense()
    this.replan()
    return this.log(this.ready ? '故障清除，等待新指令' : this.status + '，驱动禁止')
  }
  drive(cmd) {
    if (this.jobs?.busy) {
      this.stop()
      return this.log('配送已暂停，请继续配送或取消任务')
    }
    if (!this.ready) return this.log('禁止运动 · ' + this.status)
    if (this.mission && !this.run) {
      this.stop()
      return this.log('已停止演示，请检查工位后再发令')
    }
    if (this.arms.some((a) => a.item !== 'none' || a.target !== a.angle || a.gap !== a.open))
      return this.log('请完成双臂操作并清空试块')
    this.stop()
    if (cmd === '授权行驶' || cmd === '授权到达') {
      if (this.jobs?.layout) return this.log('请先点地图设导航目标，或说配送口令')
      if (cmd === '授权到达' && !this.full) return this.log('单次到点实验未开启')
      this.replan()
      if (!this.path.length || this.length < 0.035) return this.log(this.status)
      this.run = {
        nav: true,
        name: cmd === '授权行驶' ? '分段行驶' : '单次到点',
        remain: cmd === '授权行驶' ? 0.6 : Infinity,
        ttl: cmd === '授权行驶' ? 12 : 180,
        visited: [{ ...this.p }],
      }
    } else {
      const pair = { 前进: [1, 0], 后退: [-1, 0], 左转: [0, 1], 右转: [0, -1] }[cmd]
      if (!pair) return this.log('未识别的动作')
      this.run = { v: pair[0], w: pair[1], ttl: pair[1] ? 0.7 : 1.2, name: '手动' + cmd }
    }
    return this.log(this.run.name + ' · 已授权')
  }
  arm(i, cmd) {
    this.completed = false
    if (!this.ready || this.run) return this.log('请先停车并排除故障')
    const a = this.arms[i]
    if (this.jobs?.busy) return this.log('配送期间请先停止任务')
    if (this.jobs?.items.length && cmd === '摆放试块')
      return this.log('请先清空配送场景，或使用配送指令')
    if (this.mission) return this.log('请先停止演示，再手动操作')
    if (cmd === '摆放试块') {
      if (a.angle > 1 || a.gap < 0.95 || a.target !== 0 || a.open !== 1)
        return this.log('请先放下手臂并张开夹爪')
      if (a.item !== 'none') return this.log('请先清空试块')
      this.physics?.place(this.p, i)
      a.item = 'table'
    } else if (cmd === '清空试块') {
      if (a.item === 'held') return this.log('请先放下并松开试块')
      this.physics?.remove(i)
      a.item = 'none'
    } else if (cmd === '抬起' || cmd === '放下') {
      if (cmd === '抬起' && a.item === 'table') return this.log('请先闭合并夹住试块')
      a.target = cmd === '抬起' ? mech.lift : 0
    } else if (cmd === '张开' || cmd === '闭合') {
      if (cmd === '张开' && a.item === 'held' && a.angle > 1) return this.log('防掉落，请先放下')
      a.open = cmd === '张开' ? 1 : 0
    } else return this.log('未知机械臂动作')
    return this.log((i ? '右' : '左') + '臂 · ' + cmd)
  }
  head(p, t) {
    if (!this.ready || this.jobs?.busy) return this.log('云台已锁定')
    this.pan = clamp(p, -mech.pan, mech.pan)
    this.tilt = clamp(t, -mech.down, mech.up)
    return this.log('云台 ' + this.pan + '° / ' + this.tilt + '°')
  }
  visible() {
    return objects.filter((o) => {
      const a = Math.atan2(o.y - this.p.y, o.x - this.p.x),
        d = dist(o, this.p)
      if (
        Math.abs(wrap(a - this.p.a - (this.pan * Math.PI) / 180)) > 0.59 ||
        Math.abs(Math.atan2(o.z - mech.headY, d) - (this.tilt * Math.PI) / 180) > 0.32
      )
        return false
      return !this.world.some((b) => {
        const r = ray(this.p, a, [b])
        return r.hit && r.d < d && b.z > mech.headY + ((o.z - mech.headY) * r.d) / d
      })
    })
  }
  command(raw, inspect) {
    let q = raw.replace(/[。！？?!，,\s]/g, '').replace(/^小砾|^小力|^小丽/, '')
    if (!q) return this.log('我在，请说指令')
    if (['急停', '紧急停止'].includes(q)) return this.emergency()
    if (['停', '停车', '停止'].includes(q)) return this.stop('已停车，授权取消')
    if (
      [
        '授权探索',
        '开始探索',
        '探索房间',
        '开始建图',
        '授权建图',
        '请开始探索',
        '请探索房间',
      ].includes(q)
    )
      return this.survey()
    if (q === '重新定位') return this.locate()
    if (q === '停止探索') return this.stop('已停止探索，授权取消')
    if (['前进', '后退', '左转', '右转', '授权行驶', '授权到达'].includes(q)) return this.drive(q)
    if (['规划', '规划路线', '路线规划', '重新规划'].includes(q)) return this.setGoal(this.goal)
    if (this.motion && /^(前进|后退|左转|右转)\d/.test(q)) return this.motion.command(this, q)
    if (this.jobs) {
      const result = this.jobs.command(q)
      if (result) return result
    }
    const m = q.match(/^(抬起|放下|张开|闭合)(左|右)(臂|手|机械手|夹爪)$/)
    if (m) return this.arm(+(m[2] === '右'), m[1])
    if (q === '向左看' || q === '向右看' || q === '回正')
      return this.head(q === '回正' ? 0 : this.pan + (q === '向左看' ? 25 : -25), 0)
    if (/看到|颜色|面前|有什么|杯子|场景/.test(q)) {
      const names = inspect ? inspect() : this.visible().map((o) => o.color + o.name)
      return this.log(names.length ? '视野中有' + names.join('、') : '当前视野没有识别到已知物品')
    }
    return this.log('未匹配本地口令，未执行动作')
  }
  step(dt) {
    const previous = this.physics
      ? this.arms.map((a) => ({ angle: a.angle, gap: a.gap, slide: a.slide }))
      : null
    if (this.mcu && (Math.abs(dt - 0.02) > 1e-9 || !this.physics))
      throw Error('虚拟单片机需要 20 ms 物理步长')
    this.control(dt)
    this.mcu?.cycle(this)
    if (this.physics) {
      this.physics.advance(this, previous)
      if (this.motion && (this.run || this.mission)) this.motion.logRoom(this)
      this.mission?.update(this, dt)
    }
    this.hw.tick(this, dt, previous)
  }
  control(dt) {
    this.time += dt
    if (this.time >= this.nextScan) {
      this.nextScan = this.time + 0.1
      this.sense()
    }
    if (!this.ready) return
    const move = (x, y, s) => x + clamp(y - x, -s, s)
    if (this.chassis?.guard && !this.armGuard) this.armGuard = new this.chassis.guard()
    const permits = this.armGuard?.step(this.arms,dt)
    if (this.armGuard?.fault) {
      this.lock=true
      return this.stop('联锁停车 · '+this.armGuard.fault)
    }
    for (const [i,a] of this.arms.entries()) {
      if (this.mcu) continue
      if (!permits || permits[i]===1) a.angle = move(a.angle, a.target, dt * (this.chassis?.shoulderRate ?? 65))
      a.gap = move(a.gap, a.open, dt * (this.chassis?.jawRate ?? 1.8))
      if (!permits || permits[i]===2) a.slide = move(a.slide, a.extension, dt * (this.chassis?.wristSpeed ?? 0.21))
      if (this.physics) continue
      if (a.item === 'table' && a.angle <= 1 && a.gap <= 0.2 && a.open === 0) a.item = 'held'
      if (a.item === 'held' && a.gap > 0.45) a.item = 'table'
    }
    const r = this.run
    if (!r) return
    if ((r.ttl -= dt) < -1e-8) {
      this.stop('本次动作结束')
      this.replan()
      return
    }
    if (this.yielding) {
      this.left = this.right = 0
      this.physics?.brake()
      return
    }
    let v = r.v * this.speed,
      w = r.w * 1.12
    if (r.precise) {
      const u = r.precise.next(this.motion)
      if (u.done) {
        this.stop('精准动作完成，授权结束')
        this.replan()
        return
      }
      v = u.v
      w = u.w
    } else if (r.nav) {
      const to = this.path[1],
        d = dist(this.p, to)
      const docking = !!this.mission && this.path.length === 2
      if (
        d <
        (docking
          ? 0.0018
          : this.motion && this.path.length === 2 && !this.partial && !r.survey
            ? 0.008
            : 0.025)
      ) {
        if (this.path.length === 2) {
          if (docking) {
            this.run = null
            this.left = this.right = 0
            this.physics.brake()
            if (this.mission.arrive) this.mission.arrive()
            else this.mission.phase = '对准夹爪'
            return
          }
          if (r.survey) return this.nextFrontier(false)
          if (this.slam && this.partial) {
            this.physics?.brake()
            this.left = this.right = 0
            r.visited.push({ ...this.p })
            this.replan()
            if (!this.path.length) return this.stop('在可达区域内无法接近目标，已停车')
            return
          }
          this.stop('已到达目标，授权结束')
          this.replan()
          return
        }
        this.path.shift()
        this.path[0] = { ...this.p }
        return
      }
      if (r.remain < 0.001) {
        this.stop('本段完成，继续需重新授权')
        this.replan()
        return
      }
      const err = wrap(Math.atan2(to.y - this.p.y, to.x - this.p.x) - this.p.a)
      w = clamp(4 * err, -1.65, 1.65)
      if (this.jobs?.carrying) w = clamp(w, -0.9, 0.9)
      v = Math.abs(err) > 0.04 ? 0 : Math.min(this.speed, d / dt, r.remain / dt)
      if (this.jobs?.carrying) v = Math.min(v, 0.25)
      if (this.physics)
        v = Math.min(
          v,
          Math.sqrt(3.4 * d),
          Math.sqrt(2.6 * r.remain),
          16 * r.remain,
          docking ? 3.5 * d : Infinity,
        )
    }
    if (v) {
      const range = v > 0 ? this.front : this.back
      if (range < 0.16) {
        this.stop('测距过近，保护停车')
        this.replan()
        return
      }
      v *= clamp((range - 0.15) / 0.48, 0.18, 1)
    }
    const l = v - (w * TRACK) / 2,
      h = v + (w * TRACK) / 2
    const next = integrate(this.p, l, h, dt)
    if (v && this.jobs?.unsafe(next)) return this.stop('靠近地面物品，保护停车')
    const rangeAt = (p) =>
      this.slam ? this.slam.field(this.jobs?.ignore).clearance(p, true) : clearance(p, this.world)
    if (v && rangeAt(next) < BODY + 0.045 && rangeAt(next) <= rangeAt(this.p)) {
      this.stop('车身安全区触发停车')
      this.replan()
      return
    }
    this.left = l
    this.right = h
    if (this.physics) return
    const gl = l * (1 - this.hw.config.left / 100),
      gr = h * (1 - this.hw.config.right / 100)
    this.hw.travel(gl * dt, gr * dt, l * dt, h * dt)
    this.truth = integrate(this.truth, gl, gr, dt)
    this.p = this.slam ? this.slam.predict(l * dt, h * dt) : { ...this.truth }
    if (r.nav) r.remain -= Math.abs(v) * dt
    if (dist(this.p, this.trail.at(-1)) > 0.045) this.trail.push({ ...this.p })
  }
}
