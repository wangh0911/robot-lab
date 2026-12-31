import { test } from 'node:test'
import assert from 'node:assert/strict'
import { House, rooms, archive } from '../web/house13.mjs'
import sample from '../web/example13.mjs'
import { dist } from '../web/sim.mjs'
import { at, FREE } from '../web/grid-path.mjs'
function make(t, data = sample) {
  const h = new House(data)
  t.after(() => h.dispose())
  return h
}
function steps(h, n) {
  for (let i = 0; i < n; i++) h.step()
}
function finish(h) {
  assert.ok(h.busy)
  for (let i = 0; i < 8500 && h.busy; i++) h.step()
  assert.ok(!h.busy && h.ready)
  assert.equal(h.contacts + h.r.physics.collisions, 0)
}
test('fresh home requires survey, builds from scans, saves static grid only', (t) => {
  const h = make(t, null)
  assert.ok(h.r.slam.percent < 40)
  assert.throws(() => h.save())
  h.command('授权去厨房')
  assert.ok(!h.busy)
  h.command('授权全屋建图')
  assert.throws(() => h.save())
  finish(h)
  assert.deepEqual(h.visited, ['厨房', '书房', '卧室', '客厅'])
  const data = h.save()
  assert.ok(archive(data).percent > 78)
  assert.deepEqual(Object.keys(JSON.parse(data)).sort(), [
    'cell',
    'cols',
    'edges',
    'grid',
    'rows',
    'time',
    'version',
  ])
  const reboot = make(t, data)
  assert.ok(reboot.ready && !reboot.busy)
  assert.ok(dist(reboot.r.truth, reboot.r.p) < 0.005)
})
test('bad maps and disconnected room do not replace active map', (t) => {
  const h = make(t)
  const d = JSON.parse(sample),
    i = at(rooms.厨房.x, rooms.厨房.y)
  d.grid = d.grid.slice(0, i) + '0' + d.grid.slice(i + 1)
  for (const data of ['{', '{}', JSON.stringify(d)]) assert.throws(() => h.load(data))
  assert.ok(h.ready && !h.busy && h.reference === sample)
})
test('authorization is scoped to one room, loss of pose or emergency invalidates it', (t) => {
  const h = make(t)
  for (const q of [
    '去厨房',
    '请不要授权去卧室',
    '小砾，授权去书房然后去厨房',
    '授权行驶',
    '授权去阳台',
  ]) {
    h.command(q)
    assert.ok(!h.busy)
  }
  assert.equal(h.destination, '厨房')
  h.command('小丽，授权去厨房')
  h.command('授权去卧室')
  assert.ok(h.busy && h.destination === '厨房')
  assert.throws(() => h.load(sample))
  steps(h, 25)
  for (const name of Object.keys(rooms)) {
    h.moveTo(name)
    assert.ok(h.r.slam.lost && !h.busy)
    h.command('授权去厨房')
    assert.ok(!h.busy)
    steps(h, 24)
    assert.ok(h.ready && !h.busy)
    assert.ok(dist(h.r.truth, h.r.p) < 0.003)
    const a = h.r.p.a - h.r.truth.a
    assert.ok(Math.cos(a) > 0.9999)
  }
  h.command('授权去厨房')
  h.command('急停')
  h.command('授权去厨房')
  assert.ok(h.r.lock && !h.busy)
  h.r.reset()
  assert.ok(!h.busy)
  h.command('授权去客厅')
  h.r.losePosition()
  steps(h, 25)
  assert.ok(!h.busy && h.ready && !h.task)
})
test('failed matching keeps drive inhibited until valid scan arrives', (t) => {
  const h = make(t)
  const read = h.r.measurements
  h.r.measurements = () => ({
    ranges: new Float32Array(360).fill(4.2),
    lower: new Float32Array(360).fill(1),
  })
  h.moveTo('卧室')
  steps(h, 80)
  h.command('授权去书房')
  assert.ok(!h.busy && !h.ready && h.r.slam.lost)
  h.r.measurements = read
  steps(h, 60)
  assert.ok(!h.busy && h.ready)
})
test('crossing pedestrian, yield and detour without painting a persistent obstacle', (t) => {
  const h = make(t)
  h.command('授权去厨房', true)
  finish(h)
  assert.ok(dist(h.r.truth, rooms.厨房) < 0.015)
  assert.ok(h.tracker.count && h.tracker.detours && h.min > 0.6)
  assert.ok(h.samples.some((v) => v[10]))
  const map = archive(h.save())
  assert.equal(map.grid[at(2.72, 1.35)], FREE)
  const rms = (k) => Math.sqrt(h.samples.reduce((s, v) => s + v[k] ** 2, 0) / h.samples.length)
  assert.ok(rms(5) < rms(6) && rms(6) < rms(7))
  assert.equal(h.csv().split('\r\n').length, h.samples.length + 1)
})
test('persistent blockage after detour limit revokes authorization', (t) => {
  const h = make(t)
  h.command('授权去厨房', true)
  h.actor.walking = false
  h.actor.x = h.r.p.x + 0.74
  h.actor.y = h.r.p.y
  h.tracker.detours = 2
  steps(h, 500)
  assert.ok(h.tracker.blocked && !h.busy && !h.task)
  assert.equal(h.contacts, 0)
})
