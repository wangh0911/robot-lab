import { Mission } from '../../web/mission34.mjs'
import { suites } from '../../web/world34.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = new URL('../../docs/SIM34/', import.meta.url)
mkdirSync(dir, { recursive: true })
const args = process.argv.slice(2)
for (const kind of args.length ? args : Object.keys(suites)) {
  const h = new Mission(kind, ['patrol', 'soak'].includes(kind) ? Number(process.env.N || 80) : 2)
  const originals = h.items.map((t) => t.body)
  const began = performance.now()
  try {
    h.start()
    let count = 0,
      checkpoints = []
    while (h.active) {
      h.tick()
      if (count !== h.jobs) {
        count = h.jobs
        if (count % 5 === 0) {
          checkpoints.push({ count, ...h.stats })
          console.log(kind, count, h.time.toFixed(1), h.stats.distance.toFixed(1), h.stats.slip.toFixed(5))
        }
      }
    }
    const row = {
      kind,
      name: suites[kind],
      status: h.state,
      ok: h.result === 'ok',
      stats: h.stats,
      steps: h.orders.length,
      jobs: h.jobs,
      moved: h.moved,
      drops: h.drops,
      recovered: h.recovered,
      bumps: h.bump,
      identity: h.items.every((t, i) => t.body === originals[i]),
      end: h.p,
      checkpoints,
      ledger: h.ledger,
      tests: h.tests,
      events: h.events,
      routes: h.routes,
      signals: h.signals,
    }
    console.log(
      kind,
      h.result,
      h.state,
      h.time.toFixed(1),
      h.jobs,
      h.moved,
      h.drops,
      h.bump,
      ((performance.now() - began) * 0.001).toFixed(1),
    )
    writeFileSync(
      new URL(kind + '.json', dir),
      JSON.stringify(row, (k, v) => (typeof v === 'number' ? +v.toFixed(7) : v), 2),
    )
  } finally {
    h.dispose()
  }
}
