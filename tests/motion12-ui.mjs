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
    const p = await b.newPage({ viewport: { width: 1360, height: 1120 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript(() =>
      Object.defineProperty(navigator, 'serial', {
        get() {
          throw Error('serial')
        },
      }),
    )
    await p.route('**/api/status', (r) => r.fulfill({ json: {} }))
    await p.route('**/api/map*', (r) => r.fulfill({ json: {} }))
    p.setDefaultTimeout(14000)
    const q = (id) => p.locator('#' + id)
    const click = (id) => q(id).click()
    const has = (id, str) =>
      p.waitForFunction(
        ([id, str]) => document.getElementById(id)?.textContent.includes(str),
        [id, str],
      )
    await p.goto(new URL('drive12.html', base).href)
    await has('finding', '完成')
    const mode = await q('engine').textContent()
    if (cpu) assert.equal(mode, '软件 3D')
    assert((await q('scene').screenshot()).length > 10000)
    if (!cpu) await p.screenshot({ path: 'docs/sim12-desk.png', fullPage: true })
    await click('showRaw')
    await click('both')
    for (const name of ['top', 'orbit', 'wide']) await p.locator('[data-view=' + name + ']').click()
    for (const [k, v, expect] of [
      ['line', '-1.25', '-1.25 m'],
      ['turn', '-90', '-90°'],
      ['arc', '135', '135°'],
      ['s', null, 'S 形'],
      ['rectangle', null, '矩形'],
      ['eight', null, '八字形'],
    ]) {
      await p.locator('[data-kind=' + k + ']').click()
      if (v) await q(k === 'line' ? 'distance' : 'angle').fill(v)
      await click('run')
      await has('conditions', expect)
      await q('timeline').press('End')
      await has('play', '重播')
      assert.match(await q('finding').innerText(), /完成/)
      if (k === 'line') assert.match(await q('xy').innerText(), /-1\.2/)
    }
    const [download] = await Promise.all([p.waitForEvent('download'), click('save')])
    const text = await readFile(await download.path(), 'utf8')
    assert(text.includes('SIM12,八字形') && text.includes('融合误差mm'))
    for (const width of [320, 390, 810, 980, 1360]) {
      await p.setViewportSize({ width, height: 1060 })
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'overflow ' + width,
      )
    }
    if (cpu) {
      await click('room12')
      await has('backend', '软件 3D')
      await click('rate')
      await click('do12')
      await has('reply', '精准动作完成')
      await q('kind12').selectOption({ label: '右转' })
      await click('do12')
      await has('reply', '精准动作完成')
      assert.match(await q('yaw').innerText(), /-90/)
      await click('restart')
      await p.waitForTimeout(500)
      await q('full').check()
      await click('arrive')
      await p.waitForFunction(() => !document.getElementById('dump12').disabled)
      await p.screenshot({ path: 'docs/sim12-room.png', fullPage: false })
      await p.waitForFunction(
        () => document.getElementById('reply').textContent.includes('已到达目标'),
        null,
        { timeout: 90000 },
      )
      assert.match(await q('err12').innerText(), /碰撞 0/)
      const [dl] = await Promise.all([p.waitForEvent('download'), click('dump12')])
      assert((await readFile(await dl.path(), 'utf8')).includes('SIM12,'))
      for (const width of [320, 390, 810, 980, 1360]) {
        await p.setViewportSize({ width, height: 1060 })
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'room overflow ' + width,
        )
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS', mode, '六类路线、回放、CSV、窄屏', cpu ? '及原房间授权到达' : '')
  } finally {
    await b.close()
  }
}
