import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const cpu = process.argv.includes('--cpu')
const browser = await chromium.launch({
  channel: 'chrome',
  args: [cpu ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  const errors = []
  p.on('pageerror', (e) => {
    console.log(e.stack)
    errors.push(e.message)
  })
  const click = (id) => p.locator('#' + id).click({ timeout: 8500 })
  const txt = (id) => p.locator('#' + id).innerText()
  const has = (id, s) =>
    p.waitForFunction(([id, s]) => document.getElementById(id).textContent.includes(s), [id, s], {
      timeout: 10000,
    })
  const snap = async (id, f) => {
    if (!cpu) await p.locator('#' + id).screenshot({ path: 'docs/' + f + '.png' })
  }
  await p.goto(new URL('?hardware=1&mcu=0', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  await p.locator('#demo:enabled').waitFor({ timeout: 13000 })
  await has('backend', cpu ? '软件 3D' : 'WebGL 2')
  await has('rigMode', '基准')
  for (const [mode, name] of [
    ['base', '基准'],
    ['floor', '日常地面'],
    ['slick', '湿滑地面'],
  ]) {
    await click('restart')
    await click('rig-' + mode)
    await click('shortRun')
    await has('trialBody', name)
    assert.equal(await txt('l'), '0.00 m/s')
  }
  console.log('同指令对照', await txt('trialBody'))
  const rows = await p.locator('#trialBody .trialRow').allInnerTexts()
  assert.equal(rows.length, 3)
  assert(rows[0].includes('25.4') && rows[0].includes('-4.1') && rows[2].includes('32.2'))
  await click('survey')
  await has('state', '自主探索')
  await p.waitForTimeout(4200)
  assert(await p.locator('#rig-heavy').isDisabled())
  await click('lowPower')
  await has('state', '低电保护')
  assert(await p.locator('#survey').isDisabled())
  await click('restart')
  await has('rigMode', '低电保护')
  await click('newPack')
  await has('rigMode', '湿滑地面')
  assert.equal(await txt('velocity'), '0.00 m/s')
  await click('survey')
  await p.waitForFunction(
    () => parseFloat(document.querySelector('#lostMotion').innerText) > 30,
    null,
    { timeout: 26000 },
  )
  await snap('rig', 'sim06-ui')
  if (!cpu) {
    await p.evaluate(() => window.scrollTo(0, 0))
    await p.screenshot({ path: 'docs/sim06-lab.png' })
  }
  await click('cancel')
  const [download] = await Promise.all([p.waitForEvent('download'), click('csvRig')])
  const data = await readFile(await download.path(), 'utf8')
  assert(
    data.includes('纯里程误差cm') &&
      data.includes('自主探索') &&
      data.trim().split('\n').length > 8,
  )
  await click('restart')
  await p.locator('#hw-left').fill('11')
  await click('applyRig')
  await has('rigMode', '自定义')
  await click('rig-heavy')
  await p.locator('#tabs button').nth(1).click()
  const arm = (word) =>
    p.locator('#arms>div').last().getByRole('button', { name: word, exact: true }).click()
  await arm('摆放试块')
  await p.waitForTimeout(900)
  await arm('闭合')
  await has('rigWarn', '负载超限')
  await has('grams', '330 g')
  assert(await p.locator('#survey').isDisabled())
  await snap('rig', 'sim06-overload')
  await click('removeMass')
  await has('grams', '80 g')
  await arm('抬起')
  await has('arm1', '65°')
  await click('estop')
  await click('newPack')
  assert.equal(await txt('state'), '急停锁定')
  for (const width of [1220, 1024, 890, 580, 390, 340, 320]) {
    await p.setViewportSize({ width, height: 820 })
    const clips = await p.evaluate(() =>
      Array.from(document.querySelectorAll('#rig, #rig *'))
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.id || el.className || el.tagName),
    )
    assert.deepEqual(clips, [], 'clipped ' + width + ' ' + clips)
  }
  assert.deepEqual(errors, [])
  console.log('PASS 硬件预设、曲线与对照表、低电、日志下载、负载保护和响应式布局')
} finally {
  await browser.close()
}
