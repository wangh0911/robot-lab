import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sandbox, parse, lineOf, command } from '../web/serial09.mjs'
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
  s.send(command(s.v.id, 'A', level))
  assert.equal(s.step(50).mode, 2)
  s.send(command(s.v.id, 'H'))
  s.hold = true
  assert.equal(s.step(36).mode, 3)
  return s
}
test('XL9 帧与校验、启动锁止、自检版不出力', () => {
  const s = setup(0),
    v = s.v
  assert.equal(v.canArm, 0)
  s.send(command(v.id, 'A', 1))
  s.hold = true
  assert.equal(s.step(200).duty, 0)
  assert.equal(parse('XL9,'), undefined)
  assert.equal(
    parse(
      lineOf(['XL9', 1, '00000001', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).slice(0, -1) +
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
    frame = command(s.v.id, 'A', 3)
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
    s.send(command(s.v.id, 'A', i))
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
  s.send(command(s.v.id, 'A', 1))
  s.hold = true
  for (let i = 0; i < 200; i++) assert.equal(s.step(1).duty, 0)
  assert.equal(s.step(1).reason, 7)
})
