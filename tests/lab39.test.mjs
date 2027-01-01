import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { examples, prepare, validateProposal } from '../web/plan39.mjs'
import { Frontier, scanMatcher } from '../web/explore39.mjs'
import { Controller, initial } from '../tools/sim39/controller.mjs'
import { Assistant } from '../tools/sim39/assist.mjs'
import { lidar } from '../web/mapping38.mjs'
const load = (k) => JSON.parse(readFileSync(new URL('../docs/SIM39/' + k + '.json', import.meta.url)))
test('39 中文计划识别前件、并列目标和分区收纳', () => {
  for (const text of Object.values(examples)) assert.ok(prepare({ text }).steps.length)
  const x = prepare({ text: examples.mission })
  assert.deepEqual(
    x.steps.map((t) => t.kind),
    ['find', 'deliver', 'home'],
  )
  assert.equal(x.steps[1].query, x.steps[0].query)
  const y = prepare({ text: '请把蓝色方盒和绿色圆罐分别送到书房和客厅' })
  assert.deepEqual(
    y.steps.map((t) => t.query),
    ['蓝色方盒', '绿色圆罐'],
  )
  assert.deepEqual(
    y.steps.map((t) => t.to),
    [3, 0],
  )
  for (const text of ['放到客厅', '不准跟我走', '不要把茶叶罐送到卧室', '如果有杯子就拿来'])
    assert.throws(() => prepare({ text }))
})
test('39 云端只生成待确认草案，拒绝额外目的地、额外动作、重复作业与字段注入', async () => {
  const text = '帮我找到茶叶罐，带到书房'
  const steps = ['找到茶叶罐', '把茶叶罐送到书房']
  const a = new Assistant(async () => ({ steps }))
  assert.deepEqual(await a.handle({ op: 'plan', text }, { mode: 'ready' }), { text: steps.join('，') })
  for (const obj of [
    { steps: ['把茶叶罐送到厨房'] },
    { steps: ['回桩'] },
    { steps: ['找到电视'] },
    { steps: ['找到茶叶罐', '找到茶叶罐'] },
    { steps, motor: 1 },
    { steps: ['全屋建图，跟我走'] },
  ])
    assert.throws(() => validateProposal(text, obj))
})
test('39 模拟人脸向量仅本进程有效，换计划、异人、删除和超时均不能沿用', async () => {
  const a = new Assistant(async (_, q) => ({
    single: true,
    vector: Array.from({ length: 128 }, (_, i) => Number(i === +q.jpeg)),
  }))
  const s = { id: 'home', mode: 'ready' }
  await assert.rejects(a.handle({ op: 'verify', jpeg: '0' }, s))
  await a.handle({ op: 'enroll', jpeg: '0' }, s)
  await a.handle({ op: 'verify', jpeg: '0' }, s)
  assert.ok(a.verified(s.id) && !a.verified('other'))
  a.until = 0
  assert.ok(!a.verified(s.id))
  await assert.rejects(a.handle({ op: 'verify', jpeg: '1' }, s))
  assert.ok(!a.verified(s.id))
  await a.handle({ op: 'clear' }, s)
  assert.equal(a.vector, null)
})
test('39 未知栅格不通行，扫描定位不读取真值地图和天花板坐标', () => {
  const m = new Frontier(),
    p = { x: 1.43, y: 1.57, a: 0 }
  assert.equal(m.choose(p), null)
  assert.throws(() => m.update(p, [NaN]))
  const plate = { x: 1.08, y: 4.08, a: 0 }
  const ranges = lidar(p, [], plate, 540)
  m.update(p, ranges)
  assert.ok(m.choose(p).length > 1)
  const d = { pose: { ...p }, scans: 0, age: 1 }
  scanMatcher().call(d, {
    ranges: lidar(p, [], plate, 36),
    get camera() {
      throw Error('unexpected')
    },
  })
  assert.equal(d.scans, 1)
})
test('39 编辑器拒绝重叠、越界与不支持的物品，户型长期记忆隔离', () => {
  const edit = { type: '边柜', w: 0.4, h: 0.4 }
  for (const e of [
    { ...edit, x: 1.43, y: 1.57 },
    { ...edit, x: -1, y: 1 },
    { ...edit, x: 0.3, y: 1 },
    { type: 'item', color: '绿', x: 3, y: 1 },
  ])
    assert.throws(() => initial({ edits: [e] }))
  const s = initial({ text: examples.find, layout: 2 })
  s.homes[2] = {
    memory: { known: { seen: Date.now(), x: 1, y: 1 }, old: { seen: 1 } },
    history: [{ seen: 1 }],
    map: null,
    guide: null,
  }
  const reload = initial({ layout: 2 }, JSON.parse(JSON.stringify(s)))
  assert.deepEqual(Object.keys(reload.archive.memory), ['known'])
  assert.deepEqual(reload.archive.history, [])
  assert.deepEqual(initial({ layout: 3 }, s).archive.memory, {})
})
test('39 实时空白地图开始，无预设搜索点也可探索；断点核对后完成且不触发已知地图定位', () => {
  const s = initial()
  s.home.scene.points = [{ x: 0.1, y: 0.1 }]
  let snap
  const save = (s) => (snap = JSON.parse(JSON.stringify(s)))
  let c = new Controller(s, save)
  c.start()
  for (let i = 0; i < 1600; i++) c.tick()
  assert.equal(c.h.drive35.fixes, 0)
  assert.ok(c.view().sensors.ranges.length === 36)
  c.interrupt()
  c = new Controller(snap, save)
  assert.equal(c.s.mode, 'recover')
  c.start()
  for (let i = 0; i < 40000 && ['rebuild', 'run'].includes(c.s.mode); i++) c.tick()
  assert.equal(c.s.mode, 'done', c.s.alarm?.text)
  assert.equal(c.s.observation.exploration.fixes, 0)
  assert.equal(c.s.done[0].collisions, 0)
  assert.ok(c.s.homes[0].map.frontiers.length >= 2)
  c.dispose()
})
test('39 逐项核对四户型、遮挡恢复、断网、移位和双臂载荷', () => {
  const r = load('home'),
    v = Object.fromEntries(r.map((t) => [t.key, t]))
  assert.equal(r.length, 25)
  assert.equal(r.filter((t) => t.status === 'done').length, 20)
  for (const t of r) assert.ok(t.pass && (t.status === 'help' || t.result.collisions === 0))
  for (let i = 0; i < 4; i++) {
    const x = v['layout' + i].exploration
    assert.ok(x.peakMm < 50 && x.scans > 100 && x.fixes === 0 && x.stops > 0)
  }
  assert.ok(v.follow.owner.walk > 3 && v.follow.owner.miss === 0)
  assert.equal(v.brief.owner.reacquired, 1)
  assert.equal(v.exploreDeliver.jobs, 1)
  assert.equal(v.map.charges, 1)
  assert.equal(v.tray.dual, 1)
  assert.ok(v.tidy.grips[0].preload > v.tidy.grips[1].preload)
  assert.equal(v.cloudCarry.cloud.length, 2)
  assert.equal(v.cloudCarry.mockResponses, 2)
  assert.equal(v.moved.invalid, 1)
  assert.ok(v.moved.history.some((t) => t.changed && t.room === '卧室'))
  for (const k of ['arbitrary', 'conflict', 'guest', 'lost', 'blind']) assert.equal(v[k].status, 'help')
})
test('39 随机场景、72 小时调度、ROS 消息和语音测试报告完整性', () => {
  const sweep = load('sweep'),
    soak = load('soak'),
    ros = load('ros'),
    profile = load('profile')
  assert.equal(new Set(sweep.rows.map((t) => t.seed)).size, 1000)
  assert.ok(sweep.rows.every((r) => r.clearance >= 0.42 && r.stops > 0 && r.free >= 95))
  assert.equal(soak.hours, 72)
  assert.equal(soak.log.length, 12)
  assert.ok(soak.charges > 0 && soak.entries >= 20 && soak.log.every((t) => !t.collisions && t.soc > 12))
  assert.equal(ros.cdrMessages, profile.frames * 3)
  assert.equal(profile.speech.length, 6)
  for (const t of profile.speech) assert.ok(t.phrase === t.heard && t.confidence > 0.6)
})
