import { lab, Mission36 } from '../../web/mission36.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { Worker, workerData, isMainThread, parentPort } from 'node:worker_threads'
import { random } from '../../web/drive35.mjs'
import assert from 'node:assert/strict'
const root = 'docs/SIM36/'
const format = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(7) : v), 2) + '\n'
const write = (name, obj) => writeFileSync(root + name + '.json', format(obj))
export function run({
  id = 'rendezvous',
  n = 2,
  seed = 36,
  energy = {},
  only = false,
  request = false,
  abort = false,
}) {
  const cfg = lab(id, seed, n)
  Object.assign(cfg.energy, energy)
  const h = new Mission36(cfg, false)
  const originals = h.items.map((t) => t.body),
    p = h.pack
  let last = 0,
    chargingSteps = 0,
    illegal = 0,
    requested = false,
    maxTemp = 0,
    maxCharge = 0
  const seen = new Set()
  try {
    h.start()
    while (h.active) {
      if (request && !requested && h.time > 10) requested = h.requestCharge()
      if (abort && p.on && p.session >= 10) {
        h.stop()
        break
      }
      h.tick()
      if (p.on) {
        chargingSteps++
        seen.add(p.mode)
        if (
          h.held ||
          !h.drive35.idle ||
          !h.contact?.closed ||
          !h.aligned ||
          h.cruising ||
          Math.abs(p.current) > 3.001
        )
          illegal++
        maxCharge = Math.max(maxCharge, -p.current)
        maxTemp = Math.max(maxTemp, p.temp)
      }
      if (only && h.cycles.at(-1)?.resumed) break
      if (n > 30 && h.jobs >= last + 5) {
        last = h.jobs
        console.log('delivered', last, 't', Math.round(h.time), 'charges', h.cycles.length)
        writeFileSync(
          'tmp/36-progress.json',
          format({ last, time: h.time, cycles: h.cycles.length, soc: p.soc }),
        )
      }
    }
    const visits = h.cycles,
      aligned = visits.flatMap((v) => v.alignments.filter((x) => x.closed))
    const report = {
      id,
      seed,
      config: cfg.energy,
      status: only && visits.at(-1)?.resumed ? 'docked' : h.result,
      reason: h.state,
      orders: h.orders.length,
      jobs: h.jobs,
      seconds: h.time,
      distance: h.stats.distance,
      physicsSteps: h.stats.physicalSteps,
      parked: h.stationaryTime,
      collisions: h.bump + Number(!!h.drive35.collision),
      wrong: h.ledger.filter((t) => t.observed !== t.actual).length,
      continuity: h.items.every((t, i) => t.body === originals[i]),
      peakLoad: p.peak,
      lowV: p.low,
      highV: p.high,
      closing: p.snapshot(),
      initial: p.initial,
      lossWh: p.loss,
      serviceWh: p.service,
      removedWh: p.removed,
      residualWh: p.balance,
      illegal,
      chargingSteps,
      stages: [...seen],
      maxTemp,
      maxCharge,
      on: p.on,
      isolated: p.isolated,
      cycles: visits.length,
      resumed: visits.filter((v) => v.resumed).length,
      maxMm: Math.max(0, ...aligned.map((x) => Math.abs(x.mm))),
      maxDeg: Math.max(0, ...aligned.map((x) => Math.abs(x.yaw))),
      maxGap: Math.max(0, ...aligned.map((x) => Math.abs(x.gap))),
      attempts: visits.reduce((s, v) => s + v.attempts, 0),
      visits,
      log: h.powerLog,
      ledger: h.ledger,
      profile: h.profile,
    }
    return report
  } finally {
    h.dispose()
  }
}
const brief = ({ visits, log, profile, ledger, ...r }) => r
if (!isMainThread) {
  for (const job of workerData) parentPort.postMessage(run(job))
} else {
  mkdirSync(root, { recursive: true })
  mkdirSync('tmp', { recursive: true })
  const [mode = 'demo', count] = process.argv.slice(2)
  if (mode === 'long') {
    const r = run({ id: 'marathon', n: +(count || 128), energy: { fault: 'mixed' } })
    write('long', r)
    console.log(format(brief(r)))
    assert.equal(r.status, 'ok')
  } else {
    const jobs = []
    if (mode === 'dock') {
      for (let i = 0; i < +(count || 60); i++) {
        const rand = random(36001 + i)
        rand()
        rand()
        jobs.push({
          seed: 36001 + i,
          only: true,
          energy: {
            offset: (rand() - 0.5) * 108,
            yaw: rand() * 11.8 - 5.9,
            target: 65 + rand() * 32,
            health: 70 + rand() * 30,
            ambient: 12 + rand() * 21,
            fault: i % 7 === 0 ? 'offset' : i % 9 === 0 ? 'blink' : 'none',
          },
        })
      }
    } else if (mode === 'faults') {
      for (const fault of [
        'wrong',
        'blind',
        'blink',
        'blocked',
        'offset',
        'detach',
        'outage',
        'blackout',
        'hot',
        'cold',
        'high',
        'over',
        'reverse',
        'probe',
        'cell',
        'stuck',
        'timeout',
        'lost',
        'mixed',
      ])
        jobs.push({ energy: { fault }, only: true })
      jobs.push({ id: 'carrying', energy: { fault: 'sag' } }, { energy: { soc: 11 } }, { abort: true })
    } else {
      for (const id of ['cycle', 'carrying', 'rendezvous', 'interrupt', 'tray', 'restore', 'chain', 'replan'])
        jobs.push({ id, energy: id === 'rendezvous' ? { target: 97 } : {} })
      jobs.push({ id: 'search', request: true, energy: { soc: 45 } })
    }
    const results = []
    const num = Math.min(3, jobs.length)
    await Promise.all(
      Array.from(
        { length: num },
        (_, i) =>
          new Promise((ok, fail) => {
            const w = new Worker(new URL(import.meta.url), {
              workerData: jobs
                .map((job, index) => ({ ...job, index }))
                .filter((job) => job.index % num === i),
            })
            w.on('message', (r) => {
              results.push(r)
              console.log(
                r.id,
                r.seed,
                r.config.fault,
                r.status,
                r.jobs,
                r.resumed,
                r.maxMm.toFixed(2),
                r.reason,
              )
            })
            w.on('error', fail)
            w.on('exit', (n) => (n ? fail(Error('worker ' + n)) : ok()))
          }),
      ),
    )
    results.sort(
      (a, b) => a.seed - b.seed || a.id.localeCompare(b.id) || a.config.fault.localeCompare(b.config.fault),
    )
    write(
      mode,
      results.map(({ profile, ...r }) => (mode === 'dock' ? brief(r) : r)),
    )
  }
}
