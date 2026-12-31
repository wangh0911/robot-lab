import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
for (const cpu of [true, false]) {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 960 } })
    const errors = []
    p.on('pageerror', (e) => {
      console.log(e.stack)
      errors.push(e.message)
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    const click = (s) => p.click(s),
      txt = (s) => p.locator(s).textContent()
    const shot = async (name) => {
      if (cpu && process.env.SIM19_SHOTS) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.screenshot({ path: 'docs/SIM19/' + name + '.png' })
      }
    }
    p.setDefaultTimeout(24000)
    await p.goto(new URL('lab19.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
    await p.locator('#pose').waitFor()
    console.log(await txt('#backend'))
    assert.match(await txt('#backend'), cpu ? /软件/ : /WebGL/)
    assert.match(await txt('#strip'), /212/)
    await shot('desk')
    await p.fill('#pose', '51')
    assert.match(await txt('#metrics'), /9.0 mm/)
    await click('[data-view=mass]')
    assert.match(await txt('#metrics'), /19.32 kg/)
    await shot('mass')
    await click('[data-view=part]')
    await p.selectOption('#part', 'A01')
    assert.match(await txt('#metrics'), /25 页/)
    await click('[data-tab=drive]')
    await p.fill('#angle', '65')
    await p.fill('#stroke', '218')
    assert.equal(await p.inputValue('#angle'), '0')
    await shot('arm')
    await click('[data-view=jaw]')
    await p.fill('#gap', '66')
    await click('[data-tab=fea]')
    for (const k of ['A01', 'G01', 'T06']) {
      await click('[data-view=' + k + ']')
      await p.check('#bc')
      assert.equal(await p.locator('#data tbody tr').count(), 3)
      await shot(k)
    }
    await click('[data-tab=cable]')
    await shot('wire')
    await p.fill('#flow', '0')
    assert.match(await txt('#metrics'), /100.2/)
    await p.selectOption('#wire', 'J06')
    await click('[data-view=tray]')
    await p.setViewportSize({ width: 390, height: 844 })
    await click('[data-tab=cad]')
    await shot('phone')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
