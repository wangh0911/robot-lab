import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
mkdirSync('tmp', { recursive: true })
mkdirSync('docs/SIM36', { recursive: true })
const base = process.env.LAB_URL || 'http://127.0.0.1:8797/'
for (const cpu of [false, true]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu
      ? ['--disable-webgl', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1080 } })
    p.setDefaultTimeout(80000)
    let posts = 0
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.stack)
    })
    p.on('request', (r) => {
      if (r.method() === 'POST') posts++
    })
    await p.goto(base + 'lab36.html' + (cpu ? '?cpu=1' : ''))
    const text = (id) => p.innerText('#' + id),
      click = (id) => p.click('#' + id)
    const until = (id, t) =>
      p.waitForFunction(([k, v]) => document.getElementById(k).innerText.includes(v), [id, t])
    await until('tip', '授权仅对')
    assert.match(await text('backend'), cpu ? /CPU/ : /WebGL/)
    await click('run')
    assert.match(await text('tip'), /勾选/)
    if (!cpu) await p.selectOption('#preset', 'rendezvous')
    await p.selectOption('#rate', cpu ? '100×' : '12×')
    await p.check('#consent')
    await click('run')
    await until('supply36', '充电中')
    await click('pause')
    const t = await text('time')
    await p.waitForTimeout(300)
    assert.equal(t, await text('time'))
    assert.equal(await p.locator('#contact36 .ok').count(), 3)
    console.log(cpu, 'paused', t, await text('alignment36'), await text('score'))
    if (!cpu) {
      await p.evaluate(() => window.scrollTo(0, 0))
      await p.screenshot({ path: 'docs/SIM36/dock.png' })
      await p.keyboard.press('Escape')
      await until('supply36', '锁停')
      await click('reset')

      if (!(await p.locator('#fault36').isVisible())) await p.locator('#settings36 summary').click()
      await p.selectOption('#fault36', 'wrong')
      await click('set36')
      await p.check('#consent')
      await click('run')
      await until('flag', '编码不匹配')
    } else {
      await click('pause')
      await until('flag', '全部交付')
      assert.match(await text('score'), /交付 2/)
      await p.evaluate(() => window.scrollTo(0, 0))
      await p.screenshot({ path: 'docs/SIM36/complete.png' })
      await click('moment36')
      await until('phase36', '识别')
      await click('live')
      const down = p.waitForEvent('download')
      await click('replayFile')
      const file = 'tmp/energy36.json'
      await (await down).saveAs(file)
      const data = JSON.parse(readFileSync(file))
      const idx = data.tape.findIndex((f) => f.energy.on)
      assert.ok(idx > 0 && data.cycles[0].resumed)
      await click('reset')
      const upload = p.waitForEvent('filechooser')
      await click('readReplay')
      await (await upload).setFiles(file)
      await until('tip', '只读回放')
      await p.locator('#seek').evaluate((el, k) => {
        el.value = k
        el.dispatchEvent(new Event('input'))
      }, idx)
      await until('supply36', '充电中')
      assert.ok(await p.locator('#run').isDisabled())
      await click('reset')
      await p.selectOption('#preset', 'search')
      await p.selectOption('#rate', '0.5×')
      await p.check('#consent')
      await click('run')
      // No user microphone or ASR service. Exercise the actual UI routing from a simulated transcript.
      let simulated = 0
      await p.route('**/api/listen', (route) => {
        simulated++
        return route.fulfill({ json: { text: '小砾，回桩充电' } })
      })
      await click('mic')
      await until('heard', '正在听')
      await click('mic')
      await until('tip', '已记录回桩')
      await until('phase36', '返航')
      await click('stop')
      assert.equal(simulated, 1)
      await p.goto(base + 'lab35.html?cpu=1')
      await until('tip', '授权仅对')
    }
    assert.equal(posts, cpu ? 1 : 0)
    assert.deepEqual(errors, [])
    console.log(cpu ? 'CPU + replay + SIM35 OK' : 'WebGL + protection OK')
  } finally {
    await b.close()
  }
}
