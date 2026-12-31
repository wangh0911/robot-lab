import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = process.env.LAB_URL || 'http://127.0.0.1:8794/'
mkdirSync('tmp', { recursive: true })
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1160 } }),
      errors = []
    let sends = 0
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(35000)
    await p.route('**/api/vision31', async (route) => {
      if (route.request().method() === 'POST') sends++
      await route.fulfill({ json: { ready: false, model: 'TEST', host: 'test.invalid' } })
    })
    await p.goto(root + 'lab33.html')
    await p.waitForFunction(() => !document.getElementById('run').disabled)
    assert.match(await p.innerText('#backend'), cpu ? /软件/ : /WebGL/)
    await p.click('#setup summary')
    await p.check('#consent')
    await p.click('#run')
    assert.match(await p.innerText('#heard'), /请先配置/)
    await p.uncheck('#consent')
    await p.click('#setup summary')
    await p.selectOption('#speed', '8')
    const wait = (text) =>
      p.waitForFunction((q) => document.getElementById('status').textContent.includes(q), text, {
        timeout: 110000,
      })
    await p.selectOption('#case', 'under')
    await p.click('#run')
    await wait('禁止抽取')
    await p.selectOption('#case', 'same')
    await p.locator('.object').filter({ hasText: '右侧橙色方盒' }).click()
    assert.equal(await p.inputValue('#query'), '右侧橙色方盒')
    await p.selectOption('#case', 'hide')
    await p.click('#run')
    if (process.env.SIM33_LONG) {
      if (cpu) {
        await wait('取物完成')
        await p.screenshot({ path: 'tmp/33complete.png' })
        assert.match(await p.innerText('#checks'), /2 个观察位/)
      } else {
        await p.keyboard.press('Escape')
        await wait('锁定')
        await p.selectOption('#case', 'tea')
        await p.click('#run')
        await wait('取物完成')
        await p.click('#near')
        await p.waitForTimeout(450)
        await p.screenshot({ path: 'tmp/33tea.png' })
      }
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#download')])
      assert.equal(await d.failure(), null)
      await p.click('#reset')
      await p.click('#run')
    }
    await p.keyboard.press('Escape')
    await wait('锁定')
    assert.ok(await p.isDisabled('#run'))
    await p.setViewportSize({ width: 390, height: 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    assert.equal(sends, 0)
    console.log(cpu ? 'CPU' : 'WebGL 2', 'OK')
  } finally {
    await b.close()
  }
}
