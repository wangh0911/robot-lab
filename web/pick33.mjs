import { Flat, X, Y, rad, cases } from './flat33.mjs'
import { choose, fuse33, dist, matchCloud, palette } from './sight33.mjs'
import { mech as M, armPoint, armTorque } from './spec15.mjs'
import { article, Hand } from './hand30.mjs'
import { Weigh, loadCell, tactile } from './probe32.mjs'
const dt = 0.005,
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
function guard(ok, why) {
  if (!ok) throw Error(why)
}
export function solve(g, side = false) {
  guard(!g.above.length, '上方有载荷，禁止抽取下层')
  guard(g.bottom <= 0.35, '支承面超出当前标定高度')
  guard(g.valid, '深度截断或轮廓不完整')
  const center = (g.top + g.bottom) / 2,
    w = (side ? g.dx : g.dy) * 1000
  guard(g.bottom <= 0.35 && center < 0.411, '支承面超出当前标定高度')
  guard(w >= 70 && w <= 124 && g.top - g.bottom < 0.14, '物品宽度或高度超界')
  let angle = 0,
    slide = 0.247 - center
  if (slide < 0.052) {
    slide = 0.075
    let lo = 0,
      hi = M.lift
    for (let n = 0; n < 30; n++) {
      const a = (lo + hi) / 2
      if (armPoint(a, slide).y < center) lo = a
      else hi = a
    }
    angle = hi
  }
  const pt = armPoint(angle, slide)
  const gap = 0.014 * Math.cos(angle * rad) + 0.03 * Math.sin(angle * rad)
  guard(
    Math.abs(pt.y - center) < 1e-5 && slide <= M.stroke && center - gap - g.bottom > 0.005,
    '腕部行程或指尖净空不足',
  )
  guard(armTorque(angle, 0.15) < M.torque, '肩部扭矩余量不足')
  const a = side ? (Math.sign(side) * Math.PI) / 2 : 0,
    arm = side ? 1 : 0,
    s = arm ? -M.side : M.side
  const x = g.x - pt.z * Math.cos(a) + s * Math.sin(a),
    y = g.y - pt.z * Math.sin(a) - s * Math.cos(a)
  return {
    x,
    y,
    a,
    arm,
    w,
    angle,
    slide,
    center,
    pre: { x: x - 0.37 * Math.cos(a), y: y - 0.37 * Math.sin(a) },
  }
}
// Estimated effective stiffness and tangential breakaway. Hard surfaces get the fragile limit.
export function adapt({ loads, shear }) {
  guard(
    loads?.length === 3 &&
      loads.every((x, i) => Number.isFinite(x) && x > 0 && (!i || x > loads[i - 1])) &&
      Number.isFinite(shear) &&
      shear > 0.04 &&
      shear < 0.5,
    '指尖校验异常',
  )
  const k = (loads[2] - loads[0]) / 0.08,
    mu = shear / 0.5 - 0.025
  guard(k > 0.45 && k < 14 && Math.abs(loads[0] * 3 - loads[2]) < 0.05, '接触刚度不稳定')
  const preset =
    k < 2
      ? ['柔软 · 缓压', 1.58, 0.0035, 0.022]
      : k > 6
        ? ['硬质 · 防碎', 1.66, 0.0115, 0.028]
        : ['常规 · 防滑', 2.15, 0.004, 0.055]
  return { k, mu, label: preset[0], max: preset[1], stiffness: preset[2], speed: preset[3] }
}
export class Trial extends Flat {
  constructor(kind, query = cases[kind]?.[1], remote = null) {
    super(kind)
    this.query = query.trim()
    this.remote = remote
    this.calls = 0
    this.events = []
    this.history = []
    this.replans = 0
    this.samples = []
    this.state = '等待授权'
    this.record('正面观察')
    this.epoch = 0
    this.result = null
    this.views = 1
    this.idle = 0
  }
  record(note) {
    this.history.push({
      time: +this.time.toFixed(3),
      note,
      base: { ...this.p },
      pan: this.pan,
      tilt: this.tilt,
      hits: this.hits,
    })
  }
  phase(step, text) {
    this.state = text
    this.step = step
    this.events.push({ time: +this.time.toFixed(3), step, text })
  }
  start() {
    if (this.result || this.task || !this.query) return false
    this.task = this.run()
    return true
  }
  stop(why = '急停锁定') {
    this.epoch++
    this.abort?.abort()
    this.pending = null
    this.task = null
    this.result = 'stop'
    this.phase(6, why)
  }
  dispose() {
    this.epoch++
    this.abort?.abort()
    super.dispose()
  }
  tick() {
    if (!this.task || this.result) return
    try {
      if (this.time > 105) throw Error('任务超时')
      if (this.task.next().done) {
        this.task = null
        return
      }
      this.advance()
      if (this.grasping) {
        guard(
          this.items.every((t) => !t.contacts || t === this.held),
          '接触到非目标物品',
        )
        if (this.lifting) {
          const t = this.held
          guard(t.contacts === 2, '提起后双指接触丢失')
          const y = t.body.translation().y
          guard(Math.abs(y - this.startY - this.expected) < 0.004, '提起后物品滑移')
        }
      } else if (!this.probing)
        guard(
          this.items.every((t) => !t.contacts),
          '接近路径存在干涉',
        )
    } catch (e) {
      this.stop(e.message)
    }
  }
  *wait(s) {
    for (let i = 0; i < Math.round(s / dt); i++) yield
  }
  *move(s, fn) {
    const count = Math.ceil(s / dt)
    for (let i = 1; i <= count; i++) {
      const v = i / count
      fn(v * v * (3 - 2 * v))
      yield
    }
  }
  *turn(a) {
    const p = this.p,
      start = p.a,
      delta = wrap(a - start)
    yield* this.move(Math.abs(delta) / 1.07, (t) => {
      p.a = start + delta * t
    })
    p.a = a
  }
  *drive(length, speed = 0.23) {
    const p = this.p,
      x = p.x,
      y = p.y,
      roll = [...this.physics.roll]
    yield* this.move(Math.abs(length) / speed, (t) => {
      p.x = x + length * t * Math.cos(p.a)
      p.y = y + length * t * Math.sin(p.a)
      for (let i = 0; i < 2; i++) this.physics.roll[i] = roll[i] + (length * t) / 0.065
    })
  }
  *go(p, a) {
    const d = dist(p, this.p)
    if (d > 0.00001) {
      yield* this.turn(Math.atan2(p.y - this.p.y, p.x - this.p.x))
      yield* this.drive(d)
    }
    yield* this.turn(a)
  }
  *view() {
    this.phase(1, '正面证据不足 · 绕到侧面')
    yield* this.go({ x: X - 0.88, y: Y - 0.83 }, 0)
    yield* this.go({ x: X - 0.218, y: Y - 0.83 }, Math.PI / 2)
    this.side = 1
    this.views++
    this.aim({ x: X, y: Y, top: 0.275 })
    yield* this.wait(0.21)
    this.snap()
    this.record('侧面观察')
  }
  *confirm(note, anchor = null) {
    const before = this.snap()
    this.record(note)
    if (!this.remote) {
      // After first selection, track a single colour/geometry within the relocation radius.
      if (!anchor) return choose(before, this.query)
      return this.track(anchor, before)
    }
    if (!before.some((o) => o.valid)) return
    guard(++this.calls <= 6, '达到本次联网帧数上限')
    this.phase(2, note + ' · 等待云端确认')
    const ctrl = (this.abort = new AbortController()),
      epoch = ++this.epoch
    let answer, error
    const request = this.remote(this.frame, this.query, ctrl.signal)
    this.pending = Promise.resolve(request).then(
      (r) => {
        if (this.epoch === epoch) answer = r
      },
      (e) => {
        if (this.epoch === epoch) error = e
      },
    )
    const t = performance.now()
    while (!answer && !error) {
      guard(performance.now() - t < 25000, '云端超时，停止取物')
      yield
    }
    this.pending = null
    guard(!error, '联网复核失败，停止取物')
    if (!answer.objects?.some((o) => o.match)) {
      guard(!anchor, '云端复核目标消失')
      return
    }
    const candidate = matchCloud(answer, before)
    const specified = Object.keys(palette).filter((c) => this.query.includes(c + '色'))
    guard(specified.length !== 1 || specified[0] === candidate.color, '云端选中其他物品 · 颜色不符')
    if (/^(左侧|右侧)?[橙蓝绿紫红青]色(方盒|圆罐)$/.test(this.query))
      guard(
        (anchor ? this.track(anchor, before) : choose(before, this.query)) === candidate,
        '云端与本地位置不符',
      )
    if (anchor)
      guard(
        candidate.color === anchor.color && candidate.kind === anchor.kind && dist(candidate, anchor) < 0.11,
        '云端选中其他物品',
      )
    const now = this.track(candidate, this.snap())
    if (!now || dist(now, candidate) > 0.008) {
      this.replan('等待期间目标变化 · 作废旧框')
      yield* this.wait(0.55)
      return yield* this.confirm('重新联网定位', candidate)
    }
    return now
  }
  track(g, list) {
    const same = list.filter((o) => o.color === g.color && o.kind === g.kind && dist(g, o) < 0.116)
    guard(same.length <= 1, '同一区域出现相似目标')
    return same[0]
  }
  replan(why) {
    guard(this.replans < 2, '目标持续移动，取消下探')
    this.replans++
    this.phase(2, why)
  }
  *locate(g) {
    this.aim(g)
    const list = []
    for (let i = 0; i < 3; i++) {
      yield* this.wait(0.13)
      const o = this.track(g, this.snap())
      list.push(o)
      guard(o, '目标丢失或移出跟踪范围')
      guard(!o.above.length, '上方有载荷，禁止抽取下层')
    }
    this.record('三帧位置复测')
    return fuse33(list)
  }
  *joint(a, angle, slide, speed = 0.09) {
    const from = a.angle,
      init = a.slide
    yield* this.move(Math.max(Math.abs(angle - from) / 22, Math.abs(slide - init) / speed), (s) => {
      a.angle = from + (angle - from) * s
      a.slide = init + (slide - init) * s
    })
  }
  *run() {
    this.phase(0, '扫描工作区 · 分离多个轮廓')
    yield* this.wait(0.36)
    let g = yield* this.confirm('初次定位')
    if (!g || (!g.valid && !g.above.length)) {
      yield* this.view()
      g = yield* this.confirm('侧面定位')
    }
    guard(g, '两个视角均无可靠深度目标')
    this.target = g
    guard(!g.above.length, '上方有载荷，禁止抽取下层')
    if (!this.side) {
      const approach = solve(g)
      const blocked = this.hits.some(
        (b) =>
          dist(b, g) > 0.068 &&
          Math.abs(b.y - approach.y) < M.hullZ + b.dy / 2 + 0.008 &&
          b.x - b.dx / 2 < approach.x + M.hullX + 0.008 &&
          b.x + b.dx / 2 > approach.pre.x - M.hullX,
      )
      if (blocked) {
        this.phase(1, '前方通道被占用 · 改从背面接近')
        this.side = -1
        this.views++
        yield* this.go({ x: X - 0.92, y: Y + 1.01 }, 0)
        yield* this.go({ x: g.x + M.side, y: Y + 1.01 }, -Math.PI / 2)
        this.aim(g)
        this.snap()
        this.record('背面观察')
        g = this.track(g, this.hits)
        guard(g, '背面未重获同一物品')
      }
    }
    let path, a
    for (let n = 0; n < 5; n++) {
      path = solve(g, this.side)
      this.arm = path.arm
      a = this.arms[this.arm]
      this.phase(2, '移向预抓点 · 复核支承与净空')
      yield* this.go(path.pre, path.a)
      this.aim(g)
      if (!n && this.kind === 'move' && !this.replans) this.nudge()
      if (this.kind === 'drift') this.nudge(0, n % 2 ? -0.055 : 0.055, 0.77)
      const current = yield* this.locate(g)
      if (!current || dist(g, current) > 0.009) {
        this.replan('发现移位 · 制动并重新定位')
        yield* this.wait(0.55)
        g = yield* this.locate(g)
        guard(g, '目标未静止')
        this.target = g
        continue
      }
      const fresh = yield* this.confirm('接近前复核', current)
      guard(fresh, '目标消失')
      if (dist(fresh, current) > 0.008) {
        g = fresh
        continue
      }
      path = solve(current, this.side)
      if (dist(path.pre, this.p) > 0.00005) yield* this.go(path.pre, path.a)
      this.path = path
      this.target = current
      if (path.angle) yield* this.joint(a, path.angle, 0)
      yield* this.drive(0.37, 0.154)
      this.aim(current)
      const final = yield* this.locate(current)
      if (!final || dist(current, final) > 0.007) {
        this.replan('下探前位置变化 · 退回重测')
        yield* this.drive(-0.37)
        g = yield* this.locate(current)
        guard(g, '目标无法复核')
        continue
      }
      const seen = yield* this.confirm('下探前确认', final)
      guard(
        seen && dist(seen, current) < 0.008 && Math.abs(seen.top - current.top) < 0.006 && !seen.above.length,
        '最后复核几何不一致',
      )
      this.target = final
      yield* this.pick(a, path)
      return
    }
    throw Error('未能找到稳定姿态')
  }
  *pick(a, path) {
    guard(!this.motion, '目标仍在移动')
    this.phase(3, '低速下探 · 双指触测')
    let timer = 0
    for (const _ of this.joint(a, path.angle, path.slide)) {
      if (timer++ % 33 === 0) {
        const check = this.track(this.target, this.snap())
        guard(
          check?.valid &&
            dist(check, this.target) < 0.006 &&
            Math.abs(check.top - this.target.top) < 0.005 &&
            !check.above.length,
          '下探期间目标变化，停止闭合',
        )
      }
      yield
    }
    const ph = this.physics
    this.probing = true
    let touched
    while (66 + 62 * a.gap > path.w - 5) {
      a.gap -= (dt * (66 + 62 * a.gap > path.w + 5 ? 28 : 4)) / 62
      yield
      const any = this.items.filter((t) => t.contacts)
      guard(any.length <= 1, '多物体接触')
      if (any[0]?.contacts === 2) {
        touched = any[0]
        break
      }
    }
    guard(touched?.supported, '未取得双指支承接触')
    const pos = touched.body.translation()
    guard(dist({ x: pos.x, y: -pos.z }, this.target) < 0.012, '接触位置偏差过大')
    this.held = touched
    this.grasping = true
    const width = tactile(ph, path.arm, touched, 66 + 62 * a.gap)
    guard(width && Math.abs(width - path.w) < 4.5, '开度与视觉不一致')
    if (this.seatPads) yield* this.seatPads(a, width, touched)
    this.material = adapt(this.probe(touched))
    const m = this.material
    this.phase(3, m.label + ' · 腕部预加载')
    const scale = (this.scale = new Weigh()),
      read = loadCell(touched.body)
    for (let n = 0; !scale.done; n++) {
      guard(touched.supported && touched.contacts === 2, '估重失去支承或接触')
      scale.tick(read(scale.mm, n))
      yield* this.wait(0.02)
    }
    guard(!scale.reason, scale.reason)
    const round = this.target.kind === '圆罐'
    const hand = (this.hand = new Hand(
      article(round ? 'cup' : 'box', {
        w: width,
        d: width,
        h: (this.target.top - this.target.bottom) * 1000,
        g: scale.upper,
        stiffness: m.stiffness,
        mu: m.mu,
        max: m.max,
      }),
    ))
    if (hand.fault) {
      const from = a.gap
      yield* this.move(0.38, (t) => (a.gap = from + (1 - from) * t))
      throw Error(hand.fault)
    }
    this.phase(4, m.label + ' · 建立夹力')
    const cycle = (held) => {
      hand.tick(0.005, { external: 66 + 62 * a.gap, held })
      guard(!hand.fault, hand.fault)
      a.gap = (hand.command - 66) / 62
      if (this.samples.length === 0 || this.time - this.samples.at(-1)[0] > 0.039)
        this.samples.push([this.time, ...hand.sensed, hand.target, hand.slip])
    }
    for (let i = 0; i < 400 && !hand.settled; i++) {
      cycle(false)
      yield
    }
    guard(hand.settled && touched.contacts === 2, '指压未稳定')
    this.startY = touched.body.translation().y
    this.lifting = true
    this.expected = 0
    const lift = function* (self, h) {
      const last = self.expected
      yield* self.move((h - last) / m.speed, (t) => {
        self.expected = last + (h - last) * t
        a.slide = path.slide - self.expected / Math.cos(path.angle * rad)
        cycle(true)
      })
    }
    yield* lift(this, 0.003)
    for (let i = 0; i < 30; i++) {
      cycle(true)
      yield
    }
    this.trial = touched.body.translation().y - this.startY
    guard(!touched.supported && this.trial > 0.0015 && this.trial < 0.005, '试抬失败')
    this.phase(5, '试抬通过 · 提起并后撤')
    yield* lift(this, 0.038)
    for (const _ of this.drive(-0.3, 0.114)) {
      cycle(true)
      yield
    }
    for (let i = 0; i < 200; i++) {
      cycle(true)
      yield
    }
    this.rise = touched.body.translation().y - this.startY
    guard(this.rise > 0.034 && !touched.supported, '未通过离台保持')
    this.phase(5, '取物完成 · 后撤 300 mm，持稳 1 秒')
    this.result = 'ok'
    this.snap()
    this.record('后撤完成')
  }
}
