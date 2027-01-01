import { Controller, initial } from './controller.mjs'
import { examples } from '../../web/plan38.mjs'
import { regions } from '../../web/sight33.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setImmediate as flush } from 'node:timers/promises'
import assert from 'node:assert/strict'
const jobs = [
  ['tidy'],
  ['tray'],
  ['chain'],
  ['follow'],
  ['guest', { guest: true }, '不匹配'],
  ['lost', { lost: true }, '丢失'],
  ['map'],
  ['blind', { blind: true }, '无法确认'],
  ['find'],
  ['recall'],
  ['moved', { move: true }],
  ['describe', { cloud: true }],
  ['fallback', { cloud: true }],
  ['conflict', { cloud: true }, '冲突'],
  ['arbitrary', { cloud: true }, '无法在本地'],
  ['custom', { label: '放耳机的小收纳盒', signature: '蓝色方盒' }],
  ['cloudCarry', { cloud: true, text: '把放耳机的小收纳盒送到书房' }],
  ['multi', { text: '找到我的茶叶罐，然后把它送到书房' }],
]
const dockTests = [
  [0.71, 1.58, 0],
  [1.03, 4.08, 0],
  [6.55, 2.25, -90],
  [3.4, 4.5, -143],
  [6.16, 4.68, -88],
  [7.25, 1.48, 180],
  [5.29, 3.44, 32],
  [3.47, 2.23, -141],
].map(([x, y, angle], i) => [
  'dock' + i,
  { mount: { x, y, angle }, text: '找到充电桩' },
  i === 6 ? '无法确认' : undefined,
])
const suite = process.argv[2] || 'home'
assert.ok(['home', 'dock'].includes(suite))
let prior = null
const out = []
for (const [key, options = {}, expected] of suite === 'dock' ? dockTests : jobs) {
  const text =
    options.text ||
    examples[key] ||
    (['guest', 'lost'].includes(key)
      ? examples.follow
      : key === 'blind'
        ? '找到充电桩'
        : ['arbitrary', 'custom', 'describe'].includes(key)
          ? examples.open
          : examples.find)
  const state = initial({ text, ...options }, ['recall', 'moved'].includes(key) ? prior : null)
  let count = 0,
    checkpoint,
    cut = false
  const vision = async (f) => {
    count++
    if (['fallback', 'arbitrary'].includes(key)) throw Error('offline')
    const hit = regions(f).find((g) => g.valid && g.color === '蓝')
    const box = hit?.rect.map((x, i) =>
      Math.round((999 * (i < 2 ? x : x + hit.rect[i - 2])) / (i % 2 ? 400 : 640)),
    )
    return { objects: hit ? [{ name: '识别对象', box, score: 0.98, match: true }] : [] }
  }
  const save = (s) => (checkpoint = structuredClone(s))
  let c = new Controller(state, save, vision)
  c.start()
  let ticks = 0
  while (['run', 'rebuild'].includes(c.s.mode) && ticks++ < 225000) {
    if (c.h?.pending) await flush()
    c.tick()
    if (
      !cut &&
      ((key === 'tidy' && c.h?.jobs === 1) ||
        (key === 'cloudCarry' && c.h?.cloudLog.length === 1 && !c.h.pending && c.h.time > 6))
    ) {
      c.interrupt()
      c = new Controller(JSON.parse(JSON.stringify(checkpoint)), save, vision)
      cut = true
      c.start()
    }
  }
  const s = c.s,
    v = c.view(),
    r = v.service
  const entry = {
    key,
    status: s.mode,
    expected: expected || 'done',
    reason: s.alarm?.text || '通过',
    steps: r.finished.length,
    answers: r.answers,
    jobs: v.metrics.items,
    distance: v.metrics.distance,
    diag: v.info?.diag,
    dual: r.dual,
    owner: r.owner,
    coverage: r.map?.coverage,
    scans: r.map?.scans,
    low: r.map?.low?.length,
    charges: r.charges,
    mount: options.mount,
    guide: r.guide,
    probes: v.info?.probes,
    hits: r.hits,
    invalid: r.invalid,
    mockResponses: count,
    cloud: r.cloud,
    reboots: s.reboots,
    result: s.done[0],
  }
  entry.pass = expected ? s.mode === 'help' && entry.reason.includes(expected) : s.mode === 'done'
  console.log(key, entry.pass, entry.reason, entry.jobs, entry.hits, entry.invalid, count)
  out.push(entry)
  if (['find', 'recall'].includes(key)) prior = s
  c.dispose()
  mkdirSync('docs/SIM38', { recursive: true })
  writeFileSync('docs/SIM38/' + suite + '.json', JSON.stringify(out, null, 2) + '\n')
}
assert.ok(out.every((r) => r.pass))
