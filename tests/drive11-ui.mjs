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
    const p = await b.newPage({ viewport: { width: 1380, height: 1150 } })
    const errors = []
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('requestfailed', (r) => errors.push(r.url()))
    await p.addInitScript(() =>
      Object.defineProperty(navigator, 'serial', {
        get() {
          throw Error('unexpected serial access')
        },
      }),
    )
    await p.goto(new URL('drive11.html', base).href)
    const q = (s) => p.locator('#' + s)
    const wait = () => p.waitForFunction(() => !document.getElementById('save').disabled)
    await wait()
    assert.equal(await p.locator('tbody tr').count(), 3)
    const engine = await q('engine').textContent()
    if (cpu) assert.equal(engine, '软件 3D')
    assert.match(await q('finding').textContent(), /98\.3%/)
    const shot = async () => q('scene').screenshot()
    const first = await shot()
    assert(first.length > 10000)
    await p.screenshot({ path: cpu ? 'docs/sim11-cpu.png' : 'docs/sim11-desk.png', fullPage: true })
    await p.locator('[data-view=top]').click()
    assert(!first.equals(await shot()))
    await p.locator('[data-view=wide]').click()
    await p.locator('.legend [data-mode="0"]').click()
    await q('timeline').press('End')
    assert.match(await q('offset').textContent(), /-1226/)
    await p.locator('td [data-mode="1"]').click()
    assert.match(await q('offset').textContent(), /-506/)
    await p.locator('td [data-mode="2"]').click()
    await q('reset').click()
    await q('motor').click()
    await q('play').click()
    await p.waitForFunction(() => Number(document.getElementById('timeline').value) > 10)
    await p.keyboard.press('Escape')
    assert.match(await q('play').textContent(), /播放/)
    await q('dir').selectOption('-1')
    await q('side').selectOption('0')
    await q('rpm').fill('25')
    await q('distance').fill('1.5')
    await q('loss').fill('15')
    await q('slip').fill('25')
    assert.match(await q('status').textContent(), /已更改/)
    await q('run').click()
    await wait()
    await p.waitForFunction(() => Number(document.getElementById('timeline').value) > 8)
    await p.keyboard.press('Escape')
    assert.match(await q('conditions').textContent(), /倒车.*25 rpm.*左侧衰减 15%/)
    assert(Number(await q('l').textContent()) < 0)
    await q('fault').check()
    await q('run').click()
    await wait()
    await q('timeline').press('End')
    assert.match(await q('finding').textContent(), /左编码器失联/)
    const [download] = await Promise.all([p.waitForEvent('download'), q('save').click()])
    const raw = await readFile(await download.path(), 'utf8')
    assert(raw.includes('SIM11,PI + 纠偏,-1,25,1.5,左,15,25,1') && raw.includes('左编码器失联'))
    await q('restore').click()
    await q('run').click()
    await wait()
    await p.keyboard.press('Escape')
    assert.match(await q('finding').textContent(), /98\.3%/)
    for (const width of [320, 390, 768, 900, 1160]) {
      await p.setViewportSize({ width, height: 960 })
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'Overflow ' + width,
      )
    }
    assert.deepEqual(errors, [])
    console.log('PASS SIM 11', engine, '三维回放、切换轨迹、调参重跑、倒车、断线、CSV、窄屏')
  } finally {
    await b.close()
  }
}
