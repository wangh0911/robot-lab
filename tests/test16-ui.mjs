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
    const p = await b.newPage({ viewport: { width: 1390, height: 1040 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    p.setDefaultTimeout(35000)
    const wait = (id, t) =>
      p.waitForFunction(([id, t]) => document.getElementById(id)?.textContent.includes(t), [id, t])
    const click = (s) => p.locator(s).click(),
      pick = (id) => click('[data-case=' + id + ']')
    const adjust = (id, v) =>
      p.locator('#' + id).evaluate((e, v) => {
        e.value = v
        e.dispatchEvent(new Event('input'))
      }, v)
    const shot = async (k) => {
      if (cpu && process.env.SIM16_SHOTS) {
        await p.waitForTimeout(500)
        await p.screenshot({ path: 'docs/SIM16/' + k + '.png' })
      }
    }
    await p.goto(new URL('test16.html', base).href)
    await wait('backend', cpu ? '软件 3D' : 'WebGL 2')
    await wait('summary', '抵达终点')
    await shot('desk')
    await click('#run')
    await wait('play', '暂停')
    await click('#play')
    await pick('step')
    await shot('step')
    await adjust('step', 40)
    await wait('summary', '通行受阻')
    await click('#reset')
    await wait('summary', '抵达终点')
    await click('[data-view=side]')
    await pick('brake')
    await wait('summary', '制动距离')
    await adjust('seek', 1)
    await p.selectOption('#metric', 'margin')
    await wait('reading', 'mm')
    await pick('carpet')
    await wait('summary', '抵达终点')
    await pick('turn')
    await wait('summary', '转弯完成')
    await pick('grip')
    await wait('summary', '取放完成')
    await shot('grip')
    await adjust('friction', 0.08)
    await wait('summary', '夹持滑移')
    await pick('cycle')
    await wait('summary', '达到储备线')
    await shot('cycle')
    await pick('fault')
    await wait('summary', '堵转锁止')
    await p.selectOption('#fault', 'hot')
    await wait('summary', '过热')
    await p.selectOption('#fault', 'link')
    await wait('summary', '通信超时')
    await p.selectOption('#fault', 'low')
    await wait('summary', '低电量')
    await click('#batch')
    await wait('totals', '共 93 组')
    assert.equal(await p.locator('#results tr').count(), 93)
    await p.selectOption('#filter', '失稳风险')
    await p.locator('#results button').first().click()
    await wait('summary', '失稳风险')
    for (const id of ['download', 'saveBatch']) {
      const [d] = await Promise.all([p.waitForEvent('download'), click('#' + id)])
      const rows = (await readFile(await d.path(), 'utf8')).trim().split(/\r?\n/)
      if (id === 'saveBatch') assert.equal(rows.length, 94)
      else assert.ok(rows.length > 50)
    }
    for (const width of [320, 390, 820, 900, 1280]) {
      await p.setViewportSize({ width, height: 950 })
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      cpu ? 'CPU' : 'WebGL 2',
      '8 rigs, 93 runs, playback, warnings, exports, 5 widths',
    )
  } catch (e) {
    console.log(e.message)
    throw e
  } finally {
    await b.close()
  }
}
