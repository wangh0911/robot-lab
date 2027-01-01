import { station } from '../../web/station36.mjs'
import { Frontier } from '../../web/explore39.mjs'
import { layout, layouts } from '../../web/plan39.mjs'
import { dock } from '../../web/world34.mjs'
import { homePlan } from '../../web/house13.mjs'
import { lidar } from '../../web/mapping38.mjs'
import { random } from '../../web/drive35.mjs'
import { clearance, dist } from '../../web/sim.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const count = Number(process.argv[2] || 1000)
const rows = []
for (let seed = 1; seed <= count; seed++) {
  const r = random(seed * 679),
    index = seed % 4,
    boxes = layout(index, structuredClone(homePlan), seed)
  const mount = { x: 1.06 + r() * 0.17, y: 3.69 + r() * 0.64, a: (r() - 0.5) * 0.4 }
  const solid = [...boxes, station({ mount })]
  const m = new Frontier(),
    p = { ...dock, a: r() * 6.28 }
  let travel = 0,
    min = 1
  const scan = () =>
    m.update(
      p,
      lidar(p, boxes, mount, 540).map((d) => Math.min(6, d + (r() - 0.5) * 0.004)),
    )
  scan()
  for (let n = 0; n < 25; n++) {
    const path = m.choose(p)
    if (!path) break
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        len = dist(a, b)
      travel += len
      p.a = Math.atan2(b.y - a.y, b.x - a.x)
      for (let k = 1, l = Math.ceil(len / 0.03); k <= l; k++) {
        p.x = a.x + ((b.x - a.x) * k) / l
        p.y = a.y + ((b.y - a.y) * k) / l
        min = Math.min(min, clearance(p, solid))
        if (dist(p, m.poses.at(-1)) > 0.29) scan()
      }
    }
    scan()
  }
  let accessible = 0,
    seen = 0
  for (let i = 0; i < 4320; i++) {
    const q = { x: ((i % 80) + 0.5) / 10, y: (((i / 80) | 0) + 0.5) / 10 }
    if (clearance(q, solid) < 0.5) continue
    accessible++
    if (m.values[i] < 0) seen++
  }
  rows.push({
    seed,
    index,
    free: Math.round((10000 * seen) / accessible) / 100,
    stops: m.visited.length,
    metres: +travel.toFixed(2),
    clearance: +min.toFixed(3),
  })
  if (count < 20) console.log(rows.at(-1), m.visited)
}
const groups = layouts.map((name, i) => {
  const a = rows.filter((t) => t.index === i)
  return {
    name,
    n: a.length,
    meanFree: a.reduce((s, t) => s + t.free, 0) / a.length,
    minFree: Math.min(...a.map((t) => t.free)),
    above95: a.filter((t) => t.free >= 95).length,
    unsafe: a.filter((t) => t.clearance < 0.42).length,
  }
})
console.table(groups)
if (count >= 1000) {
  mkdirSync('docs/SIM39', { recursive: true })
  writeFileSync('docs/SIM39/sweep.json', JSON.stringify({ groups, rows }) + '\n')
  assert.ok(groups.every((g) => !g.unsafe && g.meanFree >= 95))
}
