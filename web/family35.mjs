import { Mission } from './mission34.mjs'
import { dock } from './world34.mjs'
import { capture, evidence, mesh } from './sense34.mjs'
import { dist, plan, clearance } from './sim.mjs'
import { choose } from './sight33.mjs'
import { link, order31 } from './open32.mjs'
import { Drive, actorsAt, navigate, wrap, guard, rect, dt } from './drive35.mjs'
import { rooms, room, names, scenario, install, validate } from './home35.mjs'
import { gripper } from './physics.mjs'
const copy = (p) => ({ x: p.x, y: p.y, a: p.a })
const pre = (p, i) => ({ x: p.x - 0.8, y: p.y + (i ? 0.218 : -0.218) })
export function orders(text) {
  const parts = text
    .trim()
    .replace(/[。！]$/, '')
    .split(/(?:[，,；;]\s*(?:然后|再)?|然后|再把)/)
    .filter(Boolean)
  if (/^小[砾丽力]$/.test(parts[0])) parts.shift()
  guard(parts.length && parts.length <= 6, '请输入一至六项取送任务')
  return parts.map((s) => {
    const o = order31(s)
    guard(o, '示例：把蓝色方盒送到书房')
    return { query: o.query, to: rooms.indexOf(o.name), arm: '自动' }
  })
}
export class Family extends Mission {
  constructor(config = scenario(), record = true) {
    validate(config)
    super('patrol', 1)
    const c = (this.cfg = structuredClone(config))
    install(this, c)
    this.arm = 0
    this.orders = c.orders
    this.mode = c.id
    this.query = c.orders[0].query
    this.drive35 = new Drive(dock, c)
    this.drive35.command(0, 0)
    this.last = copy(this.p)
    this.observed = []
    this.memory = {}
    this.searches = 0
    this.found = 0
    this.restored = 0
    this.memoryHits = 0
    this.invalidated = 0
    this.actors = []
    this.dual = 0
    for (const [key, v] of Object.entries(c.memory || {}))
      if (
        v &&
        Number.isFinite(v.x) &&
        Number.isFinite(v.y) &&
        v.x >= 0 &&
        v.x <= 8 &&
        v.y >= 0 &&
        v.y <= 5.4 &&
        v.confidence > 0.55 &&
        !Object.hasOwn(Object.prototype, key)
      )
        this.memory[key] = { ...v }
    this.tape = record ? [] : null
    this.actorMeshes = c.actors.map((a) => {
      const pet = a.type === '宠物',
        m = mesh(
          this.scene,
          0,
          pet ? 0.13 : 0.66,
          0,
          pet ? 0.28 : 0.34,
          pet ? 0.26 : 1.32,
          pet ? 0.28 : 0.34,
          0x846955,
          true,
        )
      m.visible = false
      return m
    })
    this.saveFrame()
  }
  sync() {
    super.sync()
    if (this.actorMeshes)
      this.actorMeshes.forEach((m, i) => {
        const a = this.actors[i]
        m.visible = !!a
        if (a) {
          m.position.x = a.x
          m.position.z = -a.y
          m.scale.y =
            a.type === '宠物' ? 0.26 / m.geometry.parameters.height : 1.32 / m.geometry.parameters.height
          m.position.y = a.type === '宠物' ? 0.13 : 0.66
        }
      })
    if (this.deck) {
      this.deck.m.position.copy(this.deck.body.translation())
      this.deck.m.quaternion.copy(this.deck.body.rotation())
    }
  }
  saveFrame() {
    if (!this.tape) return
    const d = this.drive35
    let deck = null
    if (this.deck) {
      const p = this.deck.body.translation(),
        q = this.deck.body.rotation()
      deck = [p.x, p.y, p.z, q.x, q.y, q.z, q.w]
    }
    this.tape.push({
      deck,
      time: this.time,
      p: copy(this.p),
      pose: copy(d.pose),
      odo: copy(d.odo),
      arms: this.arms.map((a) => ({ ...a })),
      roll: [...this.physics.roll],
      pan: this.pan,
      tilt: this.tilt,
      items: this.items.map((t) => {
        const p = t.body.translation(),
          q = t.body.rotation()
        return [p.x, p.y, p.z, q.x, q.y, q.z, q.w]
      }),
      actors: this.actors,
      leg: this.leg,
      step: this.step,
      arm: this.arm,
      state: this.state,
      jobs: this.jobs,
      load: !!this.lifting,
      door: this.newWalls.length > 0,
      stats: { ...d.summary(), distance: this.stats.distance, restored: this.restored },
      force: this.hand?.forces?.[0] || 0,
    })
  }
  tick() {
    if (!this.active || this.paused || (this.pending && !this.resumeCloud)) return
    super.tick()
    if (this.tape && (this.time - this.tape.at(-1).time >= 0.1199 || this.result)) this.saveFrame()
  }
  advance() {
    const d = this.drive35
    if (!d) return super.advance()
    const p = this.p
    if (this.cruising) {
      const { next, enc, gyro } = d.integrate(
        p,
        (this.held?.body.mass() || 0) + (this.partner?.body.mass() || 0),
      )
      Object.assign(p, next)
      d.predict(enc, gyro)
      for (let i = 0; i < 2; i++) this.physics.roll[i] += enc[i] / 0.065
    } else {
      // Short-range RGB-D servo uses the calibrated wrist approach from SIM 34.
      const da = wrap(p.a - this.last.a),
        ds = (p.x - this.last.x) * Math.cos(p.a) + (p.y - this.last.y) * Math.sin(p.a)
      d.predict([ds - da * 0.19, ds + da * 0.19], da)
    }
    this.last = copy(p)
    this.actors = actorsAt(this.cfg, this.time)
    if (this.cfg.surprise && !this.newWalls.length && this.time >= this.cfg.surprise.at) {
      const b = this.cfg.surprise
      this.addBlock(b)
      this.newWalls.push(b)
      this.changed = true
    }
    d.sample(p, this.world, this.actors)
    if (this.partner) {
      this.arms[1] = { ...this.arms[0] }
      this.partnerHand = this.hand
      if (this.lifting)
        guard(
          this.partner.otherContacts === 2 &&
            this.held &&
            Math.abs(this.partner.body.mass() - this.held.body.mass()) < 0.004 &&
            this.partner.mat === this.held.mat,
          '副臂失持或两端负载不匹配',
        )
    }
    super.advance()
    if (this.deck) {
      const ph = this.physics,
        c = this.deck.cube
      if (
        ph.touching(ph.hull, c) ||
        ph.jaws.some((pair) => pair.some((j) => ph.touching(j.col, c))) ||
        this.blocks.some((b) => ph.touching(b, c))
      ) {
        this.bump++
        throw Error('托盘与环境干涉')
      }
      const q = this.deck.body.rotation()
      guard(2 * (q.x * q.x + q.z * q.z) < 0.005, '托盘倾斜超限')
    }
    if (this.partner && this.lifting) {
      const u = this.partner.body.translation(),
        a = this.arms[1],
        v = gripper(p, 1, a.angle, 0, a.slide).pos
      guard(
        this.partner.otherContacts === 2 && Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z) < 0.006,
        '副臂夹持偏差',
      )
    }
  }
  checkCategory(g) {
    if (!this.remote) guard(choose([g], this.currentQuery), '近距类别不匹配 · 停止抓取')
  }
  *seatPads(a, width, touched) {
    // A touch event at the collision margin is not a stable preload. Settle the flexible fingers before weighing.
    const start = a.gap,
      end = Math.min(start, (width - 0.28 - 66) / 62)
    yield* this.move(0.11, (f) => (a.gap = start + (end - start) * f))
    yield* this.wait(0.06)
    guard(touched.supported && touched.contacts === 2, '预紧接触不稳定')
  }
  *nav(goal, a = 0) {
    yield* navigate(this, goal, a)
  }
  *cloud(frame, hits, q, near = false) {
    guard(++this.calls <= 12, '已达本次联网 12 帧上限')
    const id = ++this.epoch
    const abort = (this.abort = new AbortController())
    let response, error, timer
    this.phase(1, '停车 · 等待联网视觉复核')
    this.resumeCloud = false
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('联网超时')), 20000)
    })
    this.pending = Promise.race([Promise.resolve().then(() => this.remote(frame, q, abort.signal)), timeout])
      .then(
        (data) => {
          response = data
        },
        () => {
          error = true
        },
      )
      .finally(() => {
        clearTimeout(timer)
        if (this.epoch === id) this.resumeCloud = true
      })
    while (!this.resumeCloud) yield
    this.pending = null
    this.resumeCloud = false
    abort.abort()
    guard(!error && response, '联网失败 · 保持停车')
    const g = link(response, hits, near)
    if (g) {
      capture(this, frame.aux, g)
      const hit = evidence(this, g, g.color)
      guard(hit && dist(g, hit) < 0.006, '云端回包时场景已改变')
    }
    return g
  }
  *review(label, at, after = false) {
    const remote = this.remote
    this.remote = null
    let ok
    try {
      ok = yield* super.review(label, at, after)
    } finally {
      this.remote = remote
    }
    if (ok && after && remote) {
      const hit = yield* this.cloud(this.frame, this.hits, this.currentQuery, true)
      guard(hit && hit.color === at.color && dist(hit, at) < 0.035, '联网复核冲突')
    }
    return ok
  }
  remember(key, g) {
    if (!key || Object.hasOwn(Object.prototype, key)) return
    this.memory[key] = {
      x: g.x,
      y: g.y,
      top: g.top || 0.08,
      color: g.color,
      room: room(g),
      confidence: g.score ?? 0.96,
      seen: Date.now(),
    }
  }
  costMap() {
    const hard = [...this.world, ...this.props, ...this.newWalls, ...this.observed.filter((b) => !b.low)]
    const low = this.observed.filter((b) => b.low)
    if (!low.length) return hard
    // The pads are above these low boxes in transit. The bare chassis sweeps a
    // 360 mm radius. Keep at least 20 mm of radial margin; leave walls unchanged.
    const out = [...hard, ...low]
    out.clearance = (p) => Math.min(clearance(p, hard), clearance(p, low) + 0.12)
    return out
  }
  *find(query) {
    const prior = this.memory[query]
    const points = [...this.cfg.points].sort(
      (a, b) => dist(a, this.drive35.pose) - dist(b, this.drive35.pose),
    )
    const views = points.map((p) => ({ p, aim: { x: p.x + 1.17, y: p.y, top: 0.16 } }))
    // If the nominal tour failed, cover the back and sides of each room from a displaced pose.
    for (const p of points) {
      const q = { x: p.x + 0.83, y: p.y }
      if (clearance(q, [...this.world, ...this.props, ...this.newWalls]) > 0.54)
        views.push({ p: q, reverse: true, aim: { x: q.x - 1.12, y: q.y, top: 0.12 } })
    }
    if (prior) views.unshift({ p: pre(prior, 0), aim: prior, prior: true })
    let reachable = false
    for (const v of views) {
      if (!plan(this.drive35.pose, v.p, this.costMap()).path.length) {
        if (v.prior) {
          delete this.memory[query]
          this.invalidated++
        }
        continue
      }
      this.phase(0, (v.prior ? '复查记忆位置 · ' : '搜索 · ') + room(v.p) + ' / ' + query)
      yield* this.nav(v.p, v.reverse ? Math.PI : 0)
      reachable = true
      for (const yaw of v.prior ? [0] : v.reverse ? [0, 2.2, -2.2, 1.54, -1.54] : [0, 0.83, -0.83]) {
        const aim = yaw ? { x: v.p.x + Math.cos(yaw), y: v.p.y + Math.sin(yaw), top: 0.14 } : v.aim
        this.aim(aim)
        yield* this.wait(0.12)
        const hits = this.snap().filter((g) => !g.clipped && g.pixels >= 140)
        this.searches++
        for (const g of hits) if (g.valid) this.remember(g.name, g)
        let g = this.remote
          ? hits.length
            ? yield* this.cloud(this.frame, hits, query)
            : null
          : choose(hits, query)
        // At long range a tiny circular top may look square. Use colour only to choose a
        // second viewpoint, never to authorize a grasp.
        if (!g && !this.remote) {
          const same = hits.filter((h) => query.includes(h.color))
          if (same.length === 1) {
            const candidate = same[0]
            this.aim(candidate)
            yield* this.wait(0.1)
            const close = this.snap(true, candidate)
            g = choose(close, query)
            if (!g && dist(this.drive35.pose, candidate) > 0.98 && candidate.valid) {
              const alt = pre(candidate, 0)
              if (
                plan(this.drive35.pose, alt, [
                  ...this.world,
                  ...this.props,
                  ...this.newWalls,
                  ...this.observed,
                ]).path.length
              ) {
                this.phase(1, '远距轮廓不清 · 换近景复查')
                yield* this.nav(alt)
                this.aim(candidate)
                yield* this.wait(0.1)
                g = choose(this.snap(), query)
              }
            }
          }
        }
        if (!g) {
          // Include other RGB-D candidates in the occupancy map before leaving a room.
          for (const other of hits) {
            if (
              other.valid &&
              !this.observed.some((b) => dist({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, other) < 0.1)
            )
              this.observed.push({
                ...rect(other, Math.max(0.05, other.dx / 2, other.dy / 2)),
                low: other.top < 0.088,
              })
          }
        }
        if (g) {
          if (v.prior && dist(g, prior) > 0.11) {
            delete this.memory[query]
            this.invalidated++
            break
          }
          if (v.prior) this.memoryHits++
          this.remember(query, g)
          this.phase(1, '发现' + g.name + ' · 近距复测')
          this.found++
          return { target: g, hits }
        }
      }
      if (v.prior && this.memory[query]) {
        delete this.memory[query]
        this.invalidated++
        this.phase(1, '原位置已空 · 扩大搜索')
      }
    }
    throw Error(reachable ? '搜索点已遍历 · 没有唯一目标' : '搜索区域不可达')
  }
  chooseArm(from, to, arm) {
    const list = arm === '双臂' || arm === '左臂' ? [0] : arm === '右臂' ? [1] : [0, 1]
    const boxes = this.costMap()
    const options = list
      .map((i) => ({ i, score: Math.min(clearance(pre(from, i), boxes), clearance(pre(to, i), boxes)) }))
      .sort((a, b) => b.score - a.score)
    const best = options.find(
      ({ i }) =>
        plan(this.drive35.pose, pre(from, i), boxes).path.length &&
        plan(pre(from, i), pre(to, i), boxes).path.length,
    )
    this.sideApproach = 0
    if (best) return best.i
    if (arm === '右臂') {
      // Alternative right-hand approach from north or south, with room to turn on withdrawal.
      for (const side of [1, -1]) {
        const q = { x: from.x - 0.218 * side, y: from.y - 0.8 * side }
        if (plan(this.drive35.pose, q, boxes).path.length && plan(q, pre(to, 1), boxes).path.length) {
          this.sideApproach = side
          this.stage35 = q
          return 1
        }
      }
    }
    throw Error('接近或配送路径不可达')
  }
  *ship(from, to, query, arm, reason, peer = null) {
    const color = from.color
    this.currentQuery = query
    this.from = room(from)
    this.observed = this.observed.filter((b) => dist({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, from) > 0.1)
    guard(
      !this.observed.some((b) => dist({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, to) < 0.145),
      '目标区已有物品',
    )
    this.arm = this.chooseArm(from, to, arm)
    this.phase(1, (peer ? '双臂同步' : this.arm ? '右臂' : '左臂') + ' · 接近' + query)
    if (this.sideApproach) {
      this.phase(1, '正面净空不足 · 右臂改从侧面接近')
      yield* this.nav(this.stage35, (this.sideApproach * Math.PI) / 2)
    } else yield* this.nav(pre(from, this.arm))
    const source = { ...from, h: from.bottom || 0 }
    if (peer) {
      const g = yield* this.measure({ ...peer, h: 0 }, peer.color)
      guard(
        Math.abs(g.y - source.y + 0.436) < 0.003 &&
          Math.abs(g.x - source.x) < 0.003 &&
          Math.abs(g.dy - source.dy) < 0.004 &&
          Math.abs(g.top - source.top) < 0.004,
        '双臂间距或尺寸不匹配',
      )
      this.partner = this.items.find((t) => {
        const u = t.body.translation()
        return dist({ x: u.x, y: -u.z }, g) < 0.012
      })
      guard(this.partner, '副臂无对应接触体')
    }
    yield* this.take(source, color)
    const t = this.held
    if (peer) {
      guard(
        this.partner.otherContacts === 2 &&
          Math.abs(this.partner.body.mass() - t.body.mass()) < 0.004 &&
          this.partner.mat === t.mat,
        '双臂负载不对称',
      )
      const u = this.partner.body.translation(),
        at = { x: u.x, y: -u.z, top: u.y + this.partner.h / 2, color: peer.color, kind: peer.kind }
      this.currentQuery = peer.name
      guard(yield* this.review('副臂夹后复核', at, true), '副臂复核失败')
      this.phase(4, '双臂夹后复核通过')
    }
    this.phase(5, reason + ' · ' + to.name)
    yield* this.joint(this.arms[this.arm], 0, 0.115, 0.055)
    // Shoulder lift changes the final reach. Return along the cleared lane if the
    // turn envelope after the standard back-off is too close to a wall.
    if (clearance(this.drive35.pose, this.costMap()) < 0.505) {
      const stage = this.sideApproach ? this.stage35 : pre(from, this.arm)
      const p = this.drive35.pose
      const rear = (p.x - stage.x) * Math.cos(p.a) + (p.y - stage.y) * Math.sin(p.a)
      guard(rear > 0 && rear < 0.23, '后撤净空不足')
      yield* this.drive(-rear, 0.12)
    }
    yield* this.nav(pre(to, this.arm))
    this.aim({ ...to, top: 0.09 })
    const occupied = this.snap().some(
      (g) => dist(g, to) < 0.145 || (peer && dist(g, { x: to.x, y: to.y - 0.436 }) < 0.145),
    )
    guard(!occupied, '交付位置已占用')
    if (reason === '归位')
      guard(
        !this.hits.some((o) => dist(o, to) < 0.18) &&
          clearance(to, [...this.world, ...this.props, ...this.newWalls]) > 0.09,
        '原位支承已改变，不自动放回',
      )
    yield* this.drive(0.45, 0.16)
    yield* this.release(to, color, reason)
    const entry = this.ledger.at(-1)
    entry.arm = this.arm
    entry.query = query
    this.observed.push(rect(to, 0.055))
    this.remember(query, { ...to, color })
    if (peer) {
      const second = { ...to, y: to.y - 0.436 }
      const g = yield* this.measure(second, peer.color)
      const a = this.partner,
        u = a.body.translation()
      guard(a.supported && a.otherContacts === 0 && dist(g, second) < 0.015, '副臂落点未确认')
      this.ledger.push({
        ...entry,
        uid: a.uid,
        body: this.items.indexOf(a),
        arm: 1,
        color: peer.color,
        observed: g.color,
        actual: a.color,
        query: peer.name,
        error: 1000 * Math.hypot(u.x - second.x, u.z + second.y),
        visual: 1000 * dist(g, second),
        grams: 1000 * a.body.mass(),
      })
      this.remember(peer.name, g)
      this.dual++
      this.partner = null
      this.partnerHand = null
      this.observed.push(rect(second, 0.055))
    }
    if (reason === '交付') this.jobs += peer && !this.deck ? 2 : 1
    else if (reason === '临时安放') this.moved++
    else this.restored++
    return t
  }
  *processOrders(queue) {
    for (const o of queue) {
      this.cursor++
      const { target: g, hits } = yield* this.find(o.query)
      const to = this.cfg.goals[o.to]
      const front = hits.filter((a) => a.x < g.x - 0.15 && a.x > g.x - 0.36 && Math.abs(a.y - g.y) < 0.085)
      guard(front.length <= 1 && !g.above.length, '多重遮挡或支承变化 · 停止')
      let blocker
      if (front.length) {
        guard(front[0].bottom < 0.01 && front[0].valid, '阻挡物缺少安全复位支承')
        this.phase(1, '记录原位 · 搬开前排物品')
        blocker = yield* this.ship(front[0], this.cfg.temp, front[0].name, '自动', '临时安放')
      }
      let peer
      if (o.arm === '双臂') {
        const candidates = hits.filter(
          (t) => Math.abs(t.y - g.y + 0.436) < 0.014 && Math.abs(t.x - g.x) < 0.014 && t.valid,
        )
        guard(candidates.length === 1, '副臂无唯一配对目标')
        peer = candidates[0]
        guard(choose([peer], o.peer || '青色方盒'), '右臂物品与授权不符')
      }
      yield* this.ship(g, to, o.query, o.arm, '交付', peer)
      if (blocker) {
        const t = front[0],
          original = { ...t, name: '原支承点', h: 0 }
        const returned = yield* this.ship({ ...t, ...this.cfg.temp }, original, t.name, '自动', '归位')
        guard(returned === blocker, '归位身份冲突')
      }
    }
  }
  *run() {
    yield* this.processOrders(this.orders)
    this.phase(5, '全部验收 · 返回客厅')
    yield* this.nav(dock)
    this.result = 'ok'
    this.phase(6, '全部交付 · 已返回客厅')
  }
}
