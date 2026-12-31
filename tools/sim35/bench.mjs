import { Family } from '../../web/family35.mjs'
import { scenario, room } from '../../web/home35.mjs'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { writeFileSync, mkdirSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { createHash } from 'node:crypto'
const out = 'docs/SIM35/'
function run(id, seed, n) {
  const c = scenario(id, seed, n),
    h = new Family(c, false)
  let last = 0
  try {
    h.start()
    while (h.active) {
      h.tick()
      if (id === 'soak' && h.jobs >= last + 5) {
        last = h.jobs
        console.log(last, h.time)
        writeFileSync(
          'tmp/soak35-progress.json',
          JSON.stringify({ jobs: last, t: h.time, entry: h.ledger.at(-1) }),
        )
      }
    }

    const wrong = h.ledger.filter(
      (t) =>
        t.actual !== t.observed ||
        !t.query.includes(t.actual) ||
        !c.items[t.uid - 1] ||
        c.items[t.uid - 1].round !== t.query.includes('罐'),
    ).length
    return {
      id,
      seed,
      home: room(c.items[0]),
      signature: createHash('sha256').update(JSON.stringify(c)).digest('hex').slice(0, 16),
      goal: c.orders[0].to,
      surface: c.terrain,
      status: h.result,
      reason: h.state,
      requests: c.orders.length,
      completed: h.jobs,
      found: h.found,
      searches: h.searches,
      memory: h.memoryHits,
      forgot: h.invalidated,
      restored: h.restored,
      pairs: h.dual,
      checks: h.stats.verify,
      collisions: h.bump + Number(!!h.drive35.collision),
      wrong,
      worstMm: Math.max(0, ...h.ledger.map((t) => t.error)),
      slipMm: 1000 * h.stats.slip,
      distance: h.stats.distance,
      seconds: h.time,
      physics: h.stats.physicalSteps,
      ...h.drive35.summary(),
      ledger: h.ledger,
      events: h.events.slice(-6),
    }
  } finally {
    h.dispose()
  }
}
const json = (a) => JSON.stringify(a, (k, v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v), 2)
if (!isMainThread) {
  for (const seed of workerData.seeds) parentPort.postMessage(run(workerData.mode, seed, 1))
} else {
  mkdirSync(out, { recursive: true })
  mkdirSync('tmp', { recursive: true })
  const [mode = 'demo', count, start = '1'] = process.argv.slice(2)
  if (mode === 'random' || mode === 'clutter') {
    const n = +(count || 500),
      jobs = Math.min(mode === 'clutter' ? 3 : 6, n, availableParallelism()),
      rows = []
    const seeds = Array.from({ length: n }, (_, i) => i + Number(start))
    await Promise.all(
      Array.from(
        { length: jobs },
        (_, k) =>
          new Promise((resolve, reject) => {
            const w = new Worker(new URL(import.meta.url), {
              workerData: { mode, seeds: seeds.filter((s, i) => i % jobs === k) },
            })
            w.on('message', ({ events, ledger, ...row }) => {
              rows.push({ ...row, arm: ledger[0]?.arm ?? -1 })
              if (rows.length % 20 === 0) {
                writeFileSync('tmp/' + mode + '35-progress.json', JSON.stringify(rows))
                console.log(rows.length, rows.filter((t) => t.status === 'ok').length)
              }
            })
            w.on('error', reject)
            w.on('exit', (code) => (code ? reject(Error('worker ' + code)) : resolve()))
          }),
      ),
    )
    rows.sort((a, b) => a.seed - b.seed)
    const fields = Object.keys(rows[0])
    writeFileSync(
      out + mode + '.csv',
      '\ufeff' +
        [fields.join(','), ...JSON.parse(json(rows)).map((o) => fields.map((k) => o[k]).join(','))].join(
          '\n',
        ) +
        '\n',
    )
    console.log('tasks', rows.length, 'passed', rows.filter((a) => a.status === 'ok').length)
  } else if (mode === 'soak') {
    const a = run(mode, 35, +(count || 200))
    writeFileSync(out + 'soak.json', json(a))
    console.log(a.completed, a.reason, a.seconds)
  } else {
    const cases = ['search', 'memory', 'restore', 'two', 'tray', 'chain', 'replan', 'ambiguous', 'loss']
    const results = cases.map((k) => run(k, 35, 1))
    console.table(
      results.map(({ id, status, reason, completed, waits, replans }) => ({
        id,
        status,
        reason,
        completed,
        waits,
        replans,
      })),
    )
    writeFileSync(out + 'scenarios.json', json(results))
  }
}
