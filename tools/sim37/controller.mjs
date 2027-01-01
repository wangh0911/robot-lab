import { Duty, symptoms, configFor } from '../../web/mission37.mjs'
import { guard } from '../../web/drive35.mjs'
import { Battery, powerConfig } from '../../web/energy36.mjs'
import { rooms } from '../../web/home35.mjs'
import { createHash, randomUUID } from 'node:crypto'
const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const day = 86400
export function schedule(days, frequency = 3, preferred = 0) {
  const destinations = [1, 3, 2]
  if (preferred) {
    const first = frequency === 1 ? 0 : 1,
      idx = destinations.indexOf(preferred)
    ;[destinations[first], destinations[idx]] = [destinations[idx], destinations[first]]
  }
  const tasks = []
  for (let i = 0; i < days; i++) {
    for (let j = 0; j < frequency; j++) {
      const start = i * day + [7.5, 7.5, 19][j] * 3600
      tasks.push({
        id: 'D' + (i + 1) + '-' + (j + 1),
        release: start,
        due: start + [4, 2, 2][j] * 3600,
        rank: [1, 3, 2][j],
        to: destinations[j],
      })
    }
  }
  return tasks
}
// Non-preemptive rounds. Only a round trip that returns the box to the living room can release its successor.
export function select(queue, time) {
  if (!queue.length) return null
  let now = Math.max(time, Math.min(...queue.map((t) => t.release)))
  const hour = (now % day) / 3600
  if (hour < 7 || hour >= 21) now = (Math.floor(now / day) + (hour >= 21 ? 1 : 0)) * day + 7 * 3600
  const score = (t) => t.rank + Math.floor((now - t.release) / 7200) + (t.due <= now ? 6 : 0)
  const next = queue
    .filter((t) => t.release <= now)
    .sort((a, b) => score(b) - score(a) || a.due - b.due || a.id.localeCompare(b.id))[0]
  return { now, next }
}
export function initial({
  days = 1,
  frequency = 1,
  fault = 'normal',
  health = 94,
  soc = 28,
  bay = 0,
  seed = 37,
  preferred = 0,
} = {}) {
  for (const [v, min, max] of [
    [days, 1, 14],
    [frequency, 1, 3],
    [health, 60, 100],
    [soc, 13, 100],
    [bay, 0, 2],
    [seed, 1, 999999],
    [preferred, 0, 3],
  ])
    guard(Number.isInteger(v) && v >= min && v <= max, '试验参数越界')
  guard(Object.hasOwn(symptoms, fault), '未知故障')
  const jobs = schedule(days, frequency, preferred)
  const fixed = ['move', 'mix'].includes(fault) ? 2 : bay
  return {
    schema: 37,
    id: randomUUID(),
    mode: 'ready',
    clock: jobs[0].release,
    days,
    frequency,
    fault,
    preferred,
    seed,
    bay: fixed,
    known: 0,
    power: { soc, temp: 24, health, efc: 0, sleepWh: 0, usage: 0, input: 0 },
    box: {},
    queue: jobs,
    done: [],
    active: null,
    logs: [],
    alarm: null,
    reboots: 0,
  }
}
export function age(power, wh, hours, peak) {
  // Synthetic, monotone capacity fade. Equivalent full discharges plus calendar time.
  const delta = wh / (5.2 * 11.1)
  power.efc += delta
  power.health = Math.max(
    60,
    power.health - (0.045 * delta + (0.002 * hours) / 24) * Math.pow(2, Math.max(0, peak - 25) / 10),
  )
}
function sleep(s, until) {
  const elapsed = until - s.clock
  if (elapsed <= 0) return
  const p = s.power
  const b = new Battery(powerConfig({ health: p.health, soc: p.soc }))
  b.temp = p.temp
  for (let sec = 0; sec < elapsed; sec += 2) b.consume(0.25, Math.min(2, elapsed - sec), 0, false)
  p.soc = b.soc * 100
  p.temp = b.temp
  p.sleepWh += b.used
  age(p, b.used, elapsed / 3600, b.hottest)
  s.clock = until
}
export function policy(p) {
  return p.health < 70 ? '停机检修' : p.health < 80 ? '限速 80% · 提高返航储备' : '正常'
}
function signature(h) {
  const vec = (t) => {
    const { x, y, z } = t.body.translation(),
      q = t.body.rotation()
    return [x, y, z, q.x, q.y, q.z, q.w]
  }
  return digest([
    h.time,
    h.p,
    h.drive35.pose,
    h.arms,
    h.items.map(vec),
    h.ledger,
    h.jobs,
    h.cursor,
    h.pack.soc,
    h.pack.temp,
    h.pack.on,
    h.dockState,
    h.contact,
    h.state,
    h.diag,
    h.bay,
    h.lifting,
    h.held?.uid,
    ...(h.grid ? [[h.grid.render(), h.finished, h.answers, h.lockedGuide, h.tracking]] : []),
  ])
}
export class Controller {
  constructor(data, save = () => {}) {
    this.s = data
    this.save = save
    this.h = null
    this.replay = 0
    guard(data.schema === 37, '记录版本不匹配')
    if (['run', 'paused', 'rebuild'].includes(data.mode)) this.interrupt()
  }
  log(text) {
    const s = this.s
    s.logs.unshift({ time: s.clock + (this.h?.time || 0), text })
    s.logs.length = Math.min(60, s.logs.length)
  }
  persist() {
    const a = this.s.active
    if (a && this.h && this.s.mode !== 'rebuild') {
      a.proof = signature(this.h)
      a.frame = this.h.snapshotFrame()
      a.steps = this.count
      a.info = {
        jobs: this.h.jobs,
        diag: this.h.diag,
        probes: this.h.probes,
        bay: this.h.bay,
        state: this.h.state,
      }
    }
    this.save(this.s)
  }
  dispose() {
    this.h?.dispose()
    this.h = null
  }
  interrupt() {
    if (this.h && this.s.mode !== 'rebuild') this.persist()
    this.dispose()
    this.s.mode = 'recover'
    this.s.reboots++
    this.log('重启后输出锁定，等待核验及重新授权')
    this.persist()
  }
  make(spec) {
    return new Duty(spec)
  }
  start() {
    const s = this.s
    guard(['ready', 'paused', 'recover'].includes(s.mode), '当前不可执行')
    if (s.mode === 'recover' && s.active) {
      this.h = this.make(s.active.spec)
      this.h.start()
      this.replay = 0
      s.mode = 'rebuild'
      this.save(s)
      return
    }
    s.mode = 'run'
    this.log('已授权本次排程')
    if (!this.h) this.begin()
    else this.persist()
  }
  begin() {
    const s = this.s,
      p = s.power
    const plan = select(s.queue, s.clock)
    if (!plan) {
      s.mode = 'done'
      this.log('本次排程完成')
      this.persist()
      return
    }
    if (p.health < 70) return this.fail('电池健康度低于运行门限，请检修')
    try {
      sleep(s, plan.now)
    } catch (e) {
      return this.fail(e.message)
    }
    if (p.health < 70) return this.fail('休眠后电池健康度不足，请检修')
    const job = plan.next
    const fault = s.done.length ? 'normal' : s.fault
    const spec = {
      seed: s.seed + s.done.length,
      known: s.known,
      bay: s.bay,
      box: s.box,
      to: job.to,
      soc: p.soc,
      temp: p.temp,
      health: p.health,
      fault,
    }
    this.h = this.make(spec)
    this.h.start()
    this.count = 0
    s.active = { job, spec }
    this.log(job.id + ' · ' + rooms[job.to] + ' 往返 · ' + policy(p))
    this.persist()
  }
  fail(why, manual = false) {
    const s = this.s
    if (s.mode === 'rebuild') this.dispose()
    if (this.h && !this.h.result) this.h.stop(why)
    s.mode = manual ? 'stop' : 'help'
    s.alarm = {
      id: randomUUID(),
      text: why,
      job: s.active?.job.id || '待派发',
      at: s.clock + (this.h?.time || 0),
      ack: false,
      held: !!(this.h?.lifting || s.active?.frame?.load),
    }
    this.log(why)
    this.persist()
  }
  pause() {
    guard(this.s.mode === 'run', '当前不可暂停')
    this.s.mode = 'paused'
    this.log('暂停仿真')
    this.persist()
  }
  ack(id) {
    guard(this.s.alarm?.id === id && !!id, '求助编号失效')
    this.s.alarm.ack = true
    this.log('已收到求助回执，继续锁停')
    this.persist()
  }
  tick() {
    const s = this.s,
      h = this.h
    if (s.mode === 'rebuild') {
      if (this.replay < s.active.steps) {
        h.tick()
        this.replay++
        return
      }
      if (signature(h) !== s.active.proof || !h.active) return this.fail('重建快照与持久化断点冲突，拒绝继续')
      this.count = this.replay
      s.mode = 'run'
      this.log('核验通过，仅续接未完成步骤')
      this.persist()
      return
    }
    if (s.mode !== 'run' || !h) return
    const jobs = h.jobs,
      mode = h.dockState,
      n = h.diag.length
    h.tick()
    this.count++
    if (h.pack.on && (!h.drive35.idle || h.held || !h.contact?.closed || !h.aligned))
      return this.fail('充电互锁异常')
    if (h.result === 'stop') return this.fail(h.state)
    if (h.result === 'ok') return this.finish()
    if (
      this.count % (h.parkStep ? 10 : 200) === 0 ||
      jobs !== h.jobs ||
      mode !== h.dockState ||
      n !== h.diag.length
    )
      this.persist()
  }
  finish() {
    const s = this.s,
      h = this.h,
      a = s.active,
      p = s.power,
      j = a.job,
      b = h.pack
    if (
      h.jobs !== 2 ||
      h.ledger.length !== 2 ||
      h.bump ||
      h.drive35.collision ||
      h.ledger.some(
        (e, i) => e.actual !== e.observed || e.to !== rooms[i ? 0 : j.to] + '交付点' || e.uid !== 1,
      ) ||
      s.done.some((t) => t.id === j.id)
    )
      return this.fail('交付一致性检查失败')
    const item = h.items[0].body.translation()
    s.box = { x: item.x, y: -item.z }
    s.known = h.bay
    p.soc = b.soc * 100
    p.temp = b.temp
    p.usage += b.used
    p.input += b.input
    age(p, b.used, h.time / 3600, b.hottest)
    const end = s.clock + h.time
    s.done.push({
      ...j,
      start: s.clock,
      end,
      late: end > j.due,
      steps: this.count,
      distance: h.stats.distance,
      charges: h.cycles.length,
      bay: h.bay,
      diag: h.diag,
      probes: h.probes,
      deliveries: h.ledger,
      soc: p.soc,
      health: p.health,
      collisions: h.bump,
      energyError: b.balance,
    })
    s.queue = s.queue.filter((t) => t.id !== j.id)
    s.last = { frame: h.snapshotFrame(), spec: a.spec, info: { diag: h.diag, probes: h.probes, bay: h.bay } }
    this.log(j.id + ' · 两趟交付已验收')
    s.active = null
    s.clock = end
    this.dispose()
    this.persist()
    this.begin()
  }
  view() {
    const s = this.s,
      a = s.active || s.last
    const live = this.h && s.mode !== 'rebuild' ? this.h : null
    const frame = live?.snapshotFrame() || (a?.frame && { ...a.frame })
    if (frame && ['recover', 'rebuild', 'stop', 'help'].includes(s.mode)) {
      // An interrupted historical charging frame must never look like present output.
      frame.energy = { ...frame.energy, on: false, a: 0, w: 0, stage: '隔离' }
    }
    const info = live
      ? { jobs: live.jobs, diag: live.diag, probes: live.probes, bay: live.bay, state: live.state }
      : a?.info
    const delivered = s.done.length * 2 + (s.active ? info?.jobs || 0 : 0)
    const power = live ? live.pack.snapshot() : frame?.energy
    return {
      id: s.id,
      mode: s.mode,
      options: {
        preferred: s.preferred,
        days: s.days,
        frequency: s.frequency,
        soc: s.power.soc,
        health: s.power.health,
        bay: s.bay,
        fault: s.fault,
      },
      clock: s.clock + (s.active ? frame?.time || 0 : 0),
      reboots: s.reboots,
      replay: this.replay,
      steps: s.active?.steps,
      alarm: s.alarm,
      policy: policy(s.power),
      power: {
        ...s.power,
        ...power,
        usage: s.power.usage + (s.active ? power?.used || 0 : 0),
        cumulativeInput: s.power.input + (s.active ? power?.input || 0 : 0),
        on: !!(s.mode === 'run' && live?.pack.on),
      },
      delivered,
      total: (s.done.length + s.queue.length) * 2,
      queue: s.queue,
      job: s.active?.job,
      done: s.done.length,
      info,
      logs: s.logs.slice(0, 12),
      config: a ? configFor(a.spec) : null,
      frame,
    }
  }
}
