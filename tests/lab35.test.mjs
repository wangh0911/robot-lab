import test from 'node:test'
import assert from 'node:assert/strict'
import { Family, orders } from '../web/family35.mjs'
import { Drive, actorsAt } from '../web/drive35.mjs'
import { scenario, validate } from '../web/home35.mjs'
import { surface } from '../web/mesh35.mjs'
import { dist } from '../web/sim.mjs'
const setup = (t, id, seed = 35) => {
  const h = new Family(scenario(id, seed), true)
  t.after(() => h.dispose())
  return h
}
const finish = (h) => {
  h.start()
  for (let i = 0; h.active && i < 110000; i++) h.tick()
  return h.result
}
test('仅生成待授权任务，明确复位前不能解除急停', (t) => {
  const h = setup(t, 'two')
  assert.deepEqual(
    orders('小砾，把蓝色方盒送到书房，然后把绿色圆罐送到客厅').map((o) => [o.query, o.to]),
    [
      ['蓝色方盒', 3],
      ['绿色圆罐', 0],
    ],
  )
  assert.throws(() => orders('急停，把物品送到卧室'))
  h.tick()
  assert.equal(h.time, 0)
  h.start()
  h.tick()
  h.paused = true
  h.tick()
  assert.equal(h.time, 0.005)
  h.stop()
  h.tick()
  assert.equal(h.start(), false)
  assert.equal(h.time, 0.005)
})
test('编码器漂移，激光和视觉修正有效，失去定位停止', (t) => {
  const h = setup(t, 'loss')
  assert.equal(finish(h), 'stop')
  assert.match(h.state, /定位超时/)
  const d = new Drive({ x: 2, y: 2, a: 0 }, scenario())
  d.command(0.33, 0.23)
  let p = { x: 2, y: 2, a: 0 }
  for (let i = 0; i < 1600; i++) {
    const { next, enc, gyro } = d.integrate(p, 0.1)
    d.predict(enc, gyro)
    p = next
    d.sample(p, [], [])
  }
  assert.ok(d.fixes > 10 && d.scans > 10)
  assert.ok(dist(p, d.pose) < 0.008)
  assert.ok(dist(p, d.odo) > dist(p, d.pose) * 3)
})
test('交叉轨迹、独立寻物、地图路线与只读姿态快照', (t) => {
  const h = setup(t, 'search')
  const initial = JSON.stringify(h.tape[0])
  assert.equal(finish(h), 'ok', h.state)
  assert.ok(h.drive35.stops > 0)
  assert.equal(h.bump, 0)
  assert.ok(h.drive35.minGap > 0 && h.drive35.max < 0.03)
  assert.ok(h.ledger[0].error < 15)
  assert.equal(h.jobs, 1)
  assert.equal(h.ledger[0].actual, '蓝')
  assert.ok(h.searches > 1)
  assert.equal(JSON.stringify(h.tape[0]), initial)
  assert.equal(h.tape.at(-1).jobs, 1)
  assert.equal(actorsAt(h.cfg, 0).length, 0)
})
test('副臂独立接触与连续刚体交付', (t) => {
  const h = setup(t, 'two')
  const bodies = h.items.map((t) => t.body)
  assert.equal(finish(h), 'ok', h.state)
  assert.equal(h.dual, 1)
  assert.deepEqual(
    h.ledger.map((t) => t.arm),
    [0, 1],
  )
  assert.equal(h.jobs, 2)
  assert.ok(h.items.every((t, i) => t.body === bodies[i] && t.supported))
  assert.ok(h.ledger.every((t) => t.error < 15))
  assert.ok(h.tape.some((f) => f.load && f.arms.every((a) => a.gap < 0.8)))
})
test('复位原遮挡物需要原刚体，临时点占用时不强放', (t) => {
  const h = setup(t, 'restore')
  assert.equal(finish(h), 'ok', h.state)
  const [tmp, job, back] = h.ledger
  assert.equal(tmp.uid, back.uid)
  assert.notEqual(job.uid, tmp.uid)
  assert.equal(h.restored, 1)
  assert.ok(back.error < 15)
})
test('旧记忆失效时扩大搜索，同色冲突不抓取', (t) => {
  const h = setup(t, 'memory')
  assert.equal(finish(h), 'ok', h.state)
  assert.equal(h.invalidated, 1)
  assert.equal(h.memory['蓝色方盒'].room, '书房')
  const b = setup(t, 'ambiguous')
  assert.equal(finish(b), 'stop')
  assert.equal(b.jobs, 0)
  assert.match(b.state, /相似/)
})
test('路线阻断后重新规划，无路可走时停止', (t) => {
  const h = setup(t, 'replan')
  assert.equal(finish(h), 'ok', h.state)
  assert.ok(h.drive35.reroutes > 0)
  const b = setup(t, 'random', 21)
  assert.equal(finish(b), 'stop')
  assert.equal(b.jobs, 0)
})
test('模糊的远距圆罐近距复查', (t) => {
  const h = setup(t, 'random', 322)
  assert.equal(finish(h), 'ok', h.state)
  assert.equal(h.ledger[0].actual, '绿')
})
test('场景校验拒绝越界、起点被占、非法负载与坏模型', () => {
  const c = scenario()
  c.items[0].x = -1
  assert.throws(() => validate(c))
  const a = scenario()
  a.items[0].g = 901
  assert.throws(() => validate(a))
  const b = scenario()
  b.furniture.push({ x: 1, y: 1, w: 1, h: 1, z: 1, name: '柜' })
  assert.throws(() => validate(b))
  assert.throws(() => surface(new ArrayBuffer(100)))
  const stl = new ArrayBuffer(134),
    data = new DataView(stl)
  data.setUint32(80, 1, true)
  ;[0, 0, 0, 1, 0, 0, 0, 1, 1].forEach((x, i) => data.setFloat32(96 + i * 4, x, true))
  assert.equal(surface(stl).length, 9)
})
const answer = (h, match = true) => {
  const g = h.hits.find((o) => o.color === '蓝'),
    [x, y, w, l] = g.rect
  return {
    objects: [
      {
        name: '目标',
        score: 0.98,
        match,
        box: [x / 640, y / 400, (x + w) / 640, (y + l) / 400].map((v) => Math.round(v * 999)),
      },
    ],
  }
}
async function runCloud(h) {
  h.start()
  while (h.active) {
    h.tick()
    if (h.pending) await h.pending
  }
}
test('模拟互联网视觉服务，先本地对齐再送达，错误或失联则保持制动', async (t) => {
  const h = setup(t, 'soak')
  h.orders = h.orders.slice(0, 1)
  h.remote = async () => answer(h)
  await runCloud(h)
  assert.equal(h.result, 'ok', h.state)
  assert.equal(h.calls, 2)
  const b = setup(t, 'soak')
  b.remote = async () => {
    throw Error('offline')
  }
  await runCloud(b)
  assert.match(b.state, /联网失败/)
  assert.equal(b.jobs, 0)
  const bad = setup(t, 'soak')
  bad.remote = async () => ({ objects: [{ match: true, score: 0.99, box: [0, 0, 2, 2] }] })
  await runCloud(bad)
  assert.equal(bad.result, 'stop')
  assert.equal(bad.jobs, 0)
})
test('过期回包不可解除急停', async (t) => {
  const h = setup(t, 'soak')
  let resolve
  h.remote = () =>
    new Promise((r) => {
      resolve = r
    })
  h.start()
  while (!h.pending && h.active) h.tick()
  await Promise.resolve()
  const p = h.pending
  h.stop()
  resolve(answer(h))
  await p
  h.tick()
  assert.equal(h.result, 'stop')
  assert.equal(h.jobs, 0)
})
test('双把手托盘始终是同一个组合物，两端释放后仍在支承面上', (t) => {
  const h = setup(t, 'tray'),
    deck = h.deck.body
  assert.equal(finish(h), 'ok', h.state)
  assert.equal(h.deck.body, deck)
  assert.equal(h.jobs, 1)
  assert.ok(h.tape.some((f) => f.deck[1] > 0.09 && f.load))
  assert.ok(deck.translation().y < 0.012)
  assert.ok(h.ledger.length === 2 && h.ledger.every((a) => a.error < 15))
})
test('同色非目标不能代替指定轮廓，双手不得带走未指定的物品', (t) => {
  const c = scenario('two')
  c.items[1].color = '红'
  const h = new Family(c, false)
  t.after(() => h.dispose())
  assert.equal(finish(h), 'stop')
  assert.equal(h.jobs, 0)
  assert.match(h.state, /授权/)
  h.currentQuery = '蓝色方盒'
  assert.throws(() => h.checkCategory({ color: '蓝', kind: '圆罐' }))
})
test('记忆点仅用于优先复查，交付点占用时拒绝放置', (t) => {
  const c = scenario('restore')
  c.items.push({ ...c.items[0], x: c.temp.x, y: c.temp.y, color: '橙' })
  const h = new Family(c, false)
  t.after(() => h.dispose())
  assert.equal(finish(h), 'stop')
  assert.equal(h.jobs, 0)
  assert.match(h.state, /占用/)
})
test('非目标落地物纳入返程避障，贴墙工况右臂侧向接近', (t) => {
  for (const seed of [509, 538, 506]) {
    const h = setup(t, 'clutter', seed)
    assert.equal(finish(h), 'ok', seed + ' ' + h.state)
    assert.equal(h.ledger[0].arm, 1)
    assert.equal(h.ledger[0].uid, 1)
    assert.equal(h.bump, 0)
    if (seed === 538) assert.ok(h.sideApproach)
    if (seed === 509) assert.ok(h.observed.some((b) => b.low))
  }
})
