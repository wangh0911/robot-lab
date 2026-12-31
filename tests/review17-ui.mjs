import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1390, height: 1000 } })
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    p.setDefaultTimeout(25000)
    const click = (s) => p.locator(s).click(),
      page = (k) => click('#pages [data-page=' + k + ']')
    const wait = (s, t) =>
      p.waitForFunction(([s, t]) => document.querySelector(s).textContent.includes(t), [s, t])
    const shot = async (k) => {
      if (cpu && process.env.SIM17_SHOTS) {
        await p.waitForTimeout(350)
        await p.screenshot({ path: 'docs/SIM17/' + k + '.png' })
      }
    }
    await p.goto(new URL('review17.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
    await wait('#backend', cpu ? '软件 3D' : 'WebGL 2')
    await wait('#strip', '650 mm')
    await shot('exploded')
    await click('#whole')
    await shot('assembled')
    await click('[data-part=gear]')
    await wait('#info', '16 齿')
    await click('#back')
    await wait('#count', '8 / 9')
    await click('#go')
    await click('#split')
    await click('#go')
    await wait('#count', '1 / 9')
    await click('#go')
    await page('compare')
    await wait('#left', '反向滑移')
    await wait('#right', '抵达终点')
    await shot('compare')
    await click('#run')
    await wait('#run', '暂停')
    await click('#run')
    await p.selectOption('#cases', '49')
    await wait('#left', '失稳风险')
    await wait('#right', '8.75')
    await p.selectOption('#cases', '68')
    await wait('#right', '取放完成')
    await click('#batch')
    await wait('#status', '已完成 93')
    assert.equal(await p.locator('#results tbody tr').count(), 93)
    await click('[data-filter=改善]')
    assert.equal(await p.locator('#results tbody tr').count(), 10)
    await click('[data-i="30"]')
    await wait('#right', '抵达终点')
    const file = async (s) => {
      const dl = p.waitForEvent('download')
      await click(s)
      return readFile(await (await dl).path(), 'utf8')
    }
    assert.equal((await file('#out')).trim().split('\n').length, 187)
    await page('details')
    await p.selectOption('#plate', '2')
    await shot('plates')
    assert.match(await file('#drawing'), /ARC/)
    assert.match(await file('#hardware'), /肩轴承|肩部轴承/)
    for (const width of [320, 390, 820, 900, 1280]) {
      await p.setViewportSize({ width, height: 840 })
      for (const k of ['details', 'bench', 'compare']) {
        await page(k)
        const diff = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        assert.ok(diff <= 1, k + ' ' + width + ' overflow ' + diff)
      }
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      cpu ? 'CPU' : 'WebGL2',
      'assembly, paired replays, batch, downloads, 5 widths',
    )
  } finally {
    await b.close()
  }
}
