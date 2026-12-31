import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const b = await chromium.launch({ channel: 'chrome', args: ['--disable-webgl'] })
const base = process.env.LAB_URL || 'http://127.0.0.1:8765/'
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 1040 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(10000)
  await p.goto(new URL('wiring.html', base).href)
  const q = (s) => p.locator(s)
  const click = (s) => q(s).click()
  await q('#pcb button').first().waitFor()
  assert.equal(await q('tbody tr').count(), 47)
  await p.screenshot({ path: 'docs/sim08-wiring.png' })
  await click('[data-signal="ENC_LA"]')
  assert.match(await q('tr.active').innerText(), /J1.16/)
  await click('[data-tab="0"]')
  await q('#query').fill('ld19')
  assert.equal(await q('tbody tr').count(), 2)
  for (const [i, name] of ['接线表', '采购清单'].entries()) {
    await click('[data-tab="' + i + '"]')
    const [download] = await Promise.all([p.waitForEvent('download'), click('#download')])
    assert.equal(
      await readFile(await download.path(), 'utf8'),
      await readFile('docs/SIM08' + name + '.csv', 'utf8'),
    )
  }
  await click('[data-tab="3"]')
  assert(await q('#schematic svg').isVisible())
  await q('#schematic').screenshot({ path: 'docs/sim08-diagram.png' })
  await click('#safety')
  assert.equal(await q('#amps').textContent(), '5.58 A')
  await q('#vin').fill('18')
  assert.equal(await q('#amps').textContent(), '—')
  await q('#vin').fill('12.6')
  await q('#servo').fill('10')
  assert.match(await q('#calcNote').textContent(), /9 A/)
  async function fit() {
    for (const width of [320, 390, 800, 1024, 1360]) {
      await p.setViewportSize({ width, height: 1040 })
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        p.url() + ' overflow ' + width,
      )
    }
  }
  await fit()
  await click('[data-tab="0"]')
  await fit()
  await click('.go')
  await p.waitForFunction(() => !document.querySelector('#powerUp').disabled)
  await p.waitForFunction(() => document.getElementById('backend').innerText.includes('软件 3D'))
  assert(await q('#motorTrial').isDisabled())
  await p.screenshot({ path: 'docs/sim08-bench.png' })
  await click('#powerUp')
  await click('#motorTrial')
  await p.waitForFunction(() => document.getElementById('velocity').innerText !== '0.00 m/s')
  await click('#powerCut')
  assert.equal(await q('#velocity').innerText(), '0.00 m/s')
  assert(await q('#survey').isDisabled())
  await click('#powerUp')
  await p.waitForTimeout(240)
  assert.equal(await q('#velocity').innerText(), '0.00 m/s')
  await click('#estop')
  assert(await q('#powerUp').isDisabled())
  await click('#reset')
  assert(await q('#survey').isDisabled())
  await click('#powerUp')
  await click('#restart')
  assert(await q('#survey').isDisabled())
  await click('#visionDemo')
  assert(await q('#sendJob').isDisabled())
  await click('#powerUp')
  await click('#sendJob')
  await p.waitForFunction(() => document.getElementById('visionDemo').disabled)
  await click('#powerCut')
  assert(await q('#resume').isDisabled())
  await click('#powerUp')
  assert(!(await q('#resume').isDisabled()))
  await fit()
  assert.deepEqual(errors, [])
  console.log('PASS SIM 08 · 排针、分路估算、导出、断电、急停、复位不启动、移动布局')
} finally {
  await b.close()
}
