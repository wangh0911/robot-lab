import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) console.log(msg.text().slice(0, 300))
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.stack))
  // The preset-map mode retains legacy stop-and-reauthorize behaviour.
  await page.goto(new URL('?mode=classic', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  const click = (sel) => page.locator(sel).click({ timeout: 5000 })
  const text = (id) => page.locator('#' + id).innerText()
  const wait = async (id, str) =>
    page.waitForFunction(([i, s]) => document.getElementById(i).innerText.includes(s), [id, str], {
      timeout: 9000,
    })
  await wait('state', '等待授权')
  await page.waitForTimeout(1100)
  await page.screenshot({ path: 'docs/overview.png', fullPage: true })
  assert.equal(await page.isVisible('#fallback'), false)
  await click('#views button:last-child')
  await page.waitForTimeout(400)
  await page.locator('.viewer').screenshot({ path: 'docs/camera.png' })
  await click('#chips button:nth-child(4)')
  await wait('reply', '红色杯子')
  await wait('reply', '蓝色盒子')
  const send = async (q) => {
    await page.fill('#input', q)
    await page.press('#input', 'Enter')
  }
  await click('#settings')
  await click('#mock')
  await click('#close')
  await send('你面前有什么')
  await wait('reply', '红色杯子')
  await send('它是什么颜色')
  await wait('reply', '杯子是红色')
  await send('前进')
  await wait('reply', '这里只能模拟')
  await wait('state', '等待授权')
  await click('#settings')
  await click('#outage')
  await click('#close')
  await send('授权行驶')
  await wait('reply', '切回本地')
  await wait('state', '等待授权')
  await click('#go')
  await wait('state', '分段行驶')
  await click('#estop')
  await wait('state', '急停锁定')
  await click('#restart')
  await wait('state', '急停锁定')
  await click('#reset')
  await wait('state', '等待授权')
  await click('#tabs button:last-child')
  await click('#full')
  await click('#arrive')
  await wait('state', '单次到点')
  await click('#block')
  await wait('state', '等待授权')
  console.log('detour', await text('route'))
  await click('#sensor')
  await wait('state', '雷达失联')
  await click('#sensor')
  await click('#unblock')
  await click('#tabs button:nth-child(2)')
  for (const [i, msg] of [
    [1, '待抓取'],
    [2, '已夹持'],
    [3, '65°'],
    [4, '0°　开度 0%'],
    [5, '待抓取'],
    [6, '空载'],
  ]) {
    await click('#arms>div:first-child button:nth-child(' + i + ')')
    await page.waitForFunction(
      (str) =>
        document.getElementById('arm0').innerText.startsWith(str) ||
        (!str.includes('°') && document.getElementById('arm0').innerText.includes(str)),
      msg,
      { timeout: 7000 },
    )
    console.log('左臂', await text('arm0'))
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/mobile.png', fullPage: true })
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  console.log('browser errors', errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
