import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, Sandbox, parse, lineOf, command } from '../web/serial10.mjs'
import {
  fit,
  traceDifference,
  example,
  replay,
  countScale,
  stats,
  csv,
  importRuns,
  Recorder,
} from '../web/runs10.mjs'
const cfg = (i) => ({ ...defaults, dir: i > 3 ? -1 : 1, ff: 100 + ((i - 1) % 3) * 50 })
function setup(build = 1) {
  const s = new Sandbox(build)
  let v = s.step(500)
  assert(v.canZero)
  s.send(command(v.id, 'Z'))
  v = s.step(10)
  assert(v.zero === 1122)
  s.k1 = true
  s.v = s.step(500)
  return s
}
function armed(level = 1) {
  const s = setup()
  assert(s.v.canArm)
  s.send(command(s.v.id, 'A', cfg(level)))
  assert.equal(s.step(50).mode, 2)
  s.send(command(s.v.id, 'H'))
  s.hold = true
  assert.equal(s.step(36).mode, 3)
  return s
}
test('XL10 帧与校验、启动锁止、自检版不出力', () => {
  const s = setup(0),
    v = s.v
  assert.equal(v.canArm, 0)
  s.send(command(v.id, 'A', defaults))
  s.hold = true
  assert.equal(s.step(200).duty, 0)
  assert.equal(parse('XL10,'), undefined)
  assert.equal(
    parse(
      lineOf(['XL10', 1, '00000001', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).slice(0, -1) +
        'X',
    ),
    undefined,
  )
  const blank = new Sandbox()
  blank.k1 = true
  assert(!blank.step(500).canZero)
  assert(!blank.step(500).canArm)
})
test('无按钮不出力，过期指令和按住按钮上电不能启动', () => {
  const s = setup(),
    frame = command(s.v.id, 'A', cfg(3))
  s.hold = true
  s.step(50)
  s.send(frame)
  assert.equal(s.step(50).mode, 1)
  s.hold = false
  s.step(600)
  s.send(frame)
  for (let i = 0; i < 101; i++) {
    s.send(command(s.v.id, 'H'))
    assert.equal(s.step(50).duty, 0)
  }
  s.send(frame)
  assert.equal(s.step(20).mode, 1)
})
test('双向六档均限幅，500 ms 到期，旧票不续跑', () => {
  for (let i = 1; i <= 6; i++) {
    const s = armed(i)
    for (let k = 0; k < 9; k++) {
      s.send(command(s.v.id, 'H'))
      const v = s.step(50)
      assert.equal(v.mode, 3)
      assert(Math.abs(v.duty) <= 200)
      assert.equal(Math.sign(v.duty), i > 3 ? -1 : 1)
    }
    const after = s.step(50)
    assert.equal(after.mode, 1)
    assert.equal(after.duty, 0)
    assert.notEqual(after.id, s.v.id)
    s.send(command(s.v.id, 'A', cfg(i)))
    assert.equal(s.step(20).duty, 0)
  }
})
for (const [issue, reason] of [
  ['encoder', 8],
  ['reverse', 9],
  ['stall', 6],
  ['bumper', 3],
  ['bus', 4],
  ['k1', 2],
  ['link', 7],
  ['format', 11],
]) {
  test('故障锁止及断动力复位 ' + issue, () => {
    const s = armed()
    s.issue = issue
    if (issue === 'k1') s.k1 = false
    if (issue === 'format') s.send('X9A000000001FFFF\n')
    for (let i = 0; i < 5; i++) {
      if (issue !== 'link') s.send(command(s.v.id, 'H'))
      s.step(50)
    }
    const v = s.step(1)
    assert.equal(v.reason, reason)
    assert.equal(v.duty, 0)
    s.send('!')
    s.send(command(v.id, 'C'))
    assert.equal(s.step(2).mode, 4)
    s.k1 = false
    s.hold = false
    s.issue = ''
    s.step(700)
    s.send(command(v.id, 'C'))
    assert.equal(s.step(1).mode, 0)
  })
}
test('松手或停止立即撤销，调度停顿也会锁止', () => {
  for (const action of ['松手', '停止', '暂停']) {
    const s = armed()
    if (action === '松手') s.hold = false
    if (action === '停止') s.send('!')
    if (action === '暂停') s.core.sample9(s.time + 20, 31, 11000, 1122, 0, 0)
    assert.equal(s.step(1).duty, 0)
    assert.equal(s.core.reg9(0), action === '暂停' ? 4 : 1)
  }
})

test('授权后没有独立心跳，即使按钮按下也不输出', () => {
  const s = setup()
  s.send(command(s.v.id, 'A', defaults))
  s.hold = true
  for (let i = 0; i < 200; i++) assert.equal(s.step(1).duty, 0)
  assert.equal(s.step(1).reason, 7)
})

test('PI 只接受同向完整开环验证，故障后验证失效', () => {
  const s = setup(),
    pi = { ...defaults, pi: 1 }
  function denied(c) {
    s.send(command(s.v.id, 'A', c))
    const v = s.step(20)
    assert.equal(v.mode, 1)
    assert.equal(v.duty, 0)
    assert.equal(v.bad, s.v.bad + 1)
    s.v = v
  }
  denied(pi)
  function start(c) {
    s.send(command(s.v.id, 'A', c))
    assert.equal(s.step(20).mode, 2)
    s.hold = true
    s.send(command(s.v.id, 'H'))
    assert.equal(s.step(40).mode, 3)
  }
  start(defaults)
  s.hold = false
  s.v = s.step(800)
  denied(pi)
  start(defaults)
  for (let i = 0; i < 25; i++) {
    s.send(command(s.v.id, 'H'))
    s.step(20)
  }
  s.hold = false
  s.v = s.step(800)
  assert(s.v.canArm)
  assert.equal(s.v.verified, 1)
  denied({ ...pi, dir: -1 })
  denied({ ...pi, cpr: 6550 })
  start(pi)
  s.issue = 'reverse'
  for (let i = 0; i < 5; i++) {
    s.send(command(s.v.id, 'H'))
    s.step(20)
  }
  assert.equal(s.step(1).reason, 9)
  assert.equal(s.step(1).verified, 0)
})
test('参数边界与正确校验但越界的帧仍被 C 拒绝', () => {
  const s = setup()
  for (const invalid of [
    { dir: 0 },
    { pi: 2 },
    { ff: 201 },
    { kp: 11 },
    { ki: 81 },
    { cpr: 5999 },
    { target: 17 },
    { target: 5 },
    { ff: 99 },
  ])
    assert.throws(() => command(s.v.id, 'A', { ...defaults, ...invalid }))
  const head = command(s.v.id, 'A', defaults).slice(0, 24)
  const unsafe = head.slice(0, 14) + 'FF' + head.slice(16)
  s.send(unsafe + lineOf([unsafe]).slice(-4) + '\n')
  assert.equal(s.step(10).bad, 1)
  assert.equal(s.step(10).mode, 1)
})
test('高增益双向 PI 均受斜坡与 20% 上限约束', () => {
  for (const dir of [1, -1]) {
    const r = replay({ ...defaults, dir, pi: 1, target: 16, kp: 10, ki: 80, ff: 200 }, 25)
    assert(stats(r).complete)
    assert(
      r.points.every(
        (p) => Math.sign(p.duty) === dir && Math.abs(p.duty) <= Math.min(200, 80 + p.t),
      ),
    )
    assert(r.points.at(-1).rpm * dir > 10)
  }
})
test('正反转三档拟合，扰动下 PI 降低误差且增加电流', () => {
  for (const dir of [1, -1]) {
    const { calibration, pair } = example(dir)
    const fitLine = fit(calibration)
    assert.equal(fitLine.predict(12), 129)
    assert.throws(() => fitLine.predict(6))
    const [a, b] = pair.map(stats)
    assert(a.complete && b.complete && a.n === 25 && b.n === 25)
    assert.equal(a.tailError.toFixed(3), '3.004')
    assert.equal(b.tailError.toFixed(3), '1.164')
    assert(b.rmse < a.rmse && b.peak > a.peak)
    assert.equal(countScale(dir * 32665, 5), 6533)
  }
  for (const pair of [
    [123, 0],
    [1, 2],
    [8000, 1],
  ])
    assert.throws(() => countScale(...pair))
})
test('拒绝混合批次、缺帧、故障、压差、非单调与不可线性拟合记录', () => {
  const [a, b, c] = example().calibration
  for (const changes of [
    { source: 'MOTOR' },
    { session: 2 },
    { dir: -1 },
    { cpr: 6600 },
    { pi: 1 },
    { loss: 25 },
    { outcome: 'stop' },
    { outcome: 'fault7' },
    { points: b.points.filter((p, i) => i !== 9) },
    ...[{ bus: 10600 }, { rpm: 3 }, { rpm: 9.5 }].map((o) => ({
      points: b.points.map((p) => ({ ...p, ...o })),
    })),
  ])
    assert.throws(() => fit([a, { ...b, ...changes }, c]))
})
test('导入导出保留数据与批次，实板标记不能当作本次串口采集', () => {
  const { calibration, pair } = example()
  const file = csv([...calibration, ...pair])
  const list = importRuns(file)
  assert(list.every((x) => x.source === 'IMPORT'))
  assert.equal(fit(list).predict(12), 129)
  assert.deepEqual(stats(list.at(-1)), stats(pair[1]))
  const tagged = importRuns(
    csv(calibration.map((r, i) => ({ ...r, source: 'MOTOR', session: i === 0 ? 1 : 2 }))),
  )
  assert(tagged.every((x) => x.source === 'FILE'))
  assert.throws(() => fit(tagged))
  assert.throws(() => importRuns(file + file.trim().split('\n')[1]))
  assert.throws(() => importRuns(file.replace('DEMO', '=cmd')))
  assert.throws(() => importRuns(file.replace('6533', '9999')))
})
test('SIM 09 兼容旧表头，参考值取导入目标，不能参与拟合', () => {
  const legacy =
    '来源,毫秒,状态,故障,输入位,母线mV,电流ADCmV,零点mV,电流mA,累计计数,转速rpm,PWM千分比,峰值mA,坏帧\nMOTOR,532,3,0,31,11000,1130,1122,89,10,2.00,-100,100,0'
  const [r] = importRuns(legacy, 11)
  assert.equal(r.source, 'FILE')
  assert.equal(r.target, 11)
  assert.equal(r.dir, -1)
  assert(!stats(r).complete)
  assert(importRuns(csv([r]))[0].legacy)
})
test('串口记录去重并保留断线状态', () => {
  const s = armed(),
    rec = new Recorder()
  const v = s.step(20)
  rec.push(v, 'SIM', 0)
  rec.push(v, 'SIM', 0)
  const r = rec.finish()
  assert.equal(r.points.length, 1)
  assert.equal(r.outcome, 'lost')
  assert(!stats(r).complete)
})

test('试次间误差限制在共有的插值区间，拒绝断线数据', () => {
  const [a, b] = example().pair
  for (const [r, offset] of [
    [a, 0],
    [b, 7],
  ]) {
    r.points.forEach((p) => {
      p.t += offset
      p.rpm = p.t / 50 + (offset ? 2 : 0)
    })
  }
  const { n, rmse } = traceDifference(a, b)
  assert.equal(n, 24)
  assert(Math.abs(rmse - 2) < 1e-8)
  b.outcome = 'lost'
  assert.equal(traceDifference(a, b), null)
})
