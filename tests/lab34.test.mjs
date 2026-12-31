import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Mission } from '../web/mission34.mjs'
import { suites, dock } from '../web/world34.mjs'
import { dist } from '../web/sim.mjs'
const get = (id) =>
  JSON.parse(readFileSync(new URL('../docs/SIM34/' + id + '.json', import.meta.url), 'utf8'))
test('complete courier chain preserves each body and delivers to the intended room', () => {
  const h = get('chain')
  assert.equal(h.jobs, 3)
  assert.equal(h.moved, 1)
  assert.deepEqual(
    h.ledger.map((t) => t.color),
    ['橙', '蓝', '绿', '红'],
  )
  assert.deepEqual(
    h.ledger.map((t) => t.to),
    ['客厅临时区', '书房收货区', '卧室收货区', '厨房收货区'],
  )
  assert.equal(new Set(h.ledger.map((t) => t.uid)).size, 4)
  assert.ok(h.ledger.some((t) => Math.abs(t.height - 320) < 2))
  assert.ok(h.ledger.some((t) => Math.abs(t.height - 135) < 2))
  assert.equal(get('block').ledger[0].color, '紫')
  assert.ok(h.stats.maxMask > 0.5 && h.stats.aux > 0)
})
test('every successful placement has two passing visual observations and support', () => {
  for (const id of Object.keys(suites)) {
    const h = get(id)
    assert.ok(h.identity && !h.bumps, id)
    if (!h.ok) continue
    assert.ok(h.jobs === h.steps && dist(h.end, dock) < 0.002, id)
    for (const m of h.ledger) {
      assert.ok(m.actual === m.observed && m.actual === m.color && m.visual < 16 && m.error < 16, id)
      assert.ok(m.trial > 1.5 && m.trial < 5, id)
    }
    const proofs = h.tests.filter((t) => t.label === '夹后复核')
    assert.equal(proofs.length, h.ledger.length + h.drops, id)
    for (const t of proofs) {
      assert.ok(t.pass && t.frames.slice(-2).every((a) => a.ok && a.color === t.color))
      assert.equal(t.frames.at(-1).aux, t.frames.at(-2).aux)
    }
  }
})
test('two 80-leg runs exceed an hour each with no resets and a fault during the second run', () => {
  for (const id of ['patrol', 'soak']) {
    const h = get(id)
    assert.equal(h.jobs, 80)
    assert.ok(h.stats.seconds > 3600 && h.stats.distance > 500)
    assert.equal(h.stats.physicalSteps, Math.round(h.stats.seconds * 200))
    assert.equal(new Set(h.ledger.map((t) => t.uid)).size, 1)
    assert.equal(h.checkpoints.length, 16)
    assert.ok(h.ledger.every((m, i) => !i || m.at > h.ledger[i - 1].at))
  }
  const s = get('soak')
  assert.equal(s.stats.tries, 2)
  assert.equal(s.recovered, 1)
  assert.equal(s.drops, 1)
  assert.equal(s.stats.loss, 1)
  assert.ok(s.signals.at(-1).at < s.ledger.at(-1).at)
})
test('loss, wrong object, failed visibility, camera timeout, occupied buffer and route failure', () => {
  for (const [k, reason] of Object.entries({
    again: /再次失持/,
    wrong: /身份/,
    blind: /身份/,
    black: /相机/,
    full: /占用/,
    route: /路线/,
  })) {
    const r = get(k)
    assert.equal(r.ok, false)
    assert.equal(r.jobs, 0)
    assert.match(r.status, reason)
  }
  for (const k of ['drop', 'transit']) {
    const r = get(k)
    assert.equal(r.drops, 1)
    assert.equal(r.recovered, 1)
    assert.equal(r.signals[0].uid, r.signals[1].uid)
    assert.equal(r.signals[1].uid, r.ledger[0].uid)
  }
  assert.equal(get('retry').stats.tries, 1)
})
test('changing the order and the optional online gate', () => {
  const r = get('组合复测')
  assert.deepEqual(
    r.map((a) => a.jobs),
    [3, 3, 1, 0, 0, 0],
  )
  assert.deepEqual(
    r.slice(0, 2).map((a) =>
      a.ledger
        .filter((b) => b.reason === '交付')
        .map((b) => b.color)
        .join(''),
    ),
    ['绿蓝红', '红蓝绿'],
  )
  assert.ok(r.slice(2).every((a) => a.calls === 1))
})
test('live emergency stop is latched, no starting on construction, no physics during pause', () => {
  const h = new Mission('drop')
  try {
    assert.equal(h.time, 0)
    h.tick()
    assert.equal(h.time, 0)
    h.start()
    h.tick()
    h.paused = true
    const t = h.time
    h.tick()
    assert.equal(h.time, t)
    h.stop()
    assert.ok(!h.start())
    assert.equal(h.result, 'stop')
  } finally {
    h.dispose()
  }
})
test('physical falling object is reobserved, grasped and delivered without replacement', () => {
  const h = new Mission('transit')
  try {
    const original = h.items[0].body
    h.start()
    let released = false
    while (h.active) {
      h.tick()
      if (h.monitor === 'loss' && !h.items[0].supported && !h.items[0].contacts) released = true
    }
    assert.equal(h.result, 'ok', h.state)
    assert.ok(released)
    assert.equal(h.recovered, 1)
    assert.equal(original, h.items[0].body)
    assert.equal(h.jobs, 1)
    assert.equal(h.bump, 0)
  } finally {
    h.dispose()
  }
})
