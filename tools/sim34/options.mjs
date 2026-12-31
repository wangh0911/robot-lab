import { Mission } from '../../web/mission34.mjs'
import { writeFileSync } from 'node:fs'
import { regions } from '../../web/sight33.mjs'
import assert from 'node:assert/strict'
const cases = []
for (const id of ['102', '201', 'remote', 'reject', 'timeout', 'cancel']) {
  const order = /^\d+$/.test(id)
  const h = new Mission(order ? 'chain' : 'retry')
  if (order) h.orders = Array.from(id, (i) => h.orders[+i])
  else
    h.remote = async (frame, query, signal) => {
      if (id === 'timeout') throw Error('network unavailable')
      const o = regions(frame).find((o) => query.startsWith(o.color))
      if (!o || id === 'reject') return { objects: [] }
      const [x, y, w, d] = o.rect
      return {
        objects: [
          {
            box: [x, y, x + w, y + d].map((v, i) => Math.round((v * 999) / (i % 2 ? 400 : 640))),
            match: true,
            score: 0.96,
          },
        ],
      }
    }
  try {
    h.start()
    while (h.active) {
      h.tick()
      if (h.pending) {
        const pending = h.pending
        if (id === 'cancel') h.stop()
        await pending
      }
    }
    console.log(id, h.result, h.state, h.jobs, h.calls)
    cases.push({
      id,
      result: h.result,
      state: h.state,
      jobs: h.jobs,
      calls: h.calls,
      ledger: h.ledger,
      bumps: h.bump,
    })
  } finally {
    h.dispose()
  }
}
writeFileSync(new URL('../../docs/SIM34/组合复测.json', import.meta.url), JSON.stringify(cases, null, 2))
for (const r of cases) {
  assert.equal(r.result, ['102', '201', 'remote'].includes(r.id) ? 'ok' : 'stop', r.id)
  assert.equal(r.bumps, 0)
}
