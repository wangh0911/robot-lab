import { Controller, initial } from './controller.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Worker, workerData, isMainThread, parentPort } from 'node:worker_threads'
const cases = [
  ['normal', 'done', 1],
  ['move', 'done', 0],
  ['shade', 'done', 0],
  ['missing', '所有候选位'],
  ['wrong', '编码不匹配'],
  ['stuck', 'done'],
  ['motor', '仍堵转'],
  ['loaded', '保持夹持'],
  ['arm', 'done'],
  ['servo', '制动待援'],
  ['hot', '温度越界'],
  ['mix', 'done'],
  ['normal', 'done', 2, 74],
  ['normal', '请检修', 0, 68],
  ['normal', '余量不足', 0, 94, 13],
]
function check([fault, expected, bay = 0, health = 94, soc = 22]) {
  const s = initial({ fault, bay, health, soc })
  const c = new Controller(s)
  c.start()
  for (let k = 0; s.mode === 'run' && k < 100000; k++) c.tick()
  const state = c.view(),
    r = {
      fault,
      bay: s.bay,
      health,
      soc,
      mode: s.mode,
      alarm: s.alarm?.text,
      confirmed: s.known,
      jobs: state.delivered,
      diagnosis: state.info?.diag,
      probes: state.info?.probes,
      energized: state.power.on,
    }
  console.log(fault, bay, health, soc, s.mode, r.alarm || s.known)
  if (expected === 'done') {
    assert.equal(s.mode, 'done')
    assert.equal(s.known, s.bay)
    assert.equal(r.jobs, 2)
  } else {
    assert.equal(s.mode, 'help')
    assert.ok(r.alarm.includes(expected), r.alarm)
    assert.throws(() => c.start())
    c.ack(s.alarm.id)
    assert.ok(s.alarm.ack && s.mode === 'help')
  }
  assert.equal(r.energized, false)
  c.dispose()
  return r
}
if (isMainThread) {
  const results = await Promise.all(
    [0, 1].map(
      (i) =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), { workerData: i })
          w.on('message', resolve)
          w.on('error', reject)
        }),
    ),
  )
  mkdirSync('docs/SIM37', { recursive: true })
  writeFileSync('docs/SIM37/faults.json', JSON.stringify(results.flat(), null, 2) + '\n')
} else parentPort.postMessage(cases.filter((_, i) => i % 2 === workerData).map(check))
