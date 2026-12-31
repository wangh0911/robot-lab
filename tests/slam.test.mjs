import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Robot, clearance, dist, ray, CLEAR } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery } from '../web/delivery.mjs'
import { Slam } from '../web/slam.mjs'
import { at, RANGE, FREE, SOLID, UNKNOWN } from '../web/grid-path.mjs'

function scene(t, withCargo = false) {
  const r = new Robot({ mapping: true })
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  r.sense()
  t.after(() => r.physics.dispose())
  if (withCargo) r.jobs.sample(true)
  tick(r, 25)
  return r
}
function tick(r, count) {
  for (let i = 0; i < count; i++) r.step(0.02)
}
function finish(r, limit = 9500) {
  let min = Infinity,
    worst = 0
  for (let i = 0; i < limit && (r.run || r.mission); i++) {
    r.step(0.02)
    min = Math.min(min, clearance(r.truth, r.world))
    worst = Math.max(worst, dist(r.truth, r.p))
  }
  assert.ok(!r.run && !r.mission, '任务必须有限停止')
  assert.equal(r.physics.collisions, 0)
  assert.equal(r.left, 0)
  assert.equal(r.right, 0)
  assert(min >= CLEAR, '车体净空不足 ' + min)
  return { min, worst }
}
const scan = (p, boxes) =>
  Array.from({ length: 360 }, (_, i) => Math.min(RANGE, ray(p, p.a + (i * Math.PI) / 180, boxes).d))

