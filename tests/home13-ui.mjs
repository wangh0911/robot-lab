import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const url = new URL('home13.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href
const wav = process.env.SIM13_TEST_WAV
for (const cpu of [true, false]) {
  const args = cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader']
  if (cpu && wav)
    args.push(
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + resolve(wav) + '%noloop',
    )
  const b = await chromium.launch({ channel: 'chrome', args })
  try {
    const p = await b.newPage({ viewport: { width: 1380, height: 1110 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    p.setDefaultTimeout(35000)
    const q = (id) => p.locator('#' + id)
    const click = (id) => q(id).click()
    const has = (id, text) =>
      p.waitForFunction(
        ([id, text]) => document.getElementById(id).textContent.includes(text),
        [id, text],
      )
    const command = async (s) => {
      await q('text').fill(s)
      await q('text').press('Enter')
    }
    const file = async (id) => {
      const [download] = await Promise.all([p.waitForEvent('download'), click(id)])
      return readFile(await download.path(), 'utf8')
    }
    await p.goto(url)
    await has('state', '客厅')
    const mode = await q('backend').textContent()
    if (cpu) assert.equal(mode, '软件 3D')
    else assert.equal(mode, 'WebGL 2')
    assert.ok(await q('export').isDisabled())
    await command('去厨房')
    await has('route', '厨房 · 未授权')
    await command('不要授权去厨房')
    assert.ok(await q('export').isDisabled())
    await click('go')
    await has('state', '导航')
    await p.keyboard.press('Escape')
    await has('state', '急停')
    assert.ok((await q('go').isDisabled()) && (await q('restart').isDisabled()))
    await click('reset')
    await has('state', '等待授权')
    await click('move')
    await has('state', '卧室 · 等待授权')
    await click('lost')
    await has('state', '卧室 · 等待授权')
    await click('restart')
    await has('state', '客厅 · 等待授权')
    if (cpu) {
      if (wav) {
        await click('mic')
        await has('mic', '结束')
        await p.waitForTimeout(3300)
        await click('mic')
        await has('heard', '授权去书房')
      } else await command('小砾，授权去书房')
      await has('avoid', '正在礼让')
      if (process.argv.includes('--capture')) await p.screenshot({ path: 'docs/sim13-desk.png' })
      await q('speed').selectOption('16')
      await has('events', '已到达书房')
      assert.equal(await q('hits').textContent(), '0')
      const rows = (await file('export'))
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((row) => row.split(',').map(Number))
      assert.ok(rows.length > 1000 && rows.some((row) => row[10] === 1))
      for (const [k, id] of [
        [5, 'fusion'],
        [6, 'imu'],
        [7, 'odo'],
      ]) {
        const rms = Math.sqrt(rows.reduce((s, row) => s + row[k] ** 2, 0) / rows.length)
        assert.equal(await q(id).textContent(), rms.toFixed(1))
      }
      await click('survey')
      await has('state', '建图')
      await has('events', '建图完成')
      await click('save')
      await has('note', '已保存')
      const json = await file('download')
      assert.equal(JSON.parse(json).grid.length, 17280)
      await p.reload()
      await has('state', '客厅 · 等待授权')
      assert.equal(await q('archive').textContent(), '浏览器存档')
      assert.ok(await q('export').isDisabled())
      const load = (buffer) =>
        q('file').setInputFiles({
          name: 'home.json',
          mimeType: 'application/json',
          buffer: Buffer.from(buffer),
        })
      await load('{}')
      await has('note', '操作失败')
      assert.ok(await q('go').isEnabled())
      await load(json)
      await has('archive', '导入图')
      await click('load')
      await has('archive', '浏览器存档')
      for (const width of [320, 390, 810, 980, 1360]) {
        await p.setViewportSize({ width, height: 1000 })
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      }
    } else {
      await q('speed').selectOption('16')
      await command('小砾授权去卧室')
      await has('events', '已到达卧室')
      assert.equal(await q('hits').textContent(), '0')
    }
    for (const v of ['near', 'top', 'wide']) await p.locator('[data-view=' + v + ']').click()
    await q('speed').selectOption('1')
    await command('授权去厨房')
    await has('state', '导航')
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await has('state', '等待授权')
    assert.deepEqual(errors, [])
    console.log('PASS', mode, cpu && wav ? 'fake microphone + offline ASR' : 'text')
  } finally {
    await b.close()
  }
}
