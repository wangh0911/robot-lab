import { batch, csv, summaryColumns } from '../web/report16.mjs'
import { trial } from '../web/rig16.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = new URL('../docs/SIM16/', import.meta.url)
mkdirSync(base, { recursive: true })
const results = batch()
assert.equal(results.filter((x) => x.result === '保护触发').length, 6)
assert.ok(results.some((x) => x.result === '失稳风险'))
assert.ok(results.some((x) => x.message === '夹持滑移'))
const save = (file, content) => writeFileSync(new URL(file, base), content)
save('matrix.csv', csv(results, summaryColumns))
for (const id of ['slope', 'step', 'brake', 'turn', 'grip', 'cycle', 'fault'])
  save(id + '.csv', csv(trial(id).rows))
console.table(
  Object.entries(Object.groupBy(results, (x) => x.result)).map(([s, x]) => ({
    result: s,
    count: x.length,
  })),
)
console.log('cases', results.length)
