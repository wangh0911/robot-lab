import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { initial, Controller, age, select, schedule, policy } from '../tools/sim37/controller.mjs'
import { journal } from '../tools/sim37/store.mjs'
import { Watch, Duty } from '../web/mission37.mjs'
const read = (k) => JSON.parse(readFileSync(new URL('../docs/SIM37/' + k + '.json', import.meta.url)))
test('排程按释放时间、优先级、超时与静默时段选择', () => {
  const q = schedule(7)
  assert.equal(q.length, 21)
  assert.equal(select(schedule(1, 3, 2), 0).next.to, 2)
  assert.equal(select(schedule(1, 1, 3), 0).next.to, 3)
  assert.equal(select(q, 0).next.id, 'D1-2')
  assert.equal(select(q, 0).now, 27000)
  assert.equal(select(q, 21 * 3600).now, 31 * 3600)
  assert.equal(select([{ ...q[0], due: 26999 }, q[1]], 27000).next.id, 'D1-1')
  assert.equal(select([], 0), null)
  assert.throws(() => initial({ days: 15 }))
  assert.throws(() => initial({ fault: 'xyz' }))
})
test('日历老化与吞吐量共同影响容量，温度升高加速衰减，老化电池降级或报修', () => {
  const p = initial().power,
    t = { ...p }
  age(p, 57.72, 24, 24)
  age(t, 57.72, 24, 35)
  assert.ok(p.health < 94 && t.health < p.health && Math.abs(p.efc - 1) < 1e-9)
  assert.match(policy({ health: 78 }), /限速/)
  const c = new Controller(initial({ health: 69 }))
  c.start()
  assert.equal(c.s.mode, 'help')
  assert.equal(c.h, null)
  assert.throws(() => c.ack('旧事件'))
  c.ack(c.s.alarm.id)
  assert.throws(() => c.start())
})
test('诊断只由连续残差触发，无负载、短暂低速、正常复位不误报', () => {
  const m = new Watch()
  for (let i = 0; i < 39; i++) assert.equal(m.sample(0.4, true, 0.12), false)
  m.sample(0.01, true, 0.12)
  for (let i = 0; i < 100; i++) assert.equal(m.sample(0.4, false, 0.12), false)
  for (let i = 1; i <= 40; i++) assert.equal(m.sample(-0.25, true, 0.12), i === 40)
})
test('运行中断点落盘，服务重建后锁定待授权，恢复误差检查不允许跳过交付', (t) => {
  let copy
  const c = new Controller(initial({ soc: 66 }), (s) => (copy = structuredClone(s)))
  t.after(() => c.dispose())
  c.start()
  for (let i = 0; i < 600; i++) c.tick()
  assert.equal(copy.active.steps, 600)
  const b = new Controller(copy)
  t.after(() => b.dispose())
  assert.equal(b.s.mode, 'recover')
  b.tick()
  assert.equal(b.h, null)
  b.start()
  assert.equal(b.s.mode, 'rebuild')
  while (b.s.mode === 'rebuild') b.tick()
  assert.equal(b.s.mode, 'run')
  assert.deepEqual(b.h.p, c.h.p)
  b.interrupt()
  b.s.active.proof = 'changed'
  b.start()
  while (b.s.mode === 'rebuild') b.tick()
  assert.equal(b.s.mode, 'help')
  assert.match(b.s.alarm.text, /冲突/)
})
test('无授权不动作，暂停冻结，急停和求助回执跨进程保留', (t) => {
  mkdirSync('tmp', { recursive: true })
  const file = mkdtempSync('tmp/db37-') + '/test.db'
  let j = journal(file)
  const c = new Controller(j.read(), j.save)
  t.after(() => c.dispose())
  c.tick()
  assert.equal(c.h, null)
  c.start()
  c.tick()
  c.pause()
  const q = c.h.time
  c.tick()
  assert.equal(c.h.time, q)
  c.fail('测试急停', true)
  j.close()
  j = journal(file)
  const r = new Controller(j.read(), j.save)
  assert.equal(r.s.mode, 'stop')
  r.ack(r.s.alarm.id)
  assert.throws(() => r.start())
  assert.equal(j.read().alarm.ack, true)
  j.close()
  const broken = new DatabaseSync(file)
  broken.exec("UPDATE checkpoint SET body='{}'")
  broken.close()
  j = journal(file)
  assert.throws(() => j.read(), /校验失败/)
  j.close()
})
test('旧桩位失效后从三维相机重读，先确认身份再接通，断电保持隔离', (t) => {
  const h = new Duty({
    seed: 37,
    health: 91,
    soc: 19,
    known: 0,
    bay: 2,
    fault: 'move',
    box: {},
    to: 3,
    temp: 24,
  })
  t.after(() => h.dispose())
  h.start()
  for (let i = 0; h.active && !h.pack.on && i < 16000; i++) h.tick()
  assert.ok(h.pack.on && h.contact.closed && h.drive35.idle && !h.held, h.state)
  assert.deepEqual(
    h.probes.map((x) => x.bay),
    [0, 1, 2],
  )
  assert.deepEqual(h.probes[2].readings, ['1011001', '1011001'])
  assert.ok(h.probes[0].readings.every((k) => k === '—'))
  h.stop()
  assert.ok(!h.pack.on && h.pack.isolated)
})
test('三次独立进程硬中断测试，持物和充电断点没有重复交付', () => {
  const { checks, completed } = read('reboot')
  assert.equal(checks.length, 3)
  assert.deepEqual(
    checks.map((x) => x.jobs),
    [0, 0, 1],
  )
  assert.ok(
    checks.every(
      (x) => x.mode === 'recover' && !x.powerOn && x.observed - x.recovered <= (x.point === '充电' ? 10 : 1),
    ),
  )
  assert.equal(completed.length, 1)
  assert.deepEqual(
    completed[0].deliveries.map((e) => e.to),
    ['厨房交付点', '客厅交付点'],
  )
})
test('归档故障矩阵区分自主恢复、载物保护与需人工处理', () => {
  const r = read('faults')
  assert.equal(r.length, 15)
  const lookup = (f) => r.find((t) => t.fault === f)
  assert.ok(
    r.every(
      (t) =>
        !t.energized &&
        (t.mode === 'done' ? t.jobs === 2 && t.bay === t.confirmed : t.mode === 'help' && t.alarm),
    ),
  )
  assert.deepEqual(
    lookup('mix').diagnosis.map((t) => t.code),
    ['B01', 'B01', 'B02', 'M01', 'M02', 'M03', 'A01', 'A02'],
  )
  assert.match(lookup('loaded').alarm, /夹持/)
  assert.ok(!lookup('loaded').diagnosis.some((t) => t.code === 'M02'))
  assert.match(lookup('motor').alarm, /堵转/)
  assert.match(lookup('servo').alarm, /机械臂/)
  assert.ok(lookup('shade').probes[0].readings.length >= 4)
})
test('七天跨组传递位置与能量，按时完成，无错误交付和重复订单', () => {
  const r = read('week')
  assert.equal(r.days, 7)
  assert.equal(r.deliveries, 42)
  assert.equal(r.rounds, 21)
  assert.ok(r.elapsedHours > 144 && r.workingHours > 2 && r.charges >= 2)
  assert.ok(r.power.health < 88 && r.power.sleepWh > 0)
  assert.equal(new Set(r.jobs.map((t) => t.id)).size, 21)
  for (const [i, j] of r.jobs.entries()) {
    assert.ok(j.start >= j.release && j.end <= j.due && !j.collisions && j.deliveries.length === 2)
    assert.ok(j.deliveries.every((e) => e.uid === 1 && e.actual === e.observed))
    if (i) assert.ok(j.start >= r.jobs[i - 1].end && j.health < r.jobs[i - 1].health)
  }
})
