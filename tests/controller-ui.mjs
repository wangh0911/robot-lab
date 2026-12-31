import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const cpu = process.argv.includes('--cpu')
const b = await chromium.launch({
  channel: 'chrome',
  args: [cpu ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 970 } })
  const errors = []
  p.on('pageerror', (e) => {
    console.log(e.stack)
    errors.push(e.message)
  })
  const click = (id) => p.locator('#' + id).click({ timeout: 11000 })
  const txt = (id) => p.locator('#' + id).innerText()
  const wait = (id, s) =>
    p.waitForFunction(([id, s]) => document.getElementById(id).textContent.includes(s), [id, s], {
      timeout: 12000,
    })
  const snap = async (name) => {
    if (!cpu) await p.locator('#controller').screenshot({ path: 'docs/' + name + '.png' })
  }
  await p.goto(new URL('?mcu=1', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  await wait('backend', cpu ? '软件 3D' : 'WebGL 2')
  await wait('ctrlNote', '首帧有效')
  assert.equal(await txt('boardState'), '待命')
  await click('weaken')
  await click('piLoop')
  await click('motorTrial')
  await wait('ctrlResult', '开环')
  assert.match(await txt('ctrlResult'), /-12.6°/)
  await click('restart')
  assert(await p.locator('#weaken').isChecked())
  await click('piLoop')
  await click('motorTrial')
  await wait('ctrlResult', '闭环')
  assert.match(await txt('ctrlResult'), /-5.0°/)
  console.log(await txt('trialBody'))
  await click('weaken')
  await click('spoil')
  await wait('ctrlNote', '校验失败')
  assert.equal((await txt('packet')).split(' ').length, 30)
  await wait('rxStats', '拒收 1')
  await click('holdWave')
  const f = await txt('sampleTime')
  await p.waitForTimeout(400)
  assert.equal(await txt('sampleTime'), f)
  await click('holdWave')
  await click('survey')
  await wait('state', '自主探索')
  await p.waitForTimeout(2300)
  if (!cpu) {
    await p.evaluate(() => window.scrollTo(0, 0))
    await p.screenshot({ path: 'docs/sim07-lab.png' })
  }
  await snap('sim07-board')
  await click('unplug')
  await wait('ctrlAlert', '串口超时')
  await wait('velocity', '0.00 m/s')
  assert(await p.locator('#resetBoard').isDisabled())
  await snap('sim07-fault')
  await click('unplug')
  await click('resetBoard')
  await wait('boardState', '待命')
  assert.equal(await txt('l'), '0.00 m/s')
  for (const [id, reason] of [
    ['noTicks', '左编码器无脉冲'],
    ['stall', '右驱动过流'],
  ]) {
    await click(id)
    await click('motorTrial')
    await wait('boardState', reason)
    assert(await p.locator('#survey').isDisabled())
    await click(id)
    await click('resetBoard')
    await wait('boardState', '待命')
  }
  const [download] = await Promise.all([p.waitForEvent('download'), click('dumpBoard')])
  const content = await readFile(await download.path(), 'utf8')
  const rows = content
    .trim()
    .split('\n')
    .slice(1)
    .map((s) => s.split(',').map(Number))
  assert(rows.every((row) => row.length === 28))
  assert(rows.some((row) => row[2] === -1))
  for (const bit of [1, 2, 16]) assert(rows.some((row) => row[25] === bit && !row[9] && !row[10]))
  console.log('导出采样点', rows.length)
  await click('moreCtl')
  assert(await p.locator('#scopeBox').isHidden())
  await click('moreCtl')
  for (const width of [1210, 1024, 890, 570, 390, 340, 320]) {
    await p.setViewportSize({ width, height: 840 })
    const bad = await p.evaluate(() =>
      Array.from(document.querySelectorAll('#controller, #controller *'))
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.id || el.className || el.tagName),
    )
    assert.deepEqual(bad, [], width + 'px clipped ' + bad)
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log('PASS 单片机、串口、开闭环、故障锁止与恢复、导出、窄屏')
} finally {
  await b.close()
}
