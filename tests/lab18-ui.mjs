import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1390, height: 1010 } })
    const errors = []
    p.on('pageerror', (e) => {
      console.log(e.stack)
      errors.push(e.message)
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    p.setDefaultTimeout(90000)
    const wait = (s, t) =>
      p.waitForFunction(([s, t]) => document.querySelector(s)?.textContent.includes(t), [s, t])
    const click = (s) => p.locator(s).click()
    const shot = async (name) => {
      if (cpu && process.env.SIM18_SHOTS) {
        await p.evaluate(() => scrollTo(0, 0))
        await p.waitForTimeout(500)
        await p.screenshot({ path: 'docs/SIM18/' + name + '.png' })
      }
    }
    const save = async (s) => {
      const down = p.waitForEvent('download')
      await click(s)
      return (await down).suggestedFilename()
    }
    await p.goto(new URL('lab18.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
    await wait('#backend', cpu ? '软件 3D' : 'WebGL 2')
    await wait('#strip', '14.00 kg')
    await shot('desk')
    await click('[data-id=B]')
    await wait('#strip', '14.77 kg')
    await wait('#result', '支重轮')
    await click('[data-tab=clearance]')
    await wait('#cad', '跨组交叠 90')
    await click('#isolate')
    await wait('#caption', '静态交叠')
    await click('#restore')
    await click('[data-id=L]')
    await wait('#cad', '跨组交叠 0')
    await click('[data-p=impact]')
    await wait('#result', '肩驱动')
    await click('[data-p=box]')
    await wait('#result', '近地')
    await click('#scan')
    await wait('#scanStatus', '1364')
    await click('[data-sample=height]')
    await wait('#result', '限高')
    await click('#default')
    await click('[data-tab=weight]')
    await click('[data-sheet="2"]')
    await shot('plate')
    assert.equal(await save('#dxf'), 'L03.dxf')
    assert.match(await save('#save'), /校核/)
    await click('[data-tab=missions]')
    assert.equal(await p.locator('#jobtable tbody tr').count(), 11)
    await click('[data-view=whole]')
    for (const width of [320, 390, 820, 900, 1280]) {
      await p.setViewportSize({ width, height: 830 })
      const diff = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(diff <= 1, width + ' overflow ' + diff)
    }
    await click('#delivery')
    await wait('#mechanical', '轻量版')
    await wait('#state', '等待授权')
    await p.setViewportSize({ width: 1380, height: 965 })
    await p.selectOption('#speed', '16')
    await p.fill('#text', '小砾，授权把杯子送到书房')
    await p.press('#text', 'Enter')
    await wait('#frame', '复核帧')
    await p.selectOption('#speed', '1')
    await wait('#state', '提起物品')
    await shot('delivery')
    await p.selectOption('#speed', '16')
    await wait('#state', '配送完成')
    await click('a[href*="home13.html"]')
    await wait('#mechanical', '轻量版')
    await click('#mechanical')
    await wait('#strip', '14.00 kg')
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      cpu ? 'CPU' : 'WebGL2',
      'paired views, sweep, export, five widths, L dispatch',
    )
  } finally {
    await b.close()
  }
}
