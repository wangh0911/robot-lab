import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// This test writes an archive. The verifier injects a fresh temporary server path.
const base = process.env.LAB_URL
if (!base || process.env.LAB_TEMP_MAP !== '1')
  throw Error('请用 verify.py 的临时地图服务运行此项，避免写入个人地图。')
const speech = existsSync('models/explore.wav')
const cpu = process.argv.includes('--cpu')
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    cpu ? '--disable-webgl' : '--enable-unsafe-swiftshader',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    ...(speech
      ? ['--use-file-for-fake-audio-capture=' + resolve('models/explore.wav') + '%noloop']
      : []),
  ],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  const faults = []
  page.on('pageerror', (e) => {
    console.error(e.stack)
    faults.push(e.message)
  })
  const click = (id) => page.locator('#' + id).click({ timeout: 10000 })
  const text = (id) => page.locator('#' + id).innerText()
  const wait = (id, phrase, timeout = 15000) =>
    page.waitForFunction(
      ([id, phrase]) => document.getElementById(id).textContent.includes(phrase),
      [id, phrase],
      { timeout },
    )
  const percent = async () => parseFloat(await text('coverage'))
  const snap = async (name, fullPage = false) =>
    page.screenshot({ path: 'docs/' + name + '.png', fullPage })
  await page.goto(base)
  await wait('mapNote', '从当前扫描开始')
  await page.locator('#demo:enabled').waitFor()
  await wait('state', '等待授权')
  assert.equal(await text('backend'), cpu ? '软件 3D' : 'WebGL 2')
  const before = await percent()
  assert(before > 20 && before < 60)
  assert.equal(await text('xy'), '(1.35, 1.35)')
  if (!cpu) await snap('sim05-lab', true)
  await click('rate')
  if (speech && (await text('engine')).includes('离线')) {
    await click('taskMic')
    await wait('talk', '结束录音')
    await wait('voiceBanner', '正在录音')
    await page.waitForTimeout(4420)
    await click('taskMic')
    await wait('state', '自主探索', 25000)
    console.log('离线探索', await text('reply'))
  } else await click('survey')
  await wait('stepName', '个观察点')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('#coverage').textContent) > 56,
    null,
    { timeout: 85000 },
  )
  console.log('探索中', before, await percent(), await text('xy'))
  if (!cpu) await snap('sim05-run')
  await wait('stepName', '可达区域探索完成', 135000)
  const after = await percent()
  console.log('探索结束', after, await text('match'), await text('xy'))
  assert(after > 77 && after > before + 25)
  assert.equal(await text('l'), '0.00 m/s')
  assert.equal(await text('r'), '0.00 m/s')
  if (!cpu) await snap('sim05-finished')
  // A cold load after returning to the start must determine the NEW pose.
  await click('saveMap')
  await wait('mapNote', '已保存到本地项目')
  const rec = (await (await page.request.get(new URL('api/map', base).href)).json()).map
  assert.equal(rec.grid.length, 160 * 108)
  assert(!('pose' in rec || 'world' in rec || 'items' in rec))
  await click('newMap')
  assert((await percent()) < after - 12)
  await click('loadMap')
  await wait('mapNote', '已重新定位')
  assert((await percent()) > after - 1)
  await page.reload()
  await wait('mapNote', '已重新定位')
  await wait('xy', '(1.35, 1.35)')
  assert.equal(await text('velocity'), '0.00 m/s')
  assert((await percent()) > after - 1)
  await page.locator('#tabs button').last().click()
  await click('losePose')
  await wait('state', '定位丢失')
  assert(await page.locator('#survey').isDisabled())
  await page.locator('#chips button').nth(1).click()
  assert.equal(await text('l'), '0.00 m/s')
  await click('locate')
  await wait('mapNote', '已重新定位')
  await wait('state', '等待授权')
  assert.equal(await text('xy'), '(1.35, 1.35)')
  await click('newMap')
  await click('survey')
  await wait('state', '自主探索')
  await click('block')
  await page.waitForFunction(
    () => parseInt(document.querySelector('#reroutes').textContent) > 0,
    null,
    { timeout: 9000 },
  )
  console.log('动态改道', await text('reroutes'), await text('reply'))
  await click('sensor')
  await wait('state', '雷达失联')
  await click('sensor')
  assert.equal(await text('l'), '0.00 m/s')
  assert.ok(await page.locator('#survey').isEnabled())
  await click('survey')
  await click('estop')
  await wait('state', '急停锁定')
  assert(await page.locator('#survey').isDisabled())
  await click('reset')
  assert.equal(await text('r'), '0.00 m/s')
  await click('restart')
  await page.locator('#tools button').last().click()
  for (const [width, height] of [
    [1240, 800],
    [1024, 768],
    [900, 720],
    [390, 844],
    [340, 710],
  ]) {
    await page.setViewportSize({ width, height })
    if (width === 390 && !cpu) await snap('sim05-mobile', true)
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('.map,.twin,.control,.taskbar,.mapButtons')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className),
    )
    assert.deepEqual(clipped, [], width + ' px: clipped controls')
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  assert.deepEqual(faults, [])
  console.log('PASS 首帧、探索、地图存取、跨位置定位、动态绕障、失联停车、窄屏布局')
} finally {
  await browser.close()
}
