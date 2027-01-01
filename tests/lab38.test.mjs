import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { examples, parse, setup, literal } from '../web/plan38.mjs'
import { Grid38, lidar } from '../web/mapping38.mjs'
import { Controller, initial } from '../tools/sim38/controller.mjs'
import { journal } from '../tools/sim37/store.mjs'
import { Service38 } from '../web/service38.mjs'
import { dist, plan } from '../web/sim.mjs'
import { dock } from '../web/world34.mjs'
import { ID } from '../web/station36.mjs'
import { observeBadge } from '../web/follow38.mjs'

test('38 · 拆解中文、引用前件、拒绝不明确或相互冲突的授权', () => {
  for (const text of Object.values(examples)) assert.ok(setup({ text }).steps.length)
  for (const text of Object.values(examples)) assert.ok(setup({ text, move: true }).scene)
  const tagged = setup({ text: examples.follow, tag: '01101', guest: true })
  assert.ok(!tagged.scene.badges.includes(tagged.tag))
  const [a, b, c] = parse('小砾，先找到我的茶叶罐，再把它送到书房，最后回到客厅。')
  assert.deepEqual([a.kind, b.query, b.to, c.kind], ['find', a.query, 3, 'home'])
  assert.equal(literal(b.query, {}), '绿色圆罐')
  for (const text of [
    '把它送到卧室',
    '把蓝盒送到楼下',
    '不要把蓝盒送到书房',
    '找到绿罐，再把它送到厨房，然后急停',
    '回客厅，'.repeat(9),
    '请用左臂把托盘搬到厨房',
    '跟着我，然后整理桌面',
    '回桩，回桩',
  ])
    assert.throws(() => setup({ text }), text)
})
test('38 · 栅格由测距更新，未知区保留，平移旋转后的估计与桩体一致', () => {
  const m = new Grid38(),
    plate = { x: 3.1, y: 2, a: 1.18 },
    p = { x: plate.x + 1.4 * Math.cos(plate.a), y: plate.y + 1.4 * Math.sin(plate.a), a: 0.1 }
  assert.equal(m.render().coverage, 0)
  const result = m.integrate(p, lidar(p, [], plate, 1080), [])
  assert.ok(
    result.some((q) => dist({ x: q.x - 0.91 * Math.cos(q.a), y: q.y - 0.91 * Math.sin(q.a) }, plate) < 0.015),
  )
  const r = m.render()
  assert.equal(r.cells.length, 4320)
  assert.ok(['#', '?', '.'].every((t) => r.cells.includes(t)))
  assert.equal(r.scans, 1)
})
test('38 · 桩位约束与不可达案例的独立路径核查', () => {
  const text = '找到充电桩'
  for (const mount of [
    { x: 0.01, y: 2, angle: 0 },
    { x: 6.25, y: 4.92, angle: -88 },
    { x: 1.43, y: 1.57, angle: 0 },
  ])
    assert.throws(() => initial({ text, mount }))
  const mount = { x: 5.29, y: 3.44, angle: 32 },
    a = (mount.angle * Math.PI) / 180
  const h = new Service38(setup({ text, mount }))
  try {
    const goal = { x: mount.x + 0.91 * Math.cos(a), y: mount.y + 0.91 * Math.sin(a) }
    assert.equal(plan(dock, goal, h.costMap()).path.length, 0)
  } finally {
    h.dispose()
  }
})
test('38 · 标记无深度时不能授权跟随', () => {
  const w = 320,
    h = 160,
    rgba = new Uint8Array(w * h * 4).fill(255),
    depth = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) if ([46, 47, 48, 270, 271, 272].includes(i % w)) rgba[4 * i] = 0
  assert.deepEqual(observeBadge({ rgba, w, h, depth, f: 1000, pose: {} }), [])
})
test('38 · SQLite 持久化、过期淘汰、暂停与重启后隔离，核验冲突拒绝执行', () => {
  mkdirSync('tmp', { recursive: true })
  const file = mkdtempSync('tmp/test38-') + '/state.db'
  const sample = { x: 6.7, y: 1.98, top: 0.4, room: '厨房', color: '绿', confidence: 0.98, seen: Date.now() }
  const s = initial(
    { text: examples.find },
    { archive: { memory: { 绿色圆罐: sample, 旧物: { ...sample, seen: 1 } } } },
  )
  let db = journal(file, () => s)
  const c = new Controller(db.read(), db.save)
  assert.deepEqual(c.view().memory, { 绿色圆罐: sample })
  c.start()
  for (let i = 0; i < 320; i++) c.tick()
  c.pause()
  const at = c.h.time
  c.tick()
  assert.equal(c.h.time, at)
  c.dispose()
  db.close()
  db = journal(file)
  const restored = new Controller(db.read(), db.save)
  assert.equal(restored.s.mode, 'recover')
  assert.equal(restored.h, null)
  assert.equal(restored.view().power.on, false)
  restored.s.active.proof = 'mismatch'
  restored.start()
  for (let i = 0; i < 400; i++) restored.tick()
  assert.equal(restored.s.mode, 'help')
  assert.match(restored.s.alarm.text, /冲突/)
  restored.dispose()
  db.close()
})
test('38 · 联网等待时物理时钟停止，急停撤销模型请求', async () => {
  let signal
  const c = new Controller(
    initial({ text: examples.open, cloud: true }),
    () => {},
    async (f, q, s) => {
      signal = s
      return new Promise(() => {})
    },
  )
  c.start()
  for (let n = 0; n < 6000 && !c.h.pending; n++) c.tick()
  await Promise.resolve()
  assert.ok(signal)
  const t = c.h.time
  c.tick()
  assert.equal(c.h.time, t)
  c.fail('急停', true)
  assert.equal(signal.aborted, true)
  c.dispose()
})
test('38 · Python 适配器将真实像素编码为 JPEG 并只转发结构化观测，模拟服务不联网', () => {
  const code = `
import io, json, sys, base64
import vision38 as v
v.bridge.settings=lambda:dict(key='test',model='demo')
def mock(c,path,payload):
    jpeg=payload['messages'][1]['content'][0]['image_url']['url']
    assert base64.b64decode(jpeg.split(',')[1]).startswith(bytes([255,216,255]))
    reply=dict(scene='room',command='drive',objects=[dict(name='case',color='blue',match=True,score=.99,bbox_2d=[1,2,300,440])])
    return json.dumps(dict(choices=[dict(message=dict(content=json.dumps(reply)))]))
v.bridge.server.cloud=mock
sys.stdin=io.TextIOWrapper(io.BytesIO(b'{"query":"case"}'+bytes([10])+bytes(640*400*4)))
o=v.run()
assert o['objects'][0]['box']==[1,2,300,440] and 'command' not in o
`
  const res = spawnSync(process.env.PYTHON38 || 'python', ['-X', 'utf8', '-c', code], {
    encoding: 'utf8',
    windowsHide: true,
  })
  assert.equal(res.status, 0, res.stderr)
})
const report = (k) => JSON.parse(readFileSync(new URL('../docs/SIM38/' + k + '.json', import.meta.url)))
test('38 · 全屋作业记录逐条核对交付、记忆、跟随与故障隔离', () => {
  const data = report('home'),
    r = Object.fromEntries(data.map((t) => [t.key, t]))
  assert.equal(data.length, 18)
  assert.ok(data.every((t) => t.pass && (t.status === 'help' || t.result.collisions === 0)))
  assert.equal(r.tidy.reboots, 1)
  assert.deepEqual(
    r.tidy.result.ledger.map((o) => [o.actual, o.to]),
    [
      ['蓝', '书房交付点'],
      ['绿', '厨房交付点'],
    ],
  )
  assert.equal(r.tray.dual, 1)
  assert.equal(r.tray.jobs, 2)
  assert.equal(r.chain.jobs, 3)
  assert.equal(r.recall.hits, 1)
  assert.equal(r.moved.invalid, 1)
  assert.equal(r.moved.answers[0].room, '卧室')
  assert.equal(r.find.answers[0].room, '厨房')
  assert.ok(r.follow.owner.walk > 3 && r.follow.owner.min > 1 && r.follow.owner.max < 1.4)
  assert.equal(r.guest.owner.locks, 0)
  assert.ok(r.lost.owner.locks > 0)
  assert.ok(r.map.low >= 2 && r.map.coverage > 75)
  assert.equal(r.map.charges, 1)
  for (const k of ['blind', 'lost', 'guest', 'conflict', 'arbitrary']) {
    assert.equal(r[k].status, 'help')
    assert.equal(r[k].jobs, 0)
    assert.equal(r[k].charges, 0)
  }
  assert.equal(r.cloudCarry.reboots, 1)
  assert.ok(r.cloudCarry.cloud.some((f) => f.near))
  assert.equal(r.cloudCarry.mockResponses, r.cloudCarry.cloud.length)
  assert.equal(r.cloudCarry.jobs, 1)
})
test('38 · 核对全部桩位三帧编码、触点闭合与充电结束', () => {
  const rows = report('dock')
  assert.equal(rows.length, 8)
  assert.equal(rows.filter((t) => t.status === 'done').length, 7)
  for (const t of rows) {
    assert.ok(t.pass)
    if (t.key === 'dock6') {
      assert.equal(t.charges, 0)
      continue
    }
    assert.deepEqual(t.probes.at(-1).readings, [ID, ID, ID])
    const [cycle] = t.result.charges
    assert.ok(cycle.resumed && cycle.alignments.at(-1).closed && cycle.after > cycle.before)
  }
})
