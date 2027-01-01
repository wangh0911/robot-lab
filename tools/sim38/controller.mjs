import { initial as base, Controller as Parent } from '../sim37/controller.mjs'
import { setup } from '../../web/plan38.mjs'
import { Service38 } from '../../web/service38.mjs'
import { provider, status } from './cloud.mjs'
import { guard } from '../../web/drive35.mjs'
const vision = status()
export function initial(options = {}, last = null, build = setup, Engine = Service38) {
  const archive = last?.archive || { memory: {}, guide: null, map: null }
  const now = Date.now()
  const memory = Object.fromEntries(
    Object.entries(archive.memory).filter(([, t]) => now - t.seen < 30 * 86400000),
  )
  const spec = build(options, memory)
  spec.oldGuide = archive.guide
  spec.responses = []
  const h = new Engine(spec)
  h.dispose()
  const s = base({ soc: spec.scene.energy.soc, health: 100 })
  s.preferences = {
    move: !!options.move,
    guest: !!options.guest,
    lost: !!options.lost,
    blind: !!options.blind,
    label: options.label || '',
    signature: options.signature || '蓝色方盒',
    tag: spec.tag,
  }
  s.home = spec
  s.text = options.text || '把桌上的物品按类别收好，然后回客厅'
  s.archive = { ...archive, memory }
  s.generation = 38
  return s
}
export function preview(s, Engine = Service38) {
  const h = new Engine(s.home)
  try {
    return { frame: h.snapshotFrame(), config: h.cfg }
  } finally {
    h.dispose()
  }
}
export class Controller extends Parent {
  constructor(s, save, bridge = provider, generation = 38) {
    guard(s.generation === generation, '家庭任务记录版本错误')
    super(s, save)
    this.bridge = bridge
  }
  make(spec) {
    return new Service38(spec, this.bridge)
  }
  begin() {
    const s = this.s
    this.h = this.make(s.home)
    this.count = 0
    s.active = { spec: s.home, job: s.queue[0] }
    this.h.start()
    this.log('家庭服务计划已授权')
    this.persist()
  }
  persist() {
    const s = this.s
    if (this.h?.pending && !this.h.resumeCloud && ['run', 'paused'].includes(s.mode)) return
    if (this.h && s.mode !== 'rebuild') s.observation = this.h.summary()
    super.persist()
  }
  tick() {
    const h = this.h
    if (h) {
      h.reconstruct = this.s.mode === 'rebuild'
      if (h.pending && !h.resumeCloud) return
    }
    super.tick()
  }
  finish() {
    const s = this.s,
      h = this.h
    if (
      h.bump ||
      h.drive35.collision ||
      h.finished.length !== h.spec.steps.length ||
      h.ledger.some((t) => t.actual !== t.observed)
    )
      return this.fail('任务验收不一致')
    const summary = h.summary()
    s.archive.memory = h.memory
    if (h.lockedGuide) s.archive.guide = h.lockedGuide
    if (
      h.spec.steps.some((t) => t.kind === 'map') ||
      !s.archive.map ||
      summary.map.coverage > s.archive.map.coverage
    )
      s.archive.map = summary.map
    s.observation = summary
    s.last = {
      frame: h.snapshotFrame(),
      spec: h.spec,
      info: { diag: h.diag, probes: h.probes, state: h.state },
    }
    s.done.push({
      title: s.text,
      seconds: h.time,
      steps: this.count,
      distance: h.stats.distance,
      waits: h.drive35.stops,
      jobs: h.jobs,
      charges: h.cycles,
      ledger: h.ledger,
      collisions: h.bump,
      wh: h.pack.used,
    })
    s.queue = []
    s.active = null
    s.mode = 'done'
    this.log('任务通过验收，更新长期记忆')
    s.clock += h.time
    this.dispose()
    this.persist()
  }
  view() {
    const s = this.s,
      v = super.view(),
      live = s.mode !== 'rebuild' ? this.h : null
    v.preferences = s.preferences
    v.generation = s.generation
    v.text = s.text
    v.vision = vision
    v.service = live?.summary() ||
      s.observation || { steps: s.home.steps, focus: 0, finished: [], map: s.archive.map }
    v.config = s.home.scene
    v.memory = live?.memory || s.archive.memory
    v.delivered = v.service.finished.length
    v.total = s.home.steps.length
    v.useVision = s.home.cloud
    v.metrics = {
      distance: live?.stats.distance ?? s.done[0]?.distance ?? 0,
      items: live?.ledger.length ?? s.done[0]?.ledger.length ?? 0,
    }
    return v
  }
}
