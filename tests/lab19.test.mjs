import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fits, drive, thermal } from '../web/engineering19.mjs'
import a from '../web/sim19/assembly.mjs'
import r from '../web/sim19/results.mjs'
import w from '../web/sim19/harness.mjs'
import s from '../web/sim19/sweep.mjs'
test('SIM19 | STEP 单件、DXF 和查看器图号对应', () => {
  const manifest = JSON.parse(readFileSync('docs/SIM19/spec.json'))
  assert.deepEqual(manifest.instances, a.instances)
  assert.equal(a.instances.length, 212)
  assert.equal(new Set(a.instances.map((e) => e.tag)).size, 212)
  assert.equal(Object.values(a.parts).filter((p) => p.make).length, 49)
  for (const [k, p] of Object.entries(a.parts)) {
    assert.equal(p.vol, manifest.parts[k].vol)
    assert.ok(p.idx.length > 0 && p.idx.every((i) => i * 3 < p.pos.length))
    if (p.make)
      for (const ext of ['step', 'dxf']) assert.ok(existsSync('docs/SIM19/parts/' + k + '.' + ext))
  }
})
test('SIM19 | 名义装配、扫掠与固定线束', () => {
  assert.equal(a.hits.length, 0)
  assert.ok(a.checked > 250)
  assert.equal(s.length, 122)
  assert.ok(s.every((x) => x[8] === 0 && x[6] > 0))
  assert.ok(Math.max(...s.map((x) => x[5])) > 680)
  assert.ok(w.length === 7 && w.every((x) => x.gap >= 1.49 && x.path.length > 2))
  assert.ok(fits.every((x) => x[6] >= 0 && x[7] > x[6]))
})
test('SIM19 | 变速比、双向丝杠、低摩擦超载与风量失效', () => {
  const d = drive(a)
  assert.ok(d.mass > 0.75 && d.mass < 0.85 && d.peak < d.capacity)
  assert.ok(Math.abs(d.capacity / d.old - 1.5) < 1e-10)
  assert.ok(d.plate < 10 && d.force < 8 && d.seconds === 3.1)
  assert.ok(drive(a, 500, 0.2).force > 8)
  assert.ok(thermal().hot < 80 && thermal(18, 0).hot > 100)
  assert.equal(thermal().curve[0], 35)
})
test('SIM19 | 三种实体各三档网格、反力平衡及位移敏感性', async () => {
  assert.equal(r.length, 9)
  for (const k of ['A01', 'G01', 'T06']) {
    const rows = r.filter((x) => x[0] === k)
    assert.equal(rows.length, 3)
    const u = rows.at(-1)
    assert.ok(rows.every((row) => row[10] < 1e-6 && row[8] >= row[9] && row[9] > 0))
    assert.ok(u[4] > rows[1][4] && Math.abs(u[7] / rows[1][7] - 1) < 0.03)
    const { default: p } = await import('../web/sim19/' + k + '.mjs')
    assert.ok(p.fix.includes(1) && p.load.includes(1) && p.vm.length * 3 === p.ix.length)
    assert.ok(p.u.length === p.pos.length && p.vm.every((n) => n >= 0 && n <= u[8] + 0.0001))
  }
})
