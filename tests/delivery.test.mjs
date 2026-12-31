import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, dist, ray } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery, point } from '../web/delivery.mjs'
function setup(t, mcu = false) {
  const r = new Robot({ mcu })
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  // Unit-test double. Actual WebGL frames and inference are tested in vision.mjs.
  r.vision = () =>
    r.jobs.items.flatMap((t) => {
      const p = point(t),
        a = Math.atan2(p.y - r.p.y, p.x - r.p.x),
        d = dist(p, r.p)
      if (
        d > 3.65 ||
        Math.cos(a - r.p.a - (r.pan * Math.PI) / 180) < 0.88 ||
        ray(r.p, a, r.world).d < d
      )
        return []
      return [{ ...p, key: t.key, score: 0.99, peak: t.shape.h, dx: t.shape.w, dy: t.shape.d }]
    })
  r.sense()
  t.after(() => r.physics.dispose())
  return r
}
function run(r, until = () => !r.mission, limit = 11000) {
  for (let i = 0; i < limit; i++) {
    if (until()) return
    r.step(0.02)
  }
  assert.fail(r.jobs.phase + ' timeout')
}
function check(r) {
  const j = r.jobs
  assert.match(j.phase, /配送完成/)
  assert.equal(r.physics.collisions, 0)
  assert.ok(j.target.supported)
  assert.ok(!j.target.held)
  assert.ok(dist(point(j.target), j.zone) < 0.01)
  assert.equal(r.left, 0)
  assert.equal(r.right, 0)
  assert.equal(j.busy, false)
}
test('自由摆放、重定位、擦除、拒绝无效指令', (t) => {
  const r = setup(t),
    j = r.jobs
  j.place('绿', { x: 2, y: 2 })
  j.place('绿', { x: 2.1, y: 2.35 })
  j.place('黄', { x: 2.1, y: 2.35 })
  j.place('黄', r.p)
  assert.equal(j.items.length, 1)
  assert.ok(dist(point(j.items[0]), { x: 2.1, y: 2.35 }) < 0.001)
  assert.match(r.command('把绿色方块送到三号点'), /先在地图/)
  j.place('三', { x: 4.8, y: 2.15 })
  j.place('障碍', { x: 4.8, y: 2.15 })
  assert.equal(r.extra.length, 0)
  j.place('障碍', { x: 2.6, y: 1.2 })
  assert.equal(r.extra.length, 1)
  j.place('擦除', { x: 2.6, y: 1.2 })
  assert.equal(r.extra.length, 0)
  r.command('不要把绿色方块送到三号点')
  assert.equal(r.mission, null)
  j.place('擦除', { x: 2.1, y: 2.35 })
  assert.equal(j.items.length, 0)
})
test('示例配送，运输中发现新增障碍，保留夹持，重新授权绕行', (t) => {
  const r = setup(t),
    j = r.jobs
  j.sample()
  assert.match(r.command('小丽把红色方块送到一号店'), /已授权/)
  run(r, () => j.step === 'carry')
  assert.equal(j.target.contacts, 2)
  assert.ok(j.target.body.translation().y > 0.23)
  const original = r.path
  for (let i = 0; i < 65; i++) r.step(0.02)
  j.place('障碍', { x: 2.46, y: 3.85 })
  assert.equal(j.paused, true)
  assert.notDeepEqual(r.path, original)
  const p = { ...r.p }
  for (let i = 0; i < 90; i++) r.step(0.02)
  assert.ok(dist(r.p, p) < 0.002)
  assert.ok(j.target.held)
  r.emergency()
  r.command('继续配送')
  assert.equal(r.mission, null)
  r.reset()
  r.command('小砾，继续配送')
  run(r)
  check(r)
  assert.match(r.command('把蓝色方块送到一号点'), /已有物品/)
})
test('蓝块起始不可见，换位发现后交付', (t) => {
  const r = setup(t),
    j = r.jobs
  j.sample()
  r.command('小砾，找到蓝色方块并送到二号点')
  run(r, () => j.step === 'explore')
  assert.equal(j.target, null)
  run(r)
  assert.equal(j.target.key, '蓝')
  check(r)
})
test('封路时不抓取，未找到时有限搜索后停车', (t) => {
  const r = setup(t),
    j = r.jobs
  j.place('红', { x: 2.3, y: 2.5 })
  j.place('一', { x: 6.6, y: 3.85 })
  for (const y of [0.65, 1.35, 2.05, 2.75, 3.45, 4.15, 4.85]) j.place('障碍', { x: 2.68, y })
  r.command('把红色方块送到一号点')
  run(r)
  assert.match(j.phase, /不可达/)
  assert.ok(!j.target.held)
  r.command('把黄色方块送到一号点')
  run(r)
  assert.match(j.phase, /未找到/)
  assert.equal(r.left, 0)
  assert.equal(r.right, 0)
})

for (const [key, name, num] of [
  ['杯', '杯子', '一'],
  ['盒', '盒子', '二'],
])
  test(name + '物理抓放', (t) => {
    const r = setup(t),
      j = r.jobs
    j.sample(true)
    r.command('小砾把' + name + '送到' + num + '号点')
    run(r)
    console.log(j.phase, j.grip, j.stroke)
    check(r)
  })
test('视觉不可用、近距二次检查丢失时禁止夹取', (t) => {
  const r = setup(t),
    j = r.jobs
  j.sample(true)
  const sensor = r.vision
  r.vision = null
  assert.match(r.command('把杯子送到一号点'), /相机/)
  r.vision = () => (j.step === 'check' ? [] : sensor())
  r.command('把杯子送到一号点')
  run(r)
  assert.match(j.phase, /复核未通过/)
  assert.equal(j.target.contacts, 0)
})

for (const [name, score, shift] of [
  ['分数仍低', 0.91, 0],
  ['位置跳变', 0.99, 0.032],
  ['复核一致', 0.99, 0],
]) {
  test('电控模式停车重瞄一次 · ' + name, (t) => {
    const r = setup(t, true),
      j = r.jobs
    j.sample(true)
    const sensor = r.vision
    let first,
      count = 0
    r.vision = () => {
      const hits = sensor()
      if (j.step !== 'check') return hits
      count++
      if (!first) first = { ...r.truth }
      assert(dist(first, r.truth) < 0.001)
      return hits.map((h) => ({
        ...h,
        score: count === 1 ? 0.9 : score,
        x: h.x + (count === 1 ? 0 : shift),
      }))
    }
    r.command('把杯子送到一号点')
    run(r)
    assert.equal(count, 2)
    if (score >= 0.92 && !shift) check(r)
    else {
      assert.match(j.phase, /复核未通过/)
      assert.equal(j.target.contacts, 0)
      assert(!r.mcu.active)
    }
  })
}
