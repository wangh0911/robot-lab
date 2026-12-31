import { House, stations, dock } from './world34.mjs'
import { plan, dist, clearance } from './sim.mjs'

import { matchCloud } from './sight33.mjs'
import { solve } from './pick33.mjs'
import { fuse33 } from './sight33.mjs'
import { capture, expected, evidence } from './sense34.mjs'
import { gripper } from './physics.mjs'
const check = (v, msg) => {
  if (!v) throw Error(msg)
}
const pre = (s) => ({ x: s.x - 0.8, y: s.y - 0.218 })

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export class Mission extends House {
  constructor(kind = 'chain', n = 2) {
    super(kind, n)
    this.ledger = []
    this.routes = []
    this.tests = []
    this.jobs = 0
    this.cursor = 0
    this.moved = 0
    this.drops = 0
    this.recovered = 0
    this.stats = {
      distance: 0,
      verify: 0,
      aux: 0,
      maxMask: 0,
      slip: 0,
      seconds: 0,
      chargeWh: 0,
      tries: 0,
      loss: 0,
      physicalSteps: 0,
    }
    this.signals = []
    this.picking = false
    this.haul = false
    this.leg = []
    this.step = -1
    this.occupied = new Set(this.orders.map((o) => o[1]).filter((k) => k !== 'D'))
    if (kind === 'block') this.occupied.add('P')
    if (kind === 'full') this.occupied.add('F')
    this.nextGoal = null
    this.resetHand()
    this.phase(-1, '等待本次任务授权')
  }
  resetHand() {
    this.grasping = this.probing = this.lifting = this.haul = this.picking = this.releasing = false
    this.held = this.hand = this.material = this.scale = this.trial = this.rise = this.target = null
    this.samples = []
    this.monitor = null
  }
  phase(step, text) {
    super.phase(step, text)
    if (this.events.length > 160) this.events.shift()
    if (this.history.length > 24) this.history.splice(0, this.history.length - 24)
  }
  tick() {
    if (!this.task || this.result || this.paused) return
    try {
      check(this.time - (this.stationaryTime || 0) < 220 * (this.orders.length + 2), '任务超时')
      const x = this.p.x,
        y = this.p.y,
        a = this.p.a
      if (this.task.next().done) {
        this.task = null
        return
      }
      this.advance()
      const s = this.stats
      s.physicalSteps++
      s.seconds = this.time
      const d = Math.hypot(this.p.x - x, this.p.y - y),
        turn = Math.abs(wrap(this.p.a - a))
      s.distance += d
      s.chargeWh += ((this.lifting ? 32 : 24) * 0.005 + d * 72 + turn * 7) / 3600
      if (this.grasping) {
        check(
          this.items.every((t) => !t.contacts || t === this.held),
          '非目标物品接触',
        )
        if (this.lifting && !this.releasing) {
          const t = this.held,
            u = t.body.translation(),
            v = gripper(this.p, this.arm, this.arms[this.arm].angle, 0, this.arms[this.arm].slide).pos
          const slip = Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z)
          if (!this.falling) s.slip = Math.max(s.slip, slip)
          if (t.contacts !== 2 || slip > 0.006) {
            if (!this.haul) throw Error('试抬或后撤失持')
            this.lostAt = expected(this)
            this.lifting = false
            t.body.resetForces(true)
            this.monitor = 'loss'
            s.loss++
            check(this.falling || this.approaching, '异常失持 · 未知落区停止待援')
          }
        }
      } else if (!this.probing)
        check(
          this.items.every((t) => !t.contacts),
          '接近干涉',
        )
    } catch (e) {
      this.stop(e.message)
    }
  }
  snap(aux = false, at = null) {
    if (!this.poseMask) return super.snap()
    if (this.picking && this.target) {
      const g = this.target
      for (const alt of [this.preferAux, !this.preferAux]) {
        capture(this, alt, g)
        const ok = evidence(this, g, g.color)
        if (ok) return [{ ...ok, kind: g.kind, valid: true }]
      }
      return []
    }
    return capture(this, aux, at)
  }
  get active() {
    return !!this.task && !this.result
  }
  *nav(goal, a = 0) {
    const boxes = this.world.concat(this.props)
    for (const key of this.occupied) {
      const s = this.places[key]
      boxes.push({ x: s.x - 0.06, y: s.y - 0.06, w: 0.12, h: 0.12 })
    }
    const route = plan(this.p, goal, boxes).path
    check(route.length > 0, '地图无可行路线，停止任务')
    this.leg = route
    this.nextGoal = goal
    this.routes.push({ at: this.time, load: !!this.lifting, path: route.map((p) => [p.x, p.y]) })
    for (let i = 1; i < route.length; i++) {
      const p = route[i],
        dx = p.x - this.p.x,
        dy = p.y - this.p.y
      if (Math.hypot(dx, dy) > 0.0001) {
        yield* this.turn(Math.atan2(dy, dx))
        yield* this.drive(Math.hypot(dx, dy), this.lifting ? 0.265 : 0.33)
      }
      this.leg = route.slice(i)
    }
    yield* this.turn(a)
    this.leg = []
    this.nextGoal = null
  }
  *measure(s, color, allowAbove = false) {
    this.aim({ ...s, top: s.h + 0.1 })
    const list = []
    for (let i = 0; i < 3; i++) {
      yield* this.wait(0.105)
      const hits = this.snap().filter((o) => o.color === color && dist(o, s) < 0.085)
      check(hits.length === 1, '工位目标缺失或不唯一')
      list.push(hits[0])
    }
    const g = fuse33(list)
    check(g, '三帧深度不一致，停止取物')
    check(allowAbove || !g.above.length, '物品上方仍有载荷')
    this.record('工位复测')
    return g
  }
  *review(label, at, after = false) {
    this.aim(at)
    let pass
    const before = []
    for (const aux of [false, true]) {
      const observations = []
      for (let i = 0; i < 2; i++) {
        yield* this.wait(0.065)
        capture(this, aux, at)

        const hit = evidence(this, at, at.color)
        const mask = this.frame.masked / (640 * 400)
        this.stats.maxMask = Math.max(this.stats.maxMask, mask)
        const ok =
          !!hit &&
          (!after
            ? dist(hit, at) < 0.012 && hit.valid && hit.kind === at.kind
            : hit.pixels >= 360 && dist(hit, at) < 0.034 && Math.abs(hit.top - at.top) < 0.013)
        this.onFrame?.(label, at, after, hit, ok)
        observations.push(ok)
        before.push({ aux, ok, mask, pixels: hit?.pixels || 0, color: hit?.color })
        if (!ok) break
      }
      if (observations.length === 2 && observations.every(Boolean)) {
        this.preferAux = aux
        pass = true
        if (aux) this.stats.aux++
        break
      }
    }
    this.tests.push({ label, color: at.color, at: this.time, pass: !!pass, frames: before })
    if (!pass) return false
    this.record(label)
    if (after && this.remote) {
      check(++this.calls <= 6, '已达 6 帧联网授权上限')
      this.phase(4, '制动 · 等待联网身份复核')
      const controller = (this.abort = new AbortController()),
        id = ++this.epoch
      const stamp = performance.now(),
        hits = this.hits,
        f = this.frame
      const query = at.color + '色' + at.kind
      let answer, failed
      this.pending = Promise.resolve(this.remote(f, query, controller.signal)).then(
        (res) => {
          if (this.epoch === id) answer = res
        },
        () => {
          if (this.epoch === id) failed = true
        },
      )
      while (!answer && !failed) {
        check(performance.now() - stamp < 25000, '联网超时，停止配送')
        yield
      }
      this.pending = null
      check(!failed && performance.now() - stamp < 25000, '联网复核失败，停止配送')
      const chosen = matchCloud(answer, hits)
      check(chosen && chosen.color === at.color && dist(chosen, at) < 0.034, '联网目标不匹配')
      capture(this, this.preferAux, at)
      const fresh = evidence(this, at, at.color)
      check(
        fresh && dist(chosen, fresh) < 0.005 && Math.abs(chosen.top - fresh.top) < 0.005,
        '等待期间目标变化',
      )
      this.signals.push({ name: '联网复核', at: this.time, color: at.color })
    }
    if (after) this.stats.verify++
    return true
  }
  *take(s, color) {
    this.resetHand()
    this.phase(2, '复测' + color + '色目标 · 计算腕部高度')
    const target = (this.target = yield* this.measure(s, color))
    this.checkCategory?.(target)
    const path = (this.path = solve(target, this.sideApproach || false)),
      a = this.arms[this.arm]
    if (this.arm === 1 && !this.sideApproach) {
      path.arm = 1
      path.y += 0.436
      path.pre.y = path.y
    }
    this.objectHeight = target.top - target.bottom
    // Straight final approach from the local staging lane. Resolve small lateral errors first.
    if (this.sideApproach) yield* this.go(path.pre, path.a)
    else if (Math.abs(path.y - this.p.y) > 0.001) yield* this.go(path.pre, 0)
    if (path.angle) yield* this.joint(a, path.angle, 0)
    yield* this.drive(this.sideApproach ? this.sideApproach * (path.y - this.p.y) : path.x - this.p.x, 0.15)
    check(yield* this.review('下探前', target), '近距视角均不足，拒绝下探')
    this.picking = true
    yield* super.pick(a, path)
    this.picking = false
    check(this.result === 'ok', '夹持流程未完成')
    this.result = null
    this.haul = true
    this.phase(4, '夹后复核 · 对照颜色、深度与夹爪位置')
    if (this.mode === 'wrong') this.held.m.material.color.set(0xe44a45)
    const at = { ...expected(this), color, kind: target.kind }
    let ok = yield* this.review('夹后复核', at, true)
    if (!ok) {
      this.phase(4, '证据不足 · 停车复核')
      yield* this.wait(0.35)
      ok = yield* this.review('夹后重拍', at, true)
    }
    check(ok, '夹后身份无法确认，锁定并禁止配送')
    this.phase(4, '夹后复核通过 · ' + (this.preferAux ? '辅助相机' : '头部相机'))
    yield* this.wait(0.4)
  }
  *release(to, color, reason) {
    const a = this.arms[this.arm],
      t = this.held
    this.phase(5, reason + ' · 低速寻找支承')
    // Approach the floor under feedback; never open the jaws until supported.
    const goal = 0.247 - this.objectHeight / 2 - to.h
    check(goal > 0 && goal < 0.217, '放置平台高度不匹配')
    for (const _ of this.joint(a, 0, Math.min(0.218, goal + 0.003), 0.055)) {
      if (t.supported) break
      yield
    }
    check(t.supported, '未触及交付面，保持夹持')
    this.releasing = true
    this.lifting = false
    t.body.resetForces(true)
    const gap = a.gap
    yield* this.move(0.45, (f) => (a.gap = gap + (1 - gap) * f))
    yield* this.wait(0.25)
    check(!t.contacts && t.supported, '物品释放异常')
    this.grasping = this.probing = this.haul = false
    yield* this.joint(a, 0, 0)
    yield* this.drive(-0.45, 0.19)
    const g = yield* this.measure(to, color)
    const error = dist(g, to)
    check(error < 0.016 && Math.abs(g.bottom - to.h) < 0.008, '放置后位置复核失败')
    const p = t.body.translation()
    this.ledger.push({
      uid: t.uid,
      body: this.items.indexOf(t),
      color,
      observed: g.color,
      from: this.from,
      to: to.name,
      actual: t.color,
      at: this.time,
      reason,
      error: 1000 * dist(to, { x: p.x, y: -p.z }),
      visual: 1000 * error,
      trial: this.trial * 1000,
      height: this.target.bottom * 1000,
      grams: this.scale.estimate,
    })
    this.resetHand()
  }
  *drop() {
    const a = this.arms[this.arm],
      t = this.held
    this.phase(4, '失持注入 · 指距意外张开')
    this.falling = true
    const gap = a.gap
    yield* this.move(0.12, (f) => (a.gap = gap + (1 - gap) * f))
    yield* this.recover()
  }
  *recover() {
    const a = this.arms[this.arm],
      t = this.held
    check(this.monitor === 'loss', '未检测到物品脱离')
    this.signals.push({ name: '失持制动', at: this.time, uid: t.uid, last: this.lostAt })
    const gap = a.gap
    if (gap < 1) yield* this.move(0.14, (f) => (a.gap = gap + (1 - gap) * f))
    this.phase(4, '检测失持 · 制动并等待物品静止')
    this.drops++
    this.falling = false
    yield* this.wait(0.88)
    check(this.drops <= 1, '再次失持，禁止自动重试')
    check(t.supported && !t.contacts, '落物未稳定')
    const at = { ...this.lostAt, h: 0 },
      color = this.target.color
    this.resetHand()
    yield* this.joint(a, 0, 0)
    yield* this.drive(-0.45, 0.15)
    this.phase(2, '从最后接触点重新搜索 · 限一次')
    const g = yield* this.measure(at, color)
    check(g.bottom < 0.005 && dist(g, at) < 0.07, '落点或支承不安全')
    yield* this.take({ ...g, h: 0 }, color)
    check(t === this.held, '拾回对象不一致')
    this.signals.push({ name: '拾回确认', at: this.time, uid: t.uid })
    this.recovered++
  }
  *transfer(from, to, color, temp = false) {
    const s = this.places[from],
      z = this.places[to]
    this.from = s.name
    check(!this.occupied.has(to), '放置点已占用')
    check(plan(pre(s), pre(z), this.world.concat(this.props)).path.length, '地图无可行路线，停止任务')
    this.phase(1, '接近' + s.name + ' · ' + color + '色物品')
    yield* this.nav(pre(s))
    yield* this.take(s, color)
    if (!temp || from !== 'A') this.occupied.delete(from)
    if (!temp && ['drop', 'again'].includes(this.mode)) {
      yield* this.drop()
      if (this.mode === 'again') yield* this.drop()
    }
    this.phase(5, (temp ? '搬至' : '配送至') + z.name)
    const a = this.arms[this.arm]
    yield* this.joint(a, 0, 0.115, 0.055)
    yield* this.nav(pre(z))
    this.aim({ ...z, top: 0.07 })
    check(!this.snap().some((o) => dist(o, z) < 0.145), '放置区被占用')
    this.approaching = true
    for (const _ of this.drive(0.45, 0.16)) {
      if (
        (this.mode === 'transit' ||
          (this.mode === 'soak' && this.cursor === Math.ceil(this.orders.length * 0.4))) &&
        !this.drops &&
        this.p.x > z.x - 0.61
      ) {
        this.falling = true
        a.gap = Math.min(1, a.gap + 0.025)
      }
      yield
      if (this.monitor === 'loss') break
    }
    this.approaching = false
    if (this.monitor === 'loss') {
      yield* this.recover()
      yield* this.joint(a, 0, 0.115, 0.055)
      yield* this.nav(pre(z))
      yield* this.drive(0.45, 0.16)
    }
    yield* this.release(z, color, temp ? '临时安放' : '交付')
    this.occupied.add(to)
    if (temp) this.moved++
    else this.jobs++
  }
  *run() {
    for (const [color, start, end] of this.orders) {
      const s = this.places[start]
      this.cursor++
      this.phase(0, '前往' + s.name + ' · 第 ' + this.cursor + ' 件')
      yield* this.nav(pre(this.occupied.has('P') ? stations.P : s))
      this.phase(1, '检查前排通道和堆叠关系')
      this.aim({ ...s, top: s.h + 0.1 })
      for (let attempt = 0; attempt < 3; attempt++) {
        this.cameraOut =
          this.mode === 'black' ||
          ((this.mode === 'retry' ||
            (this.mode === 'soak' && [1, Math.ceil(this.orders.length * 0.8)].includes(this.cursor))) &&
            attempt === 0)
        this.snap()
        const valid = this.frame.depth.some(Number.isFinite)
        if (valid) break
        this.signals.push({ name: '深度中断', at: this.time })
        check(attempt < 2, '相机持续中断，取消抓取')
        this.phase(1, '深度中断 · 制动等待重新采集')
        yield* this.wait(0.8)
        this.stats.tries++
      }
      const front = this.hits.filter(
        (o) => o.x < s.x - 0.12 && o.x > s.x - 0.34 && Math.abs(o.y - s.y) < 0.085,
      )
      if (front.length) {
        check(
          front.length === 1 && dist(front[0], stations.P) < 0.035 && start === 'A',
          '前排遮挡物超出搬移区',
        )
        this.phase(1, '前排通道受阻 · 搬开' + front[0].name)
        yield* this.transfer('P', 'F', front[0].color, true)
        yield* this.nav(pre(s))
      }
      const g = yield* this.measure(s, color, true)
      if (g.above.length) {
        const top = this.hits.filter((o) => o.below.includes(g.name) && !o.above.length && dist(o, g) < 0.018)
        check(top.length === 1, '上层支承关系不明确')
        this.phase(1, '发现上层' + top[0].name + ' · 先移到临时区')
        yield* this.transfer(start, 'F', top[0].color, true)
      }
      yield* this.transfer(start, end, color)
      this.phase(5, '已验收 ' + this.jobs + ' / ' + this.orders.length)
      yield* this.wait(0.4)
    }
    this.phase(5, '任务结束 · 返回客厅起点')
    yield* this.nav(dock)
    this.phase(6, '全部交付 · 已返回客厅')
    this.result = 'ok'
  }
}
