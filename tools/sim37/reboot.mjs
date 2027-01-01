import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
mkdirSync('tmp', { recursive: true })
const folder = mkdtempSync('tmp/reboot37-')
const port = Number(process.env.CHECK37 || 16847)
const origin = 'http://127.0.0.1:' + port
let child, id
async function call(path, data) {
  const r = await fetch(
    origin + '/api37/' + path,
    data
      ? {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify({ id, ...data }),
        }
      : {},
  )
  const s = await r.json()
  assert.ok(r.ok, s.error)
  return s
}
async function boot() {
  child = spawn(process.execPath, ['Start37.mjs'], {
    env: { ...process.env, PORT37: port, STORE37: folder + '/state.db', NODE_NO_WARNINGS: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  const [message] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('server exited')
    }),
  ])
  assert.ok(String(message).includes(origin))
  const s = await call('status')
  id = s.id
  return s
}
async function cut() {
  const end = once(child, 'exit')
  child.kill('SIGKILL')
  await end
  child = null
}
async function until(f) {
  const start = Date.now()
  for (;;) {
    const s = await call('status')
    if (f(s)) return s
    assert.ok(
      Date.now() - start < 140000 && !['stop', 'done', 'help'].includes(s.mode),
      s.mode + ' ' + JSON.stringify(s.alarm),
    )
    await wait(50)
  }
}
const checks = []
try {
  await boot()
  id = (await call('status')).id
  await call('config', { options: { soc: 22, fault: 'mix' } })
  id = (await call('status')).id
  await call('speed', { value: 40 })
  await call('start', {})
  for (const [point, filter] of [
    ['充电', (s) => s.power.on && s.power.soc > 30],
    ['夹持', (s) => s.mode === 'run' && s.frame.load],
    ['首件已交付', (s) => s.mode === 'run' && s.delivered === 1],
  ]) {
    const before = await until(filter)
    await cut()
    const fresh = await boot()
    assert.equal(fresh.mode, 'recover')
    assert.ok(!fresh.power.on)
    assert.equal(fresh.delivered, before.delivered)
    await wait(200)
    assert.equal((await call('status')).clock, fresh.clock)
    checks.push({
      point,
      observed: before.clock,
      recovered: fresh.clock,
      steps: fresh.steps,
      jobs: fresh.delivered,
      mode: fresh.mode,
      powerOn: fresh.power.on,
    })
    console.log(checks.at(-1))
    await call('speed', { value: 100 })
    await call('start', {})
  }
  const finished = await until((s) => s.mode === 'done')
  assert.equal(finished.delivered, 2)
  assert.equal(finished.reboots, 3)
  const r = await call('report')
  assert.equal(r.done.length, 1)
  assert.deepEqual(
    r.done[0].deliveries.map((e) => e.to),
    ['厨房交付点', '客厅交付点'],
  )
  await cut()
  const completed = await boot()
  assert.equal(completed.mode, 'done')
  assert.equal(completed.delivered, 2)
  mkdirSync('docs/SIM37', { recursive: true })
  writeFileSync('docs/SIM37/reboot.json', JSON.stringify({ checks, completed: r.done }, null, 2) + '\n')
  console.log('3 process kills and cold restarts, one completed round, no duplicate delivery')
} finally {
  if (child && child.exitCode === null) await cut()
}
