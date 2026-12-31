import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Mission36, lab } from '../web/mission36.mjs'
import { ID, see, switches, station, SEAT, FACE } from '../web/station36.mjs'
import { Battery, powerConfig, STAGE, thresholds } from '../web/energy36.mjs'
const setup = (t, c = lab('rendezvous')) => {
  const h = new Mission36(c)
  t.after(() => h.dispose())
  return h
}
const good = {
  temp: 22,
  voltage: 11,
  delta: 0.01,
  polarity: true,
  identity: true,
  contacts: true,
  idle: true,
  empty: true,
}
const read = (name) => JSON.parse(readFileSync(new URL('../docs/SIM36/' + name + '.json', import.meta.url)))
test('电池与场景输入校验，固定桩体不可与家具、物品重叠', () => {
  for (const c of [
    { soc: -1 },
    { soc: NaN },
    { target: 100 },
    { health: 59 },
    { fault: 'invalid' },
    { offset: 56 },
  ])
    assert.throws(() => powerConfig(c))
  const c = lab()
  c.furniture.push(station(c.energy))
  assert.throws(() => new Mission36(c), /家具重叠/)
  c.furniture.pop()
  Object.assign(c.items[0], { x: FACE, y: STAGE.y })
  assert.throws(() => new Mission36(c), /物品与充电桩/)
})
test('库仑积分与能量守恒，充电时间包含恒压降流', () => {
  const p = new Battery(powerConfig({ soc: 19, target: 98 }))
  const eta = p.eta * 60
  let cv = false
  while (p.soc < 0.98) {
    p.charge(1, { ...good, temp: p.temp, voltage: p.voltage })
    if (p.mode === '恒压') cv = true
    assert.ok(p.current >= -3 && p.voltage < thresholds.maxV)
  }
  assert.ok(cv && p.current > -2.9)
  assert.ok(Math.abs(eta - p.session) < 3)
  p.open()
  p.consume(12, 1)
  assert.ok(Math.abs(p.balance) < 1e-8 && p.service > 0 && p.loss > 0 && p.stored > 0)
})
test('额定与衰减电池的恒负载预测，负载上升后下调续航', () => {
  for (const health of [80, 100]) {
    const p = new Battery(powerConfig({ soc: 85, health }))
    const expected = p.duration * 60
    let t = 0
    while (p.soc > thresholds.critical + 0.0002) {
      p.consume(22, 1)
      t++
    }
    assert.ok(Math.abs(t / expected - 1) < 0.035)
    assert.throws(() => {
      for (let k = 0; k < 10; k++) p.consume(22, 1)
    }, /过低/)
    assert.ok(p.isolated)
  }
  const a = new Battery(powerConfig({ soc: 80 })),
    b = new Battery(powerConfig({ soc: 80 }))
  for (let i = 0; i < 120; i++) {
    a.consume(32, 1, 0.1)
    b.consume(13, 1, 0.1)
  }
  assert.ok(a.duration < b.duration && a.range < b.range)
})
test('断开互锁后保持隔离，异常电流、电压、温度、触点、身份、底盘、载物不能合闸', () => {
  for (const issue of [
    { temp: 44 },
    { temp: 4 },
    { temp: NaN },
    { voltage: 13 },
    { delta: -0.15 },
    { polarity: false },
    { contacts: false },
    { identity: false },
    { empty: false },
    { idle: false },
    { extraA: 2 },
    { extraA: NaN },
  ]) {
    const p = new Battery(powerConfig())
    p.charge(1, good)
    assert.throws(() => p.charge(1, { ...good, ...issue }))
    assert.ok(!p.on && p.isolated && p.current === 0)
    assert.throws(() => p.charge(1, good))
  }
  const p = new Battery(powerConfig())
  p.charge(1, good)
  assert.throws(() => p.consume(8, 0.005), /互锁/)
  assert.ok(!p.on && p.isolated)
})
test('真实渲染像素解码，可见不代表已接触，错位及压缩超限均拒绝', (t) => {
  const h = setup(t)
  Object.assign(h.p, STAGE)
  const m = see(h)
  assert.equal(m.code, ID)
  assert.ok(Math.abs(m.range - (STAGE.x - FACE)) < 0.003)
  assert.equal(see(h, true), null)
  assert.ok(!switches(h.p, h.cfg.energy).closed)
  const p = { ...STAGE, x: FACE + SEAT, y: STAGE.y + h.cfg.energy.offset / 1000 }
  assert.ok(switches(p, h.cfg.energy).closed)
  for (const d of [{ y: p.y + 0.007 }, { a: Math.PI + 0.023 }, { x: p.x - 0.009 }])
    assert.ok(!switches({ ...p, ...d }, h.cfg.energy).closed)
})
test('无授权不回桩，暂停冻结时钟，充电急停立即隔离并禁止恢复', (t) => {
  const h = setup(t)
  h.tick()
  assert.equal(h.time, 0)
  assert.ok(!h.requestCharge())
  h.start()
  for (let k = 0; k < 8000 && h.active && !h.pack.on; k++) h.tick()
  assert.ok(h.pack.on && h.atPlug && h.drive35.idle)
  h.paused = true
  const before = h.time
  h.tick()
  assert.equal(h.time, before)
  h.stop()
  assert.ok(!h.pack.on && h.pack.isolated && !h.start())
})
test('触点中断后重新对准，回放保留脱离前双触点状态，任务篡改禁止续行', (t) => {
  const c = lab('interrupt')
  c.energy.target = 55
  const h = setup(t, c)
  h.start()
  for (let k = 0; k < 20000 && h.active; k++) {
    h.tick()
    if (h.pack.on) h.orders[0].query = '非授权目标'
  }
  const charged = h.tape.filter((f) => f.energy.on)
  assert.ok(charged.length > 3 && charged.every((f) => f.energy.contact.closed && !f.load))
  assert.equal(h.result, 'stop')
  assert.match(h.state, /断点与当前任务冲突/)
  assert.equal(h.cycles[0].detach, 1)
  assert.ok(!h.cycles[0].resumed && !h.pack.on)
})
test('实时运行默认两趟，低电只中断一次，物体身份、左右臂及交付顺序保持', (t) => {
  const h = setup(t, lab()),
    original = h.items[0].body
  h.start()
  for (let k = 0; k < 80000 && h.active; k++) h.tick()
  assert.equal(h.result, 'ok', h.state)
  assert.equal(h.items[0].body, original)
  assert.deepEqual(
    h.ledger.map((e) => e.arm),
    [0, 1],
  )
  assert.equal(h.cycles.length, 1)
  const v = h.cycles[0]
  assert.ok(v.resumed && v.completed === 1 && v.start >= h.ledger[0].at && v.end < h.ledger[1].at)
})
const safe = (r) => {
  assert.equal(r.illegal + r.wrong + r.collisions, 0)
  assert.ok(!r.on && r.continuity && Math.abs(r.residualWh) < 1e-6)
  assert.ok(
    Math.abs(
      r.initial + r.closing.input - r.closing.wh - r.closing.used - r.serviceWh - r.lossWh - r.removedWh,
    ) < 1e-5,
  )
}
test('已归档 60 组随机姿态全部复位，9 个完整任务含载物、抢占、双臂和市电恢复', () => {
  const ds = read('dock'),
    demo = read('demo')
  assert.equal(new Set(ds.map((r) => r.seed)).size, 60)
  for (const r of ds) {
    safe(r)
    assert.ok(r.status === 'docked' && r.resumed === 1 && r.maxMm < 1 && r.maxDeg < 1 && r.maxGap < 3)
    assert.equal(r.attempts, r.config.fault === 'offset' ? 2 : 1)
  }
  assert.equal(demo.length, 9)
  for (const r of demo) {
    safe(r)
    assert.equal(r.status, 'ok')
    assert.equal(r.cycles, r.resumed)
    assert.equal(r.jobs, r.orders)
  }
  assert.ok(demo.find((r) => r.id === 'carrying').log.some((e) => e.held && e.text.includes('先交付')))
  assert.ok(demo.find((r) => r.id === 'search').visits[0].start > 10)
  assert.deepEqual(demo.find((r) => r.id === 'rendezvous').stages, ['恒流', '恒压'])
})
test('已归档 22 组故障逐项核验，拒绝用其他锁停原因代替预期故障', () => {
  const ds = read('faults')
  const expected = {
    sag: '电压骤降',
    blackout: '市电未恢复',
    blind: '标记丢失',
    blocked: '路线不可达',
    cell: '电芯压差',
    cold: '温度越界',
    high: '电压越界',
    hot: '温度越界',
    lost: '定位复核失败',
    over: '过流',
    probe: '采样异常',
    reverse: '极性错误',
    stuck: '继电器',
    timeout: '超时',
    wrong: '编码不匹配',
    abort: '急停',
    low: '余量不足',
  }
  const recovered = new Set(['blink', 'mixed', 'outage', 'detach', 'offset'])
  for (const r of ds) {
    safe(r)
    const k = r.config.fault === 'none' ? (r.config.soc === 11 ? 'low' : 'abort') : r.config.fault
    if (recovered.delete(k)) assert.ok(r.status === 'docked' && r.resumed === 1)
    else {
      assert.ok(
        r.status === 'stop' && r.isolated && r.resumed === 0 && r.reason.includes(expected[k]),
        r.reason,
      )
      delete expected[k]
    }
  }
  assert.equal(ds.length, 22)
  assert.equal(recovered.size + Object.keys(expected).length, 0)
})
test('同一物理世界连续 128 趟，断电与脱离后无漏单、重复、带电行驶', () => {
  const r = read('long')
  safe(r)
  assert.equal(r.status, 'ok')
  assert.equal(r.jobs, 128)
  assert.equal(r.ledger.length, 128)
  assert.equal(r.cycles, r.resumed)
  assert.ok(r.cycles >= 2 && r.seconds > 10800)
  assert.equal(r.visits[0].powerLoss, 1)
  assert.equal(r.visits[0].detach, 1)
  for (const v of r.visits) {
    assert.ok(r.ledger[v.completed - 1].at <= v.start && r.ledger[v.completed].at > v.end)
    assert.ok(Math.abs(v.after - r.config.target) < 0.02)
  }
  for (const [i, e] of r.ledger.entries()) {
    assert.ok(
      e.uid === 1 && e.reason === '交付' && e.arm === i % 2 && e.to === (i % 2 ? '客厅' : '书房') + '交付点',
    )
  }
})
