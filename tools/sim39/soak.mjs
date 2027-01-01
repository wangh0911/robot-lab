import { Controller, initial } from './controller.mjs'
import { Battery, powerConfig } from '../../web/energy36.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
// Each shift resets the test fixtures. Energy, dock history and long term memory survive.
const log = []
let elapsed = 0,
  prev = null,
  soc = 41,
  temp = 26,
  sleepWh = 0
function idle(end) {
  const b = new Battery(powerConfig({ soc }))
  b.temp = temp
  for (; elapsed < end; ) {
    const t = Math.min(end - elapsed, 2)
    b.consume(0.25, t, 0, false)
    elapsed += t
  }
  soc = b.soc * 100
  temp = b.temp
  sleepWh += b.used
}
for (let i = 0; i < 12; i++) {
  idle(i * 21600)
  const text =
    [
      '整理桌面',
      '把蓝色方盒送到书房，再把蓝色方盒送到客厅',
      '找到我的茶叶罐，再把它送到书房',
      '把托盘搬到书房',
    ][i % 4] + (soc < 36 ? '，然后回桩' : '')
  const s = initial({ text, seed: 390 + i }, prev)
  Object.assign(s.home.scene.energy, { soc, ambient: 24 })
  s.home.temp = temp
  const c = new Controller(s)
  c.start()
  c.h.pack.temp = temp
  const start = elapsed
  let n = 0
  while (s.mode === 'run' && n++ < 200000) c.tick()
  const a = s.done[0]
  console.log(i, text, s.mode, s.alarm?.text, soc, a?.seconds)
  assert.equal(s.mode, 'done')
  elapsed += a.seconds
  const pack = s.last.frame.energy
  soc = pack.soc
  temp = pack.temp
  assert.ok(soc > 12 && soc < 100 && a.collisions === 0)
  log.push({
    start,
    end: elapsed,
    text,
    soc,
    temp,
    jobs: a.ledger.length,
    charges: a.charges.length,
    meters: a.distance,
    wh: a.wh,
    steps: n,
    collisions: a.collisions,
    hits: s.observation.hits,
  })
  prev = s
  c.dispose()
}
idle(72 * 3600)
const sum = (k) => log.reduce((s, t) => s + t[k], 0)
const report = {
  hours: elapsed / 3600,
  activeSeconds: log.reduce((s, t) => s + t.end - t.start, 0),
  sleepWh,
  soc,
  charges: sum('charges'),
  entries: sum('jobs'),
  distance: sum('meters'),
  steps: sum('steps'),
  log,
}
console.log(report.charges, report.entries, report.distance)
assert.ok(report.charges > 0 && report.entries >= 20)
mkdirSync('docs/SIM39', { recursive: true })
writeFileSync('docs/SIM39/soak.json', JSON.stringify(report, null, 2) + '\n')
