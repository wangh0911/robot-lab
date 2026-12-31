import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('tmp', { recursive: true })
const url = process.env.LAB_URL || 'http://127.0.0.1:8795/'
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1190 } })
    p.setDefaultTimeout(25000)
    const errors = []
    p.on('pageerror', (e) => {
      console.log(e.stack)
      errors.push(e.message)
    })
    let sends = 0
    await p.route('**/api/vision31', (route) => {
      if (route.request().method() === 'POST') sends++
      return route.fulfill({ json: { host: 'test.invalid', model: 'TEST', ready: false } })
    })
    await p.goto(url + 'lab34.html')
    const wait = (s) =>
      p.waitForFunction((s) => document.getElementById('status').textContent.includes(s), s, {
        timeout: 130000,
      })
    await p.waitForFunction(() => !document.getElementById('run').disabled)
    assert.match(await p.innerText('#backend'), cpu ? /软件/ : /WebGL/)
    await p.waitForTimeout(350)
    if (cpu && process.env.SIM34_LONG) await p.screenshot({ path: 'tmp/34start.png' })
    await p.click('#setup summary')
    await p.check('#consent')
    await p.click('#run')
    assert.match(await p.innerText('#heard'), /请先/)
    await p.uncheck('#consent')
    await p.click('#setup summary')
    await p.selectOption('#speed', '48')
    await p.selectOption('#case', 'full')
    await p.click('#run')
    await wait('占用')
    await p.selectOption('#case', cpu ? 'chain' : 'transit')
    await p.click('#run')
    await p.click('#pause')
    const time = await p.innerText('#time')
    await p.waitForTimeout(170)
    assert.equal(await p.innerText('#time'), time)
    await p.click('#pause')
    if (process.env.SIM34_LONG) {
      if (cpu) {
        await p.waitForFunction(() => document.getElementById('proof').childElementCount > 0, null, {
          timeout: 55000,
        })
        await p.screenshot({ path: 'tmp/34pickup.png' })
      }
      await wait('已返回客厅')
      await p.evaluate(() => window.scrollTo(0, 0))
      await p.screenshot({ path: cpu ? 'tmp/34chain.png' : 'tmp/34transit.png', fullPage: true })
      assert.equal(await p.innerText('#count'), cpu ? '3 / 3' : '1 / 1')
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#download')])
      assert.equal(await d.failure(), null)
      await p.click('#reset')
      await p.click('#run')
    }
    await p.keyboard.press('Escape')
    await wait('急停')
    await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForTimeout(260)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    assert.equal(sends, 0)
    console.log(cpu ? 'CPU' : 'WebGL 2', 'OK')
  } finally {
    await b.close()
  }
}
