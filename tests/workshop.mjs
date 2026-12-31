import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
  const faults = []
  page.on('pageerror', (e) => faults.push(e.message))
  await page.goto(process.env.LAB_URL || 'http://127.0.0.1:8765/')
  const shot = (name) => page.locator('.twin').screenshot({ path: 'docs/' + name + '.png' })
  const wait = (text) =>
    page.locator('#stepName').filter({ hasText: text }).waitFor({ timeout: 100000 })
  await page.click('#demo', { timeout: 8000 })
  await wait('绕障行驶')
  await shot('detour')
  console.log('route', await page.innerText('#route'))
  await wait('保持夹持')
  console.log('grip', await page.innerText('#readout'))
  assert.match(await page.innerText('#readout'), /接触 2\/2/)
  await shot('lift')
  await wait('已完成')
  console.log('finished', await page.innerText('#readout'), await page.innerText('#xy'))
  assert.match(await page.innerText('#readout'), /台面支撑/)
  assert.equal(await page.innerText('#l'), '0.00 m/s')
  await shot('release')
  await page.click('#demo')
  await wait('绕障行驶')
  await page.click('#cancel')
  assert.equal(await page.innerText('#r'), '0.00 m/s')
  assert.deepEqual(faults, [])
  console.log('replay and stop ok')
} finally {
  await browser.close()
}
