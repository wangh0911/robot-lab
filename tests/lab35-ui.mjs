import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('tmp', { recursive: true })
mkdirSync('docs/SIM35', { recursive: true })
const base = process.env.LAB_URL || 'http://127.0.0.1:8796/'
for (const cpu of [true, false]) {
  const b = await chromium.launch({
    channel: 'chrome',
    args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1040 } })
    p.setDefaultTimeout(45000)
    const errors = []
    let posts = 0
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.on('request', (r) => {
      if (r.method() === 'POST') posts++
    })
    await p.goto(base + 'lab35.html' + (cpu ? '?cpu=1' : ''))
    await p.waitForFunction(() => !document.querySelector('#run').disabled)
    assert.match(await p.innerText('#backend'), cpu ? /CPU/ : /WebGL/)
    const click = (id) => p.click('#' + id)
    await click('run')
    assert.match(await p.innerText('#tip'), /勾选/)
    await click('edit')
    await p.selectOption('#tool', '柜子')
    await click('place')
    const rect = await p.locator('#board').boundingBox()
    await p.locator('#board').click({ position: { x: rect.width * 0.39, y: rect.height * 0.26 } })
    await p.locator('#selection').selectOption({ index: 1 })
    if (cpu) await p.screenshot({ path: 'docs/SIM35/editor.png' })
    await click('accept')
    await p.waitForFunction(() => !document.querySelector('#editor').open)
    await p.selectOption('#preset', cpu ? 'two' : 'search')
    if (!cpu) await p.screenshot({ path: 'docs/SIM35/home.png' })
    await p.selectOption('#rate', '100×')
    await p.check('#consent')
    await click('run')
    await click('pause')
    const t = await p.innerText('#time')
    await p.waitForTimeout(180)
    assert.equal(t, await p.innerText('#time'))
    await click('pause')
    if (cpu) {
      await p.waitForFunction(() => document.querySelector('#flag').innerText.includes('全部交付'), null, {
        timeout: 160000,
      })
      assert.match(await p.innerText('#score'), /交付 2/)
      await click('play')
      await p.waitForFunction(() => document.querySelector('#flag').innerText.includes('回放'))
      await p.evaluate(() => {
        const s = document.querySelector('#seek')
        s.value = +s.max * 0.29
        s.dispatchEvent(new Event('input'))
      })
      await p.getByRole('button', { name: '跟随', exact: true }).click()
      await p.waitForTimeout(500)
      await p.screenshot({ path: 'docs/SIM35/replay.png' })
      const [d] = await Promise.all([p.waitForEvent('download'), click('replayFile')])
      await d.saveAs('tmp/35-ui.json')
      await click('reset')
      const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click('readReplay')])
      await chooser.setFiles('tmp/35-ui.json')
      await p.waitForFunction(() => document.querySelector('#tip').innerText.includes('只读'))
      assert.ok(await p.isDisabled('#run'))
    } else {
      await p.keyboard.press('Escape')
      await p.waitForFunction(() => document.querySelector('#flag').innerText.includes('急停'))
      assert.ok(await p.isDisabled('#run'))
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForTimeout(360)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.equal(posts, 0)
    assert.deepEqual(errors, [])
    console.log(cpu ? 'CPU' : 'WebGL 2', 'OK')
  } finally {
    await b.close()
  }
}
