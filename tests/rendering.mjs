import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const url = process.env.LAB_URL || 'http://127.0.0.1:8765/'
const cases = process.argv.length > 2 ? process.argv.slice(2) : ['cpu', 'loss', 'module', 'forced']
for (const scenario of cases) {
  const cpu = scenario === 'cpu'
  const browser = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
    const faults = []
    page.on('pageerror', (err) => {
      console.error(err.stack)
      faults.push(err.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error' && scenario !== 'module') console.log(m.text().slice(0, 200))
    })
    if (scenario === 'module') await page.route('**/twin.mjs', (route) => route.abort())
    await page.goto(url + (scenario === 'forced' ? '?render=cpu' : ''))
    const text = (id) => page.locator('#' + id).innerText()
    const wait = (id, phrase) =>
      page.waitForFunction(
        ([id, phrase]) => document.getElementById(id).textContent.includes(phrase),
        [id, phrase],
        { timeout: 12000 },
      )
    if (scenario === 'module') {
      await wait('viewError', '三维模块加载失败')
      assert.ok(!/WebGL/.test(await text('fallback')))
      assert.equal(await page.locator('#sendJob').isDisabled(), true)
      await page.unroute('**/twin.mjs')
      await page.click('#reloadView')
      await page.locator('#demo:enabled').waitFor({ timeout: 10000 })
      console.log('Module error correctly diagnosed. Reloaded successfully.')
      continue
    }
    await page.locator('#demo:enabled').waitFor({ timeout: 12000 })
    const canvas = page.locator('#robot')
    const mode = await text('backend')
    console.log(scenario, mode)
    assert.equal(mode, cpu || scenario === 'forced' ? '软件 3D' : 'WebGL 2')
    assert.equal(await page.isVisible('#fallback'), false)
    if (cpu) await page.locator('.viewer').screenshot({ path: 'docs/software-follow.png' })
    await page.click('#visionDemo')
    await wait('detection', '杯子')
    if (scenario === 'loss') {
      await canvas.evaluate((el) =>
        el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(),
      )
      await wait('backend', '软件 3D')
      await page.locator('.cpuSurface').waitFor()
      await page.locator('#detection').evaluate((el) => {
        el.textContent = '等待新帧'
      })
      await page.click('#infer')
      await wait('detection', '杯子')
      assert.match(await text('detection'), /杯子/)
      assert.match(await text('inventory'), /2 件 · 2 点/)
    }
    assert.ok(await page.locator('#sendJob').isEnabled())
    if (cpu) await page.locator('.viewer').screenshot({ path: 'docs/software-room.png' })
    const started = Date.now()
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let n = 0
          const step = () => {
            if (++n === 16) resolve()
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
    )
    console.log('16 animation frames', Date.now() - started, 'ms')
    await page.click('[data-key=绿]')
    const box = await canvas.boundingBox()
    await canvas.click({ position: { x: box.width * 0.61, y: box.height * 0.46 } })
    await wait('inventory', '3 件')
    await page.click('#done')
    await page.click('#restart')
    await page.locator('#views button').nth(3).click()
    await page.click('#chips button:nth-child(4)')
    await wait('reply', '红色杯子')
    assert.match(await text('reply'), /蓝色盒子/)
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#capture')])
    const fs = await import('node:fs/promises')
    assert.ok((await fs.stat(await download.path())).size > 3000)
    if (cpu) await page.locator('.viewer').screenshot({ path: 'docs/software-head.png' })
    await page.locator('#views button').nth(2).click()
    await page.click('#expand')
    assert.equal(await page.locator('#expand').innerText(), '恢复布局')
    await page.click('#expand')
    assert.deepEqual(faults, [])
    console.log('PASS', scenario, 'camera, inference, capture, placement, modes')
  } finally {
    await browser.close()
  }
}
