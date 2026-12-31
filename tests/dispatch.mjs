import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
const vision = process.argv.includes('--vision')
const sample = vision ? 'models/cup.wav' : 'models/delivery.wav'
const audio = existsSync(sample)
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + resolve(sample) + '%noloop',
  ],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
  const faults = []
  page.on('pageerror', (e) => {
    faults.push(e.message)
    console.error(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().startsWith('stage:')) console.log(msg.text())
  })
  await page.goto(process.env.LAB_URL || 'http://127.0.0.1:8765/')
  await page.locator('#demo:enabled').waitFor({ timeout: 8000 })
  await page.click('[data-key=绿]')
  const canvas = page.locator('#robot')
  const rect = await canvas.boundingBox()
  await canvas.click({ position: { x: rect.width * 0.61, y: rect.height * 0.46 } })
  assert.match(await page.innerText('#inventory'), /1 件/)
  await page.click('[data-key=三]')
  const map = page.locator('#map')
  const bounds = await map.boundingBox()
  await map.click({ position: { x: bounds.width * 0.66, y: bounds.height * 0.34 } })
  assert.match(await page.innerText('#inventory'), /1 点/)
  await page.click(vision ? '#visionDemo' : '#sample')
  await page.waitForTimeout(500)
  await page.screenshot({ path: vision ? 'docs/vision.png' : 'docs/dispatch.png', fullPage: true })
  if (vision) assert.match(await page.innerText('#detection'), /杯子/)
  await page.evaluate(() => {
    const el = document.querySelector('#stepName')
    let prev = ''
    new MutationObserver(() => {
      if (prev === el.textContent) return
      prev = el.textContent
      el.dataset.seen = (el.dataset.seen || '') + '|' + prev
      console.log('stage:', prev, document.querySelector('#jobMessage').textContent)
    }).observe(el, { childList: true })
  })
  await page.click('#rate')
  if (audio && (await page.innerText('#engine')).includes('离线')) {
    await page.click('#talk')
    await page.getByRole('button', { name: '结束录音', exact: true }).waitFor({ timeout: 5000 })
    await page.waitForTimeout(5350)
    await page.click('#talk')
    await page.waitForFunction(
      () => !document.getElementById('jobMessage').textContent.includes('识别…'),
      null,
      { timeout: 12000 },
    )
    console.log('offline', await page.innerText('#jobMessage'))
    assert.match(await page.innerText('#stepName'), /搜索|接近|夹爪|对准|复核|靠近|探测交付路线/)
  } else await page.click('#sendJob')
  const wait = (text) =>
    page.waitForFunction(
      (name) => document.querySelector('#stepName').dataset.seen?.includes(name),
      text,
      { timeout: 160000 },
    )
  await wait('运输避障')
  if (vision) {
    assert.match(await page.innerText('#source'), /近距复核/)
    assert.match(await page.innerText('#detection'), /杯子/)
    await page.locator('.lens').screenshot({ path: 'docs/cup-sensor.png' })
  }
  assert.match(await page.innerText('#readout'), /接触 2\/2/)
  console.log('grip', await page.innerText('#readout'))
  await wait('轻放物品')
  await page.locator('.twin').screenshot({ path: vision ? 'docs/cup-drop.png' : 'docs/drop.png' })
  await wait('配送完成')
  console.log(await page.innerText('#stepName'))
  assert.deepEqual(faults, [])
} finally {
  await browser.close()
}
