import { Trial } from '../../web/pick33.mjs'
import { cases } from '../../web/flat33.mjs'
import { regions, choose } from '../../web/sight33.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
const root = new URL('../../docs/SIM33/', import.meta.url)
mkdirSync(root, { recursive: true })
const ok = ['hide', 'stack', 'move', 'low', 'tea', 'soft', 'fragile', 'basic']
const plan = Object.keys(cases)
  .map((k) => [k, k, ok.includes(k)])
  .concat([
    ['blue', 'basic', true, '蓝色方盒'],
    ['green', 'basic', true, '绿色圆罐'],
    ['red', 'basic', true, '红色方盒'],
    ['left', 'same', true, '左侧橙色方盒'],
    ['right', 'same', true, '右侧橙色方盒'],
    ['missing', 'basic', false, '紫色方盒'],
    ['stale', 'basic', true, null, 'stale'],
    ['remote', 'tea', true, null, 'remote'],
    ['wrong', 'basic', false, null, 'wrong'],
    ['two', 'basic', false, null, 'two'],
    ['weak', 'basic', false, null, 'weak'],
    ['offline', 'basic', false, null, 'offline'],
    ['estop', 'basic', false, null, 'estop'],
    ['late', 'basic', false],
    ['oil', 'basic', false],
  ])
function asBox(h) {
  const [x, y, w, d] = h.rect
  return {
    box: [x, y, x + w, y + d].map((v, i) => Math.round((v * 999) / (i % 2 ? 400 : 640))),
    match: true,
    score: 0.96,
  }
}
for (const [id, kind, expected, query, mode] of plan) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue
  const fake = async (frame, query) => {
    const hits = regions(frame),
      chosen = choose(hits, query)
    if (mode === 'offline') throw Error('simulation')
    const o = asBox(mode === 'wrong' && h.calls > 1 ? hits.find((e) => e.color !== '橙') : chosen)
    if (mode === 'weak') o.score = 0.66
    return { objects: mode === 'two' ? [o, o] : [o] }
  }
  const h = new Trial(kind, query || cases[kind][1], mode ? fake : null)
  let injected = false,
    seen
  try {
    h.start()
    while (!h.result) {
      if (id === 'late' && h.step === 3 && !injected) {
        injected = h.nudge()
      }
      if (id === 'oil' && h.trial && !injected) {
        h.held.cube.setFriction(0.045)
        injected = true
      }
      h.tick()
      if (h.pending && h.pending !== seen) {
        seen = h.pending
        if (mode === 'stale' && !injected) {
          injected = h.nudge()
          for (let n = 0; n < 110; n++) h.tick()
        }
        if (mode === 'estop') h.stop()
        await seen
      }
    }
    const t = h.held,
      m = h.hand
    const d = {
      id,
      kind,
      query: h.query,
      mode: mode || 'local',
      expected,
      result: h.result,
      status: h.state,
      time: h.time,
      views: h.views,
      calls: h.calls,
      replans: h.replans,
      bumps: h.bump,
      saturated: h.saturated || 0,
      trial: h.trial,
      rise: h.rise,
      material: h.material,
      mass: h.scale?.estimate,
      force: m?.peak,
      slip: m?.slip,
      arm: h.arm,
      path: h.path,
      grasped: t?.color,
      contacts: t?.contacts,
      origin: t && [h.items.indexOf(t), t === h.primary],
      events: h.events,
      history: h.history,
      samples: h.samples,
    }
    writeFileSync(
      new URL(id + '.json', root),
      JSON.stringify(d, (k, v) => (typeof v === 'number' ? +v.toFixed(6) : v), 2),
    )
    console.log(id, d.result, d.status, d.grasped, d.calls, d.replans, d.bumps)
    if (expected !== (d.result === 'ok') || h.bump) process.exitCode = 1
  } finally {
    h.dispose()
  }
}
