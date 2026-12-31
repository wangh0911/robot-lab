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
      if (cpu && process.env.SIM20_SHOTS) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.screenshot({ path: 'docs/SIM20/' + name + '.png' })
      }
    }
    p.setDefaultTimeout(30000)
    const url = new URL('lab20.html', process.env.LAB_URL || 'http://127.0.0.1:8765/')
    await p.goto(url.href)
    await p.locator('#pose').waitFor()
    console.log(await txt('#backend'))
    assert.match(await txt('#backend'), cpu ? /软件/ : /WebGL/)
    assert.match(await txt('#strip'), /222/)
    await shot('desk')
    await click('[data-view=part]')
    await p.selectOption('#part', 'T01')
    await shot('wheel')
    await click('[data-tab=drive]')
    await p.fill('#stroke', '218')
    await click('[data-tab=fea]')
    await p.selectOption('#case', '4')
    await shot('frame')
    await click('[data-tab=cable]')
    assert.match(await txt('#metrics'), /76.4/)
    await shot('air')
    await click('[data-view=bare]')
    assert.match(await txt('#metrics'), /81.2/)
    await click('[data-tab=road]')
    await click('[data-view=orders]')
    assert.equal(await p.locator('tbody tr').count(), 11)
    await click('[data-tab=cost]')
    await p.fill('#extra', '0')
    assert.match(await txt('#metrics'), /8945/)
    await p.setViewportSize({ width: 390, height: 844 })
    await click('[data-tab=cad]')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.setViewportSize({ width: 1366, height: 960 })
    await click('#delivery')
    await p.waitForFunction(
      () =>
        document.getElementById('mechanical')?.textContent.includes('D20') &&
        document.getElementById('state')?.textContent.includes('等待授权'),
    )
    await p.waitForTimeout(800)
    await shot('courier')
    await click('#mechanical')
    await p.locator('#pose').waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
