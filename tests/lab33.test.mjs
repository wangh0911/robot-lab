import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { Trial, adapt, solve } from '../web/pick33.mjs'
import { choose, fuse33, matchCloud } from '../web/sight33.mjs'
import { armPoint } from '../web/spec15.mjs'
const dir = new URL('../docs/SIM33/', import.meta.url)
const all = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
const by = (id) => all.find((r) => r.id === id)
test('projected head frames separate visible layers, not fully occluded objects', () => {
  const h = new Trial('hide'),
    s = new Trial('stack')
  try {
    assert.equal(h.hits.length, 4)
    assert.equal(choose(h.hits, '橙色方盒'), undefined)
    assert.throws(() => choose(h.hits, '蓝色未知电器'))
    const bottom = choose(s.hits, '蓝色方盒'),
      top = choose(s.hits, '橙色方盒')
    assert.deepEqual(bottom.above, [top.name])
    assert.deepEqual(top.below, [bottom.name])
    assert.throws(() => solve(bottom), /上方/)
    assert.ok(Math.abs(top.bottom - 0.079) < 0.002)
    assert.equal(fuse33([top, top, { ...top, x: top.x + 0.006 }]), null)
    assert.equal(fuse33([top, top, { ...top, top: NaN }]), null)
  } finally {
    h.dispose()
    s.dispose()
  }
})
test('multi-height wrist motion obeys actual stroke, reach and safe height', () => {
  const obj = { valid: true, x: 2, y: 1, dx: 0.084, dy: 0.084, above: [] }
  let n = 0
  for (let mm = 0; mm <= 350; mm += 5)
    for (const side of [-1, 0, 1]) {
      const bottom = mm / 1000,
        path = solve({ ...obj, bottom, top: bottom + 0.08 }, side)
      assert.ok(path.slide <= 0.218 && path.slide > 0.04 && path.angle <= 65)
      assert.ok(Math.abs(armPoint(path.angle, path.slide).y - bottom - 0.04) < 1e-6)
      n++
    }
  assert.equal(n, 213)
  for (const ext of [
    { bottom: 0.36 },
    { dx: 0.05, dy: 0.03 },
    { above: ['物品'] },
    { valid: false },
    { top: NaN },
  ]) {
    assert.throws(() => solve({ ...obj, bottom: 0, top: 0.08, ...ext }))
  }
})
test('material proxy faults fail closed', () => {
  assert.match(adapt({ loads: [0.04, 0.09, 0.14], shear: 0.34 }).label, /柔软/)
  assert.match(adapt({ loads: [0.4, 0.8, 1.2], shear: 0.25 }).label, /防碎/)
  for (const [loads, shear] of [
    [[0.4, 0.8, 0.7], 0.25],
    [[0.4, 0.8, 1.2], NaN],
    [[0.2, 0.4, 0.5], 0.25],
    [[NaN, 0.1, 0.2], 0.3],
  ])
    assert.throws(() => adapt({ loads, shear }))
})
test('no authorization means no movement and an aborted request cannot resume', async () => {
  let reply
  const h = new Trial('basic', '橙色方盒', () => new Promise((r) => (reply = r)))
  try {
    h.tick()
    assert.equal(h.time, 0)
    h.start()
    for (let n = 0; n < 100 && !h.pending; n++) h.tick()
    const p = h.pending
    assert.ok(p)
    h.stop()
    assert.ok(h.abort.signal.aborted)
    reply({ objects: [] })
    await p
    const t = h.time
    h.tick()
    assert.equal(h.time, t)
    assert.ok(!h.held && !h.start())
    assert.throws(() => matchCloud({ objects: [{ match: true, score: NaN }] }, h.hits))
  } finally {
    h.dispose()
  }
})
test('29 acceptance traces, two distinct instances, no registered impacts', () => {
  assert.equal(all.length, 29)
  assert.equal(all.filter((r) => r.result === 'ok').length, 15)
  for (const r of all) {
    assert.equal(r.bumps, 0, r.id)
    assert.equal(r.expected, r.result === 'ok', r.id)
    assert.ok(r.calls <= 6 && r.replans <= 2)
    if (r.expected) {
      assert.ok(
        r.trial > 0.0015 && r.trial < 0.005 && Math.abs(r.rise - 0.038) < 0.001 && r.contacts === 2,
        r.id,
      )
      assert.ok(r.force < r.material.max && r.mass > 0)
      assert.ok(r.query.includes(r.grasped))
    }
  }
  assert.notEqual(by('left').origin[0], by('right').origin[0])
  assert.equal(by('red').views, 2)
  assert.equal(by('hide').views, 2)
  assert.equal(by('stale').calls, 4)
  assert.equal(by('stale').replans, 1)
  assert.equal(by('move').replans, 1)
  assert.equal(by('drift').replans, 2)
  assert.ok(by('oil').saturated > 0)
  for (const [k, re] of Object.entries({
    high: /标定高度/,
    oil: /滑移/,
    under: /上方/,
    wrong: /其他物品/,
    same: /多个相似/,
    late: /下探期间/,
    slick: /夹力不足/,
    clear: /深度/,
    two: /多个匹配/,
    weak: /置信/,
    offline: /联网/,
    estop: /急停/,
    missing: /无可靠/,
    drift: /持续移动/,
  })) {
    assert.match(by(k).status, re, k)
    assert.equal(by(k).rise, undefined)
  }
})
test('live end-to-end physical tea table pickup', () => {
  const h = new Trial('tea')
  try {
    assert.ok(h.start())
    while (!h.result) h.tick()
    assert.equal(h.result, 'ok', h.state)
    assert.ok(h.held === h.primary && h.path.angle > 28 && h.rise > 0.037)
    assert.equal(h.held.contacts, 2)
    assert.equal(h.held.supported, false)
  } finally {
    h.dispose()
  }
})
