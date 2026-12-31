import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const base = process.env.LAB_URL || 'http://127.0.0.1:8765/'
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 1360, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const q = (s) => page.locator(s)
    const click = (s) => q(s).click()
    const has = (selector, t) =>
      page.waitForFunction(
        ([s, t]) => document.querySelector(s).textContent.includes(t),
        [selector, t],
      )
    const slider = async (id, n) =>
      q('#' + id).evaluate((e, v) => {
        e.value = v
        e.dispatchEvent(new Event('input'))
      }, n)
    page.setDefaultTimeout(15000)
    await page.goto(new URL('assembly15.html', base).href)
    await has('#strip', '650 mm')
    await has('#backend', cpu ? '软件 3D' : 'WebGL 2')
    const shot = async (name) => {
      if (process.env.SIM15_SHOTS && cpu)
        await page.screenshot({ path: 'docs/sim15-' + name + '.png' })
    }
    await shot('desk')
    for (const mode of ['inside', 'split']) {
      await click('[data-mode=' + mode + ']')
      await page.waitForTimeout(280)
      await shot(mode)
    }
    await click('#only-track')
    await has('#description', '张紧槽')
    await click('[data-view=top]')
    await click('[data-panel=joints]')
    await slider('lift', 65)
    await has('#strip', '683 mm')
    await slider('slide', 218)
    await has('#jointInfo', '29 mm')
    assert.equal(await q('#lift').inputValue(), '0')
    await click('[data-hand="1"]')
    assert.equal(await q('#slide').inputValue(), '0')
    await slider('pan', 95)
    await slider('tilt', -45)
    await click('#center')
    assert.equal(await q('#pan').inputValue(), '0')
    await click('#demo')
    await has('#demo', '暂停')
    await click('#demo')
    await click('[data-panel=load]')
    await slider('payload', 600)
    await has('#status', '超出')
    await slider('grade', 25)
    await slider('accel', 3)
    await has('#status', '越界')
    await q('#plate').selectOption('2')
    for (const [id, needle] of [
      ['drawing', 'ARC'],
      ['report', 'warnings'],
      ['bom', '电池'],
    ]) {
      const [d] = await Promise.all([page.waitForEvent('download'), click('#' + id)])
      assert.ok((await readFile(await d.path(), 'utf8')).includes(needle))
    }
    for (const width of [320, 390, 820, 960, 1360]) {
      await page.setViewportSize({ width, height: 900 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      cpu ? 'CPU' : 'WebGL 2',
      'assembly, views, interlocks, loads, exports, widths',
    )
  } finally {
    await b.close()
  }
}