test('每束只有距离和几何信息，背面障碍、未知目标与低矮货物不能泄漏到规划器', (t) => {
  const r = scene(t)
  const m = r.slam
  assert.equal(m.scan.length, 360)
  assert(m.scan.every((v) => typeof v.hit === 'boolean' && v.d <= RANGE + 0.0001))
  assert.equal(m.grid[at(6.6, 3.85)], UNKNOWN)
  assert.equal(m.grid[at(1.7, 1.55)], FREE)
  assert.equal(m.grid[at(3.74, 2.7)], UNKNOWN)
  assert.equal(m.field().plan(r.p, r.goal).path.length, 0)
  assert(r.partial && m.field().validRoute(r.p, r.path))
  const before = Array.from(r.measurements().ranges)
  r.add({ x: 6.45, y: 3.2 })
  assert.equal(r.extra.length, 1)
  assert.deepEqual(Array.from(r.measurements().ranges), before)
  assert.equal(m.grid[at(6.21, 3)], UNKNOWN)
  assert.equal(r.known.length, 0)
  r.jobs.place('盒', { x: 6.72, y: 1.98 })
  tick(r, 20)
  assert.equal(m.cargo.length, 0)
  r.jobs.place('杯', { x: 2.28, y: 2.64 })
  tick(r, 20)
  assert(m.cargo.length > 0 && m.cargo.every((p) => dist(p, { x: 2.28, y: 2.64 }) < 0.1))
  assert.equal(r.run, null)
  assert(dist(r.truth, { x: 1.35, y: 1.35 }) < 0.00001)
})
test('以单次授权探索未知房间，匹配修正漂移，存档不携带位置并支持异地冷定位', (t) => {
  const r = scene(t)
  const m = r.slam,
    before = m.percent
  assert.match(r.command('小砾，请探索房间'), /授权/)
  const { min, worst } = finish(r)
  const raw = dist(m.odom, r.truth)
  console.log(
    '建图',
    before.toFixed(1),
    m.percent.toFixed(1),
    '净空',
    min,
    '里程偏移',
    raw,
    '最大位置误差',
    worst,
  )
  assert(m.finished && m.stops >= 2 && m.stops <= 18)
  assert(m.percent >= 78 && m.percent < 95)
  assert(m.corrected > 120 && raw > 0.02 && worst < 0.012)
  const end = { ...r.truth }
  tick(r, 50)
  assert(dist(end, r.truth) < 0.002)
  const saved = m.save()
  const obj = JSON.parse(saved)
  assert(!Object.hasOwn(obj, 'pose') && !Object.hasOwn(obj, 'world'))
  for (const pose of [
    { x: 1.35, y: 1.35, a: 0.49 },
    { x: 6.25, y: 3.42, a: -2.1 },
    { x: 2.26, y: 2.17, a: 2.73 },
  ]) {
    const recovered = Slam.restore(saved)
    assert(recovered.lost)
    assert(recovered.locate(scan(pose, r.world)))
    assert(dist(pose, recovered.pose) < 0.015)
    assert(Math.abs(Math.sin(recovered.pose.a - pose.a)) < 0.008)
    assert(Math.cos(recovered.pose.a - pose.a) > 0.99)
  }
  const old = r.slam
  assert.match(r.locate('{"version":-1}'), /无效/)
  assert.equal(r.slam, old)
  assert.match(r.newMap(), /重新建图/)
  assert(r.slam.percent < before + 15)
  assert.match(r.locate(saved), /重新定位/)
  assert(dist(r.p, r.truth) < 0.015)
  assert.equal(r.run, null)
})
test('动态障碍在扫描后改变路径，未改变原目标，本次授权内重新绕行', (t) => {
  const r = scene(t)
  const goal = { ...r.goal }
  r.full = true
  r.command('授权到达')
  tick(r, 15)
  const path = r.path
  r.add({ x: 1.89, y: 2.36 })
  assert.equal(r.slam.replans, 1)
  assert.ok(r.run && r.run.nav)
  assert.notDeepEqual(r.path, path)
  assert.deepEqual(r.goal, goal)
  finish(r)
  assert(dist(r.truth, goal) < 0.035)
  assert.deepEqual(r.goal, goal)
})
test('临时障碍清除后依赖新回波逐步擦除。分段驾驶须重新授权', (t) => {
  const r = scene(t)
  r.command('授权行驶')
  tick(r, 15)
  r.add({ x: 1.89, y: 2.36 })
  assert(!r.run)
  const i = at(1.65, 2.11)
  const observed = []
  for (let j = i - 3; j < i + 8; j++) if (r.slam.grid[j] === SOLID) observed.push(j)
  assert(observed.length >= 2)
  const p = { ...r.truth }
  r.remove()
  tick(r, 60)
  assert(observed.every((i) => r.slam.grid[i] === FREE))
  assert(!r.run && dist(r.truth, p) < 0.001)
})
test('拒绝对称歧义、无效帧和损坏存档，不凭空产生定位', () => {
  const pose = { x: 4, y: 2.7, a: 0 }
  const blank = scan(pose, [])
  const map = new Slam(pose)
  map.update(blank)
  const saved = map.save()
  const recovered = Slam.restore(saved)
  assert.equal(recovered.locate(blank), false)
  assert(recovered.lost)
  assert.equal(recovered.locate(Array(360).fill(RANGE)), false)
  assert.throws(() => recovered.locate(Array(360).fill(NaN)))
  const invalid = JSON.parse(saved)
  invalid.edges[0][2] = 9999999
  assert.throws(() => Slam.restore(JSON.stringify(invalid)))
})
test('无法定位、失联和急停均撤销授权，定位恢复后不续跑', (t) => {
  const r = scene(t)
  r.command('不要开始探索')
  assert.equal(r.run, null)
  r.command('小砾，开始探索')
  tick(r, 65)
  r.losePosition()
  const p = { ...r.truth }
  assert(!r.ready && !r.run)
  r.command('前进')
  r.command('开始探索')
  tick(r, 30)
  assert(dist(p, r.truth) < 0.001)
  assert.match(r.command('重新定位'), /已重新定位/)
  assert(!r.run && r.ready)
  r.command('授权探索')
  tick(r, 20)
  r.fault('sensor', false)
  assert(!r.run && !r.ready)
  r.fault('sensor', true)
  tick(r, 30)
  assert(!r.run && r.ready)
  r.command('授权探索')
  r.emergency()
  r.command('授权探索')
  assert(!r.run && r.lock)
  r.reset()
  assert(!r.run && r.ready)
})
test('杯盒场景可在空手状态探通狭窄通道，不把底盘当作低位障碍', (t) => {
  const r = scene(t, true)
  assert(r.slam.cargo.length && r.slam.cargo.every((p) => dist(p, r.p) > 0.7))
  r.survey()
  finish(r)
  assert(r.slam.finished && r.slam.percent > 76)
  assert(!r.jobs.busy)
})

test('异常测距不污染地图，停车锁定且恢复后重新授权', (t) => {
  const r = scene(t)
  r.survey()
  tick(r, 30)
  const before = r.slam.grid.slice()
  const good = r.measurements.bind(r)
  r.measurements = () => {
    const v = good()
    v.ranges[35] = NaN
    return v
  }
  r.sense()
  assert(!r.run && r.slam.lost)
  assert.deepEqual(r.slam.grid, before)
  assert.match(r.locate(), /无效/)
  r.measurements = good
  assert.match(r.locate(), /已重新定位/)
  assert(!r.run && r.ready)
})
