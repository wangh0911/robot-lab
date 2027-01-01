import { initial, Controller } from './controller.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const days = +(process.argv[2] || 7)
const s = initial({ days, frequency: 3, soc: 23, health: 88, fault: 'mix' })
const runner = new Controller(s)
runner.start()
let last = 0
while (s.mode === 'run') {
  runner.tick()
  if (s.done.length !== last) {
    last = s.done.length
    console.log(last, s.done.at(-1).id, s.done.at(-1).end, s.power.soc, s.power.health)
  }
}
console.log(s.mode, s.alarm, s.power)
assert.equal(s.mode, 'done')
assert.equal(s.done.length, days * 3)
assert.equal(new Set(s.done.map((t) => t.id)).size, s.done.length)
assert.ok(
  s.done.every(
    (t) => t.deliveries.length === 2 && t.collisions === 0 && !t.late && Math.abs(t.energyError) < 1e-6,
  ),
)
const sum = (k) => s.done.reduce((a, b) => a + b[k], 0)
const report = {
  days,
  rounds: s.done.length,
  deliveries: s.done.length * 2,
  elapsedHours: (s.clock - 27000) / 3600,
  workingHours: s.done.reduce((a, t) => a + t.end - t.start, 0) / 3600,
  distance: sum('distance'),
  steps: sum('steps'),
  charges: sum('charges'),
  power: s.power,
  jobs: s.done,
}
mkdirSync('docs/SIM37', { recursive: true })
writeFileSync('docs/SIM37/week.json', JSON.stringify(report, null, 2) + '\n')
