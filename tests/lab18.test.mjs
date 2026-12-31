import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from '../web/vendor/three.module.min.js'
import { makeRobot } from '../web/model.mjs'
import { profiles } from '../web/profile18.mjs'
import { base, light, net, beam, standard, assess, optimize } from '../web/structure18.mjs'
import { scenarios, clearanceProbe } from '../web/sweep18.mjs'
import data from '../web/data18.mjs'
import { House, rooms } from '../web/house13.mjs'
import { Courier } from '../web/courier14.mjs'
import sample from '../web/example13.mjs'
import { dist } from '../web/sim.mjs'
const close = (x, y, tol = 1e-5) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
test('net stock, obround subtraction and mass rollup', () => {
  const p = { w: 150, h: 80, t: 3, holes: [[0, 0, 10, 40]] }
  close(net(p).kg, (150 * 80 - 25 * Math.PI - 400) * 3 * 2.7e-6)
  for (const m of [base, light])
    close(
      m.mass,
      m.budget.reduce((a, [, n, k]) => a + n * k, 0),
    )
  assert.ok(light.mass < base.mass - 0.75 && light.mass > 14)
})
test('web and edge constraints reject oversize pockets, hole and mounting coordinates', () => {
  const { trials } = optimize()
  assert.ok(!trials.at(-1).rows[0].pass)
  assert.ok(light.data.every((p) => Math.min(p.edge, p.web) >= 4))
  const bores = light.sheets[2].holes
  for (const z of [-90, 92])
    for (const y of [54, 100])
      assert.ok(bores.some(([u, v, d]) => u === z - 25 && v === y - 76 && d === 5.5))
  assert.equal(bores.filter((h) => h[2] === 7.5).length, 3)
})
test('arm moment balance and linear response, impossible poses refused', () => {
  const arm = beam(standard)
  close(arm.moment, 9.81 * 1.5 * (0.3 * base.spec.lever + 0.25 * 0.35) * 1000)
  close(beam({ ...standard, load: 3 }).deflection, arm.deflection * 2)
  for (const p of [{ angle: 4, slide: 3 }, { grams: -1 }, { angle: NaN }, { load: 8 }])
    assert.throws(() => beam({ ...standard, ...p }))
})
test('B-L improves shaft bending ratio and tip deflection; severe event still exceeds limits', () => {
  const a = assess(base, standard),
    b = assess(light, standard)
  assert.ok(!a.pass && b.pass && a.arm.deflection > 1 && b.arm.deflection < 0.9)
  assert.ok(a.joints[1].factor < 2 && b.joints[1].factor > 2.9)
  assert.ok(b.arm.drive < 1.25 && b.arm.drive > 1.23)
  assert.ok(!assess(light, { ...standard, load: 3 }).pass)
})
test('both meshes have distinct plates, height and carriage clearance, separated control axes', () => {
  assert.equal(scenarios().length, 1364)
  const a = makeRobot(new Scene(), profiles.B.geometry),
    b = makeRobot(new Scene(), profiles.L.geometry)
  assert.notEqual(a.root.getObjectByName('B01').geometry, b.root.getObjectByName('L01').geometry)
  for (const bot of [a, b]) {
    const f = clearanceProbe(bot)
    close(f({ slide: 218 }).floor, 2)
    assert.ok(f({ slide: 218 }).armTrack > 7)
    assert.ok(f({ angle: 65 }).height > 680)
    assert.ok(f({ tilt: 35, pan: 90 }).headLaser > 0)
  }
})
test('interference records and saved physical mission evidence for both profiles', () => {
  assert.equal(data.B.pairs.filter((v) => v[3]).length, 90)
  assert.equal(data.L.pairs.filter((v) => v[3]).length, 0)
  for (const v of Object.values(data)) {
    assert.ok(v.pairs.length > 800)
    assert.equal(v.nav.length, 4)
    assert.ok(v.nav.every((row) => +row[2] < 15 && +row[3] > 100 && +row[4] === 0))
    assert.equal(v.jobs.filter((row) => row[14].startsWith('配送完成')).length, 10)
    assert.ok(v.jobs.every((row) => +row[12] === 0))
    assert.ok(v.jobs.at(-1)[14].includes('未找到'))
  }
})
test('B and L use actual mass and envelope, independent model changes never authorize driving', () => {
  for (const profile of Object.values(profiles)) {
    const h = new House(sample, profile)
    try {
      close(h.r.physics.base.mass(), profile.mass)
      close(h.r.physics.hull.halfExtents().x, 0.26)
      h.command('去厨房')
      assert.ok(!h.busy)
      h.command('授权去厨房')
      assert.ok(h.busy)
      h.emergency()
      assert.ok(!h.busy && h.r.lock)
    } finally {
      h.dispose()
    }
  }
})
test('B-L pedestrian encounter before turning out of kitchen', () => {
  const h = new House(sample, profiles.L)
  try {
    h.moveTo('厨房')
    for (let i = 0; i < 60; i++) h.step()
    assert.ok(h.ready)
    h.command('授权去卧室', true)
    for (let i = 0; i < 6500 && h.busy; i++) h.step()
    assert.ok(!h.busy && dist(h.r.truth, rooms.卧室) < 0.02, h.messages[0].msg)
    assert.ok(h.minEnvelope > 0 && h.contacts === 0)
  } finally {
    h.dispose()
  }
})
test('B camera, contacts and release in the same Rapier mission', () => {
  const h = new Courier(sample, '日常', undefined, profiles.B)
  try {
    h.command('把杯子送到书房')
    assert.ok(!h.busy)
    h.command('小砾，授权把杯子送到书房', true)
    for (let i = 0; i < 10000 && h.busy; i++) h.step()
    assert.ok(
      h.job.success && h.job.confirmed.score > 0.92 && h.job.target.supported && !h.job.target.held,
      h.job.phase,
    )
    assert.ok(h.job.trace.some((v) => v[6] === 2 && v[7] === 1))
    assert.ok(h.minEnvelope > 0 && h.contacts + h.r.physics.collisions === 0)
  } finally {
    h.dispose()
  }
})
