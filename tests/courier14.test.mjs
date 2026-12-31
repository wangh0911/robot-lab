import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Courier, parseOrder } from '../web/courier14.mjs'
import sample from '../web/example13.mjs'
import { dist } from '../web/sim.mjs'
import { point } from '../web/delivery.mjs'

function setup(t, layout = '日常') {
  const h = new Courier(sample, layout)
  t.after(() => h.dispose())
  return h
}
function runUntil(h, done, max = 14000) {
  for (let i = 0; i < max && !done(); i++) h.step()
  assert.ok(done(), h.messages[0].msg)
}
test('single explicit order required, emergency cannot start a new trip', (t) => {
  const h = setup(t)
  assert.deepEqual(parseOrder('小丽，授权帮我把水杯送到卧室。'), {
    name: '卧室',
    key: '杯',
    authorized: true,
  })
  for (const q of [
    '别授权把盒子送到卧室',
    '把杯子送到书房',
    '授权把杯子和盒子送到客厅',
    '授权把杯子送到阳台',
    '授权去书房',
    '授权把杯子送到厨房再去客厅',
  ]) {
    h.command(q)
    assert.ok(!h.busy && !h.job.busy)
  }
  h.command('急停')
  h.command('授权把盒子送到卧室')
  assert.ok(h.r.lock && !h.busy)
  h.r.reset()
  assert.ok(!h.busy)
})
test('optical search has wall occlusion and detects the shape from pixels', (t) => {
  const h = setup(t),
    r = h.r
  h.edit('杯', { x: 1.7, y: 3.46 })
  r.pan = 81
  r.tilt = -15
  assert.ok(!r.vision().some((v) => v.key === '杯'))
  const p = { x: 2.42, y: 1.34 }
  h.edit('杯', p)
  r.pan = 0
  r.tilt = -27
  const cup = r.vision().find((v) => v.key === '杯')
  assert.ok(cup && cup.score > 0.92 && dist(cup, p) < 0.01)
  h.edit('擦除', p)
  assert.ok(!r.vision().some((v) => v.key === '杯'))
})
test('camera failure stops the mission, invisible targets cannot be picked', (t) => {
  const h = setup(t)
  h.r.vision = () => {
    throw Error('camera')
  }
  h.command('授权把杯子送到客厅')
  h.step()
  assert.ok(!h.busy && !h.job.target && !h.job.lifted && !h.job.success)
  assert.match(h.job.phase, /视觉推理不可用/)
})
test('near verification rejects a size mismatch before lowering', (t) => {
  const h = setup(t, '卧室'),
    j = h.job,
    r = h.r
  const capture = r.vision
  r.vision = () => capture().map((v) => (j.step === 'check' ? { ...v, dx: 0.22 } : v))
  h.command('授权把盒子送到书房')
  runUntil(h, () => !h.busy)
  assert.match(j.phase, /尺寸/)
  assert.ok(!j.lifted && !j.confirmed && !j.target.held)
})
test('delivery survives a loss of localization under load, requires fresh authorization', (t) => {
  const h = setup(t),
    r = h.r,
    j = h.job
  h.command('授权把杯子送到书房', true)
  runUntil(h, () => j.step === 'carry')
  assert.ok(j.target.held && j.target.contacts === 2 && j.confirmed.score > 0.92)
  const start = { ...r.truth }
  h.losePosition()
  assert.ok(r.slam.lost && !h.ready && !h.busy)
  runUntil(h, () => h.ready, 90)
  assert.ok(!h.busy && j.paused && j.target.held && dist(start, r.truth) < 0.005)
  h.command('授权把盒子送到厨房')
  assert.ok(!h.busy && j.key === '杯')
  h.command('授权继续配送')
  runUntil(h, () => !h.busy)
  assert.ok(j.success, j.phase)
  assert.equal(r.physics.collisions + h.contacts, 0)
  assert.ok(j.target.supported && !j.target.held && dist(point(j.target), j.zone) < 0.02)
  assert.ok(j.trace.some((row) => row[9] && row[7]))
  assert.equal(h.csv().split('\r\n').length, j.trace.length + 1)
})
test('loaded carrier waits then routes around persistent pedestrian and releases at custom pad', (t) => {
  const h = setup(t, '卧室'),
    j = h.job
  const p = { x: 6.7, y: 4.43 }
  h.edit('收货点', p)
  assert.deepEqual(j.pads.书房, p)
  h.command('授权把盒子送到书房')
  runUntil(h, () => !h.busy)
  assert.ok(j.success, j.phase)
  assert.ok(j.target.key === '盒' && j.lifted && j.height > 0.19 && j.error < 20)
  assert.ok(h.tracker.detours && h.tracker.count)
  assert.equal(h.contacts + h.r.physics.collisions, 0)
})
test('all reachable observation stops exhausted without picking a substitute', (t) => {
  const h = setup(t, '缺货'),
    j = h.job
  h.command('授权把杯子送到卧室')
  runUntil(h, () => !h.busy)
  assert.ok(!j.success && !j.lifted && !j.target)
  assert.equal(j.checked.length, 4)
  assert.match(j.phase, /未找到杯子/)
})
