import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import { writeFileSync, mkdirSync } from 'node:fs'
import { prepare } from '../../web/plan39.mjs'
import { Service39 } from '../../web/service39.mjs'
import { call } from './assist.mjs'
import assert from 'node:assert/strict'
const speech = process.platform === 'win32' ? await call('speech', {}, true) : []
const samples = [],
  times = []
const h = new Service39(prepare())
h.start()
let next = 0,
  peak = 0
const start = performance.now()
while (h.active) {
  const begin = performance.now()
  h.tick()
  times.push(performance.now() - begin)
  if (h.time >= next && h.drive35.beams) {
    const d = h.drive35
    samples.push({
      t: h.time,
      ranges: d.beams,
      pose: { ...d.pose },
      odom: { ...d.odo },
      cells: h.grid.render().cells,
    })
    peak = Math.max(peak, process.memoryUsage().rss)
    next += 0.5
  }
}
const elapsed = performance.now() - start
assert.equal(h.result, 'ok')
times.sort((a, b) => a - b)
const info = {
  cpu: cpus()[0].model,
  node: process.version,
  physicsSteps: times.length,
  elapsedMs: elapsed,
  virtualSeconds: h.time,
  ratio: (h.time * 1000) / elapsed,
  msP99: times[Math.floor(0.99 * times.length)],
  maxMs: times.at(-1),
  rssPeakMiB: peak / 2 ** 20,
  frames: samples.length,
  speech,
}
mkdirSync('tmp', { recursive: true })
mkdirSync('docs/SIM39', { recursive: true })
writeFileSync('tmp/sensors39.json', JSON.stringify(samples))
writeFileSync('docs/SIM39/profile.json', JSON.stringify(info, null, 2) + '\n')
console.log(info)
h.dispose()
