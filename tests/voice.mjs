import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + resolve('models/test.wav') + '%noloop',
    '--enable-unsafe-swiftshader',
  ],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', console.log)
  await page.goto(process.env.LAB_URL || 'http://127.0.0.1:8765')
  await page.locator('#listen').click({ timeout: 5000 })
  await page.waitForFunction(() => document.getElementById('listen').textContent === '结束', null, {
    timeout: 5000,
  })
  await page.waitForTimeout(3550)
  await page.locator('#listen').click()
  await page.waitForFunction(
    () => document.getElementById('reply').textContent.includes('听到'),
    null,
    { timeout: 7000 },
  )
  const result = await page.innerText('#reply')
  console.log(result)
  assert.match(result, /手动前进/)
  await page.waitForTimeout(1200)
  console.log(await page.innerText('#xy'))
  assert.notEqual(await page.innerText('#xy'), '(1.35, 1.35)')
} finally {
  await browser.close()
}
