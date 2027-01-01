import { Duty } from './mission37.mjs'
import { literal } from './plan38.mjs'
import { Grid38, scan, locate38, back38, detectFloor } from './mapping38.mjs'
import { guard } from './drive35.mjs'
import { dist, plan, clearance } from './sim.mjs'
import { rooms, room } from './home35.mjs'
import { dock } from './world34.mjs'
import { capture, evidence } from './sense34.mjs'
import { ID, see } from './station36.mjs'
import { link } from './open32.mjs'
import { choose } from './sight33.mjs'
import { follow, installBadges } from './follow38.mjs'
export class Service38 extends Duty {
  constructor(spec, remote = null) {
    super(spec)
    this.grid = new Grid38()
    this.answers = []
    this.finished = []
    this.cloudLog = []
    this.focus = 0
    this.provider = remote
    this.spec.responses ??= []
    this.reconstruct = false

    if (this.cfg.badges) installBadges(this)
    if (this.cfg.table) {
      const b = { x: 2.51, y: 0.948, w: 0.18, h: 0.294, z: 0.23, name: '桌面连接段' }
      this.props.push(b)
      this.addBlock(b)
    }
    scan(this)
  }
  get guide() {
    return this.lockedGuide ?? { x: 1.61, y: 1.57, a: 0 }
  }
  *locate(record) {
    yield* locate38(this, record)
  }
  *back() {
    yield* back38(this)
  }
  checkLane() {
    const q = this.guide
    for (let t = 0.02; t < 0.52; t += 0.04) {
      const p = { x: q.x - t * Math.cos(q.a), y: q.y - t * Math.sin(q.a) }
      guard(
        clearance(p, [...this.cfg.furniture, ...this.props, ...this.newWalls]) > 0.38,
        '对接通道无安全净空',
      )
    }
    this.aim({ x: q.x - 0.65 * Math.cos(q.a), y: q.y - 0.65 * Math.sin(q.a), top: 0.08 })
    guard(!this.snap().some((g) => g.valid && dist(g, q) < 0.68), '对接通道被物品占用')
    guard(see(this)?.code === ID, '对接前编码失效')
  }
  advance() {
    super.advance()
    if (this.floorBlocks && this.drive35.steps % 40 === 0) this.refreshFloor()
    if (
      !this.exploring &&
      this.grid &&
      this.drive35.steps % 40 === 0 &&
      dist(this.drive35.pose, this.grid.poses.at(-1)) > 0.28
    )
      scan(this)
  }
  costMap() {
    const base = super.costMap()
    if (!this.floorBlocks) return base
    return [...base, ...this.floorBlocks]
  }
  refreshFloor() {
    for (const b of detectFloor(this)) {
      if (!this.floorBlocks.some((x) => dist(x, b) < 0.134)) {
        this.floorBlocks.push(b)
        this.grid.low = this.floorBlocks
        if (this.cruising) this.changed = true
      }
    }
  }
  *find(query) {
    this.floorBlocks = []
    this.refreshFloor()
    try {
      return yield* super.find(query)
    } finally {
      this.floorBlocks = null
    }
  }
  *survey() {
    const points = [...this.cfg.points, ...this.cfg.points.map((p) => ({ ...p, x: p.x + 1.08 }))]
    while (points.length) {
      const p = this.drive35.pose
      points.sort((a, b) => dist(a, p) - dist(b, p))
      const q = points.shift()
      if (!plan(p, q, this.costMap()).path.length) continue
      this.phase(1, '激光建图 · ' + room(q))
      yield* this.nav(q)
      this.grid.unknown.push(...scan(this, true))
    }
    const coverage = this.grid.render().coverage
    guard(coverage > 70, '地图覆盖不足，保留未探索区域')
    this.note('MAP', '完成分区扫描 · ' + coverage.toFixed(1) + '%')
  }
  *tidy() {
    yield* this.nav({ x: 1.61, y: 1.095 })
    this.aim({ x: 2.6, y: 1.095, top: 0.31 })
    yield* this.wait(0.16)
    const items = this.snap().filter((g) => g.valid && g.bottom > 0.19 && g.bottom < 0.26)
    guard(items.length === 2 && new Set(items.map((g) => g.kind)).size === 2, '桌面物品未完整辨认，拒绝盲取')
    const orders = items
      .map((g) => ({ query: g.name, to: g.kind === '圆罐' ? 1 : 3, arm: '自动' }))
      .sort((a, b) => b.to - a.to)
    for (const o of orders) this.note('SORT', o.query + ' → ' + rooms[o.to] + '收纳区')
    for (const g of items) this.remember(g.name, g)
    yield* this.processOrders(orders)
  }
  *cloud(frame, hits, q, near = false) {
    const index = this.calls++
    guard(index < 12, '本次视觉请求已达 12 帧')
    const responses = this.spec.responses
    let response = responses[index]
    this.phase(1, '停车 · 等待视觉模型')
    if (!response) {
      guard(!this.reconstruct, '恢复时缺少已核验的视觉响应')
      const abort = (this.abort = new AbortController())
      this.resumeCloud = false
      const handle = Promise.resolve().then(() => this.provider(frame, q, abort.signal))
      let timer
      const timeout = new Promise((_, reject) => (timer = setTimeout(() => reject(Error('timeout')), 20000)))
      const cancelled = new Promise((_, reject) =>
        abort.signal.addEventListener('abort', () => reject(Error('cancel')), { once: true }),
      )
      this.pending = Promise.race([handle, timeout, cancelled])
        .then(
          (data) => ({ data }),
          () => ({ offline: true }),
        )
        .then((result) => {
          clearTimeout(timer)
          if (!abort.signal.aborted) {
            responses[index] = result
            this.resumeCloud = true
          }
        })
      yield
      response = responses[index]
      this.pending = null
      this.resumeCloud = false
      abort.abort()
    } else yield
    guard(response, '视觉响应失效')
    let g
    if (response.offline) {
      this.cloudLog.push({ q, near, status: '断网 · 本地复核' })
      try {
        g = choose(hits, q)
      } catch {
        throw Error('断网且无法在本地确认目标')
      }
    } else {
      this.cloudLog.push({ q, near, status: '模型返回 · 比对深度' })
      g = link(response.data, hits, near)
      if (g && /[红橙蓝绿青紫]色/.test(q)) guard(q.includes(g.color + '色'), '云端与本地颜色冲突')
      if (g) {
        let local
        try {
          local = choose(hits, q)
        } catch (e) {
          if (!e.message.includes('离线无法')) throw e
          local = g
        }
        guard(local === g, '云端与本地类别冲突')
      }
    }
    if (g) {
      guard(g.valid && !g.clipped, '深度轮廓未闭合')
      capture(this, frame.aux, g)
      guard(evidence(this, g, g.color), '等待期间目标已改变')
    }
    return g
  }
  *perform(step) {
    if (step.kind === 'map') {
      yield* this.survey()
      return
    }
    if (step.kind === 'dock') {
      yield* this.refuel('用户授权寻桩')
      return
    }
    if (step.kind === 'home') {
      yield* this.nav(dock)
      return
    }
    if (step.kind === 'follow') {
      yield* follow(this)
      return
    }
    if (step.kind === 'tidy') {
      yield* this.tidy()
      return
    }
    const q = step.kind === 'tray' ? '蓝色方盒' : literal(step.query, this.spec.alias)
    const order = { ...step, query: q }
    if (this.spec.cloud && step.kind !== 'tray') {
      guard(this.provider, '未连接视觉服务')
      this.remote = this.provider
    }
    try {
      if (step.kind === 'find') {
        const { target: g } = yield* this.find(q)
        const answer = { query: step.query, room: room(g), x: g.x, y: g.y, kind: g.kind, color: g.color }
        this.answers.push(answer)
        this.note('FIND', step.query + ' 位于' + room(g))
      } else yield* this.processOrders([order])
    } finally {
      this.remote = null
    }
  }
  *run() {
    this.dockState = '作业'
    for (const [i, step] of this.spec.steps.entries()) {
      this.focus = i
      this.phase(0, '步骤 ' + (i + 1) + ' · ' + step.title)
      if (['map', 'dock'].includes(step.kind)) {
        this.floorBlocks = this.grid.low || []
        this.refreshFloor()
      }
      yield* this.perform(step)
      this.floorBlocks = null
      this.finished.push({ title: step.title, time: this.time })
    }
    this.dockState = '完成'
    this.phase(6, '本次家庭任务已完成')
    this.result = 'ok'
  }
  summary() {
    return {
      map: this.grid.render(),
      answers: this.answers,
      focus: this.focus,
      finished: this.finished,
      hits: this.memoryHits,
      invalid: this.invalidated,
      owner: this.tracking,
      guide: this.lockedGuide,
      cloud: this.cloudLog,
      dual: this.dual,
      charges: this.cycles.filter((c) => c.resumed).length,
      steps: this.spec.steps,
    }
  }
}
