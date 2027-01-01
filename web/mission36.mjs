import R from './vendor/rapier.mjs'
import { Family } from './family35.mjs'
import { scenario, presets } from './home35.mjs'
import { guard, dt, wrap } from './drive35.mjs'
import { dist, clamp, plan, clearance } from './sim.mjs'
import { Battery, STAGE, powerConfig, estimate, drawPower, thresholds } from './energy36.mjs'
import { buildStation, see, station, switches, ID, SEAT } from './station36.mjs'
export const modes = {
  cycle: '低电返航与续送',
  carrying: '载物低电 · 先交付',
  rendezvous: '识别与精准对接',
  interrupt: '断电与触点恢复',
  marathon: '长时连续配送',
  ...presets,
}
export function lab(id = 'cycle', seed = 36, n = 4) {
  const base =
    { cycle: 'soak', carrying: 'soak', rendezvous: 'soak', interrupt: 'soak', marathon: 'soak' }[id] || id
  const cfg = scenario(
    base,
    seed,
    ['cycle', 'carrying', 'interrupt', 'rendezvous'].includes(id) ? (id === 'rendezvous' ? 1 : 2) : n,
  )
  cfg.mode36 = id
  cfg.energy = powerConfig(
    {
      cycle: { soc: 21.12, target: 85 },
      carrying: { soc: 58, fault: 'aging' },
      rendezvous: { soc: 19.5, offset: 43, yaw: -4 },
      interrupt: { soc: 18, fault: 'mixed' },
      marathon: { soc: 22, health: 80, target: 70 },
    }[id] || { soc: 78 },
  )
  return cfg
}
export class Mission36 extends Family {
  constructor(cfg = lab(), record = true) {
    const config = powerConfig(cfg.energy),
      b = station(config)
    guard(
      !cfg.furniture.some((q) => q.x < b.x + b.w && q.x + q.w > b.x && q.y < b.y + b.h && q.y + q.h > b.y),
      '充电桩与家具重叠',
    )
    guard(
      cfg.items.every((t) => clearance(t, [b]) > (t.base ? 0.125 : t.w * 0.72)),
      '物品与充电桩重叠',
    )
    super(cfg, record)
    this.pack = new Battery((this.cfg.energy = config))
    this.station = buildStation(this.scene, this.cfg.energy)
    const col = this.physics.fixed(
      config.mount?.a ? 0.08 : b.w,
      b.z,
      config.mount?.a ? 0.452 : b.h,
      b.x + b.w / 2,
      b.z / 2,
      -b.y - b.h / 2,
    )
    if (config.mount)
      col.setRotation({ x: 0, y: Math.sin(config.mount.a / 2), z: 0, w: Math.cos(config.mount.a / 2) })
    col.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL)
    this.blocks.push(col)
    this.world.push(b)
    // Keep the editable floor plan free of the fixed station across restarts.
    this.cfg.furniture = this.world.slice(0, -1)
    this.powerLog = []
    this.cycles = []
    this.profile = []
    this.injected = new Set()
    this.dockState = '待命'
    this.stationaryTime = 0
    this.parkStep = 0
    this.requested = false
    this.onTrip = false
    this.mark = null
    this.aligned = false
    this.atPlug = false
    this.budget = estimate(this)
    this.updateAt = 0
    this.lastProfile = -10
    if (record) this.tape.length = 0
    this.saveFrame()
    this.logPower('初始状态')
  }
  get fault() {
    return this.cfg.energy.fault
  }
  get need() {
    return this.requested || this.pack.soc <= this.budget.threshold
  }
  requestCharge() {
    if (!this.active || this.paused || this.onTrip || this.pack.soc >= this.cfg.energy.target / 100 - 0.01)
      return false
    this.requested = true
    this.logPower('收到本次回桩请求')
    return true
  }
  logPower(text) {
    this.powerLog.push({
      time: this.time,
      text,
      jobs: this.jobs,
      cursor: this.cursor,
      held: !!this.lifting,
      on: this.pack.on,
      soc: 100 * this.pack.soc,
      wh: this.pack.energy,
      x: this.p.x,
      y: this.p.y,
    })
  }
  change(step, text) {
    this.dockState = step
    this.phase(7, text)
    this.logPower(text)
  }
  telemetry() {
    return {
      ...this.pack.snapshot(),
      stage: this.dockState,
      mark: this.mark,
      aligned: this.aligned,
      atPlug: this.atPlug,
      trips: this.cycles.length,
      budget: this.budget,
      contact: this.contact ? structuredClone(this.contact) : null,
      wait: this.pack.session,
    }
  }
  saveFrame() {
    if (!this.tape) return
    if (
      this.pack &&
      this.parkStep &&
      this.tape.length &&
      this.time - this.tape.at(-1).time < 12 &&
      this.tape.at(-1).state === this.state &&
      !this.result
    )
      return
    super.saveFrame()
    if (this.pack) this.tape.at(-1).energy = this.telemetry()
  }
  stop(why = '急停锁定') {
    if (this.pack) {
      this.pack.open()
      this.pack.isolated = true
      this.parkStep = 0
      this.drive35.command(0, 0)
      this.dockState = '锁停'
      this.logPower(why)
    }
    super.stop(why)
  }
  advance() {
    const b = this.pack
    if (!b) return super.advance()
    const sec = this.parkStep || dt
    if (this.parkStep) {
      guard(this.drive35.idle && !this.lifting && !this.cruising, '充电静止条件丢失')
      this.time += sec - dt
      this.stationaryTime += sec - dt
    }
    const before = { ...this.last, arms: this.previousArms || this.arms }
    super.advance()
    if (!this.parkStep) {
      const { watts, ds } = drawPower(this, before)
      b.consume(watts, dt, ds)
      if (this.lifting && this.haul && !this.injected.has('load')) {
        this.injected.add('load')
        if (this.fault === 'aging' || this.fault === 'sag') {
          b.drainTo(this.fault === 'sag' ? 0.07 : 0.19)
          this.logPower('注入载物可用电量修正')
          if (this.fault === 'sag') b.trip('载物电压骤降 · 制动并保持夹持')
        }
      }
    }
    this.previousArms = this.arms.map((a) => ({ ...a }))
    if (!this.onTrip && this.time >= this.updateAt) {
      this.budget = estimate(this)
      this.updateAt = this.time + 8
    }
    if (this.time - this.lastProfile >= (this.parkStep ? 45 : 10)) {
      this.lastProfile = this.time
      this.profile.push([this.time, 100 * b.soc, b.voltage, b.current, b.temp, this.jobs, this.dockState])
    }
  }
  *halt() {
    const d = this.drive35
    d.command(0, 0)
    for (let k = 0; !d.idle; k++) {
      guard(k < 220, '制动响应异常')
      yield
    }
    this.cruising = false
  }
  *nav(goal, a = 0) {
    if (this.onTrip) {
      yield* super.nav(goal, a)
      return
    }
    this.budget = estimate(this)
    if (this.lifting) {
      if (this.need) {
        const path = plan(this.drive35.pose, goal, this.costMap()).path
        const m = path.reduce((s, q, i) => s + (i ? dist(q, path[i - 1]) : 0), 0)
        guard(
          path.length &&
            this.budget.required != null &&
            this.pack.remaining > this.budget.required + 1.45 * (0.085 * m + 0.5),
          '载物剩余能量不足 · 制动待援',
        )
        this.requested = true
        this.logPower('载物已核算余量 · 先交付再返航')
        this.phase(5, '电量偏低 · 完成本件后空手回桩')
      }
      yield* super.nav(goal, a)
      return
    }
    for (;;) {
      if (this.need) yield* this.refuel('起步前检查')
      let interrupted = false
      for (const _ of super.nav(goal, a)) {
        yield
        if (this.need) {
          yield* this.halt()
          yield* this.refuel('行驶中低电')
          interrupted = true
          break
        }
      }
      if (!interrupted) return
    }
  }
  *ship(...args) {
    if (this.need) yield* this.refuel('抓取前检查')
    const body = yield* super.ship(...args)
    this.budget = estimate(this)
    if (this.need) yield* this.refuel('卸载后检查')
    return body
  }
  *run() {
    this.dockState = '作业'
    this.logPower('任务授权 · 包含空手回桩和断点续接')
    if (this.need) yield* this.refuel('出发前低电')
    yield* super.run()
    this.budget = estimate(this)
    this.dockState = '完成'
    this.logPower('本次计划完成')
  }
  get guide() {
    return STAGE
  }
  *back() {
    const d = this.drive35
    this.cruising = true
    for (let k = 0; d.pose.x < this.guide.x - 0.003; k++) {
      guard(k < 1850, '离桩超时')
      guard(!d.tracks.some((t) => dist(t, d.pose) < t.r + 0.85), '离桩通道被占')
      d.command(
        -Math.min(0.14, 4 * (this.guide.x - d.pose.x)),
        clamp(4 * wrap(Math.PI - d.pose.a), -0.5, 0.5),
      )
      yield
    }
    yield* this.halt()
    this.atPlug = this.aligned = false
    this.contact = null
    this.mark = null
  }
  *align(record) {
    const d = this.drive35
    this.change('识别', '头部相机 · 校验充电桩编码')
    this.cruising = true
    let missed = 0,
      locked = 0
    for (let frame = 0; frame < 110; frame++) {
      const shadow = this.fault === 'blind' || (this.hit('blink') && frame < 2)
      const m = (this.mark = see(this, shadow))
      record.frames++
      if (!m) {
        d.command(0, 0)
        locked = 0
        missed++
        record.misses++
        guard(missed <= 3, '充电桩标记丢失 · 停车')
        yield* this.wait(0.21)
        continue
      }
      guard(m.code === ID, '充电桩编码不匹配')
      guard(Math.abs(m.cross) < 0.09 && Math.abs(m.angle) < 0.36, '充电桩偏移超出对接窗口')
      guard(!d.tracks.some((t) => dist(t, d.pose) < t.r + 0.83), '对接区域有人或宠物')
      if (++locked < 3) {
        d.command(0, 0)
        yield* this.wait(0.09)
        continue
      }
      if (locked === 3) this.change('精对准', '编码 ' + m.code + ' · 双履带微调')
      const left = m.range - SEAT
      if (left <= 0.0022) {
        yield* this.halt()
        const final = (this.mark = see(this))
        guard(final && final.code === ID, '停稳后标记复核失败')
        this.aligned = true
        return
      }
      const steer = m.angle + Math.atan2(m.cross * 1.55, Math.max(0.055, left))
      d.command(
        Math.min(0.126, left * 1.65) * clamp(1 - Math.abs(steer) * 1.5, 0.3, 1),
        clamp(4.1 * steer, -0.59, 0.59),
      )
      yield* this.wait(0.1)
    }
    throw Error('对接超时')
  }
  hit(code) {
    return this.fault === code || (this.fault === 'mixed' && ['blink', 'detach', 'outage'].includes(code))
  }
  *connect(record) {
    for (let attempt = 0; attempt < 3; attempt++) {
      record.attempts++
      yield* this.align(record)
      this.change('验触', '制动 · 验证左右触点与极性')
      let good = 0
      for (let i = 0; i < 70; i++) {
        this.contact = switches(this.p, this.cfg.energy)
        if (this.fault === 'offset' && attempt === 0) {
          this.contact.closed = false
          this.contact.pair[1].ok = false
        }
        good = this.contact.closed ? good + 1 : 0
        yield
      }
      record.alignments.push({ ...this.contact })
      if (good >= 60) {
        this.atPlug = true
        guard(this.fault !== 'reverse', '极性错误 · 保持隔离')
        return
      }
      this.change('重试', '接触不完整 · 断电退出再对准')
      yield* this.back()
    }
    throw Error('触点验证失败，已达到重试上限')
  }
  *park(seconds) {
    for (let i = 0; i < seconds; i++) {
      this.parkStep = 1
      this.pack.consume(6, 1, 0, false)
      yield
    }
    this.parkStep = 0
  }
  *fill(record) {
    const b = this.pack,
      goal = this.cfg.energy.target / 100
    b.session = 0
    let mode = ''
    while (b.soc < goal) {
      guard(this.atPlug && this.contact?.closed && this.drive35.idle && !this.lifting, '充电互锁失效')
      if (
        (this.hit('outage') && b.session >= 25 && !this.injected.has('outage')) ||
        (this.fault === 'blackout' && b.session >= 25)
      ) {
        b.open()
        this.injected.add('outage')
        record.powerLoss++
        this.change('待电', '市电中断 · 隔离并等待恢复')
        yield* this.park(this.fault === 'blackout' ? 120 : 32)
        guard(this.fault !== 'blackout', '市电未恢复 · 等待人工处理')
        guard(see(this)?.code === ID && switches(this.p, this.cfg.energy).closed, '来电后复核失败')
        this.change('验触', '供电恢复 · 重新检查通过')
        mode = ''
      }
      if (this.hit('detach') && b.session >= 80 && !this.injected.has('detach')) {
        b.open()
        this.injected.add('detach')
        record.detach++
        this.atPlug = false
        this.contact.closed = false
        this.parkStep = 0
        this.change('断开', '触点松脱 · 已切断模拟供电')
        yield* this.back()
        yield* this.connect(record)
        mode = ''
      }
      const contacts = switches(this.p, this.cfg.energy)
      const sensors = {
        temp: b.temp,
        voltage: b.voltage,
        delta: 0.011,
        polarity: true,
        idle: this.drive35.idle,
        empty: !this.held && !this.lifting,
        contacts: contacts.closed,
        identity: this.mark?.code === ID,
      }
      if (b.session >= 12) {
        if (this.fault === 'hot') sensors.temp = 50
        if (this.fault === 'cold') sensors.temp = 0
        if (this.fault === 'probe') sensors.temp = NaN
        if (this.fault === 'cell') sensors.delta = 0.19
        if (this.fault === 'over') sensors.extraA = 2
        if (this.fault === 'high') sensors.voltage = 12.85
        if (this.fault === 'timeout') b.session = thresholds.timeout
      }
      const sec = Math.min(1, ((goal - b.soc) * 3600 * b.ah) / thresholds.limitA + 0.001)
      this.parkStep = sec
      b.charge(sec, sensors)
      if (mode !== b.mode) {
        mode = b.mode
        this.change(mode, mode + '充电 · 底盘与机械臂互锁')
      }
      yield
    }
    this.parkStep = 0
    b.open()
    this.change('断开', '达到目标 · 切断电流并检查释放')
    if (this.fault === 'stuck') b.trip('继电器反馈异常 · 二级隔离锁停')
    yield* this.wait(0.32)
  }
  *locate() {
    guard(
      !this.observed.some((g) => g.x < this.guide.x && Math.abs(g.y + g.h / 2 - this.guide.y) < 0.36),
      '充电区占用',
    )
    yield* super.nav(this.guide, Math.PI + (this.cfg.energy.yaw * Math.PI) / 180)
  }
  checkLane() {
    guard(
      ![...this.world, ...this.newWalls].some(
        (q) =>
          q.name !== '充电桩' &&
          q.x < this.guide.x &&
          q.x + q.w > this.guide.x - 0.909 &&
          q.y < this.guide.y + 0.35 &&
          q.y + q.h > this.guide.y - 0.35,
      ),
      '充电通道被家具占用',
    )
    this.aim({ x: this.guide.x - 0.65, y: this.guide.y, top: 0.08 })
    guard(
      !this.snap().some((g) => g.valid && g.x < this.guide.x && Math.abs(g.y - this.guide.y) < 0.34),
      '相机发现充电区占用',
    )
  }
  *refuel(reason) {
    guard(!this.held && !this.lifting && !this.onTrip, '禁止带物或重复回桩')
    this.onTrip = true
    const b = this.pack,
      checkpoint = {
        cursor: this.cursor,
        jobs: this.jobs,
        ledger: this.ledger.length,
        orders: JSON.stringify(this.orders),
        bodies: this.items.map((t) => t.body),
      }
    const record = {
      reason,
      job: this.cursor,
      completed: this.jobs,
      start: this.time,
      startSoc: b.soc * 100,
      frames: 0,
      misses: 0,
      attempts: 0,
      powerLoss: 0,
      detach: 0,
      alignments: [],
      resumed: false,
    }
    this.cycles.push(record)
    this.change('返航', reason + ' · 记录任务并规划回桩')
    const budget = estimate(this)
    guard(this.fault !== 'blocked' && budget.required !== null, '充电桩路线不可达')
    guard(b.remaining > budget.required, '返航余量不足 · 停车待援')
    yield* this.locate(record)
    this.checkLane()
    yield* this.connect(record)
    record.connected = this.time
    record.before = b.soc * 100
    yield* this.fill(record)
    record.finished = this.time
    record.after = b.soc * 100
    guard(!b.on && b.current >= 0, '未完成电气隔离')
    this.change('离桩', '确认断电 · 低速退回定位点')
    yield* this.back()
    guard(
      this.fault !== 'lost' && this.drive35.age < 0.15 && dist(this.drive35.pose, this.guide) < 0.095,
      '离桩定位复核失败',
    )
    guard(
      this.jobs === checkpoint.jobs &&
        this.cursor === checkpoint.cursor &&
        this.ledger.length === checkpoint.ledger &&
        JSON.stringify(this.orders) === checkpoint.orders &&
        this.items.every((t, i) => t.body === checkpoint.bodies[i]),
      '断点与当前任务冲突',
    )
    this.onTrip = false
    this.requested = false
    this.budget = estimate(this)
    this.updateAt = this.time + 8
    record.resumed = true
    record.end = this.time
    this.change('续接', '重新定位通过 · 恢复原任务')
    yield* this.wait(0.4)
    this.dockState = '作业'
  }
}
