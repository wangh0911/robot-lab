import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const base = process.env.LAB_URL || 'http://127.0.0.1:8765/'
const wav = process.env.SIM14_TEST_WAV
for (const cpu of [true, false]) {
  const args = cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader']
  if (cpu && wav)
    args.push(
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + resolve(wav) + '%noloop',
    )
  const b = await chromium.launch({ channel: 'chrome', args })
  const p = await b.newPage({ viewport: { width: 1380, height: 955 } })
  const q = (id) => p.locator('#' + id),
    click = (id) => q(id).click()
  const has = (id, text) =>
    p.waitForFunction(
      ([id, text]) => document.getElementById(id)?.textContent.includes(text),
      [id, text],
    )
  const command = async (s) => {
    await q('text').fill(s)
    await q('text').press('Enter')
  }
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  p.setDefaultTimeout(90000)
  try {
    await p.goto(new URL('dispatch14.html', base).href)
    await has('state', '等待授权')
    const engine = await q('backend').textContent()
    assert.equal(engine, cpu ? '软件 3D' : 'WebGL 2')
    await command('把盒子送到客厅')
    await has('heard', '待授权')
    assert.ok(await q('export').isDisabled())
    await command('小砾，不要授权把杯子送到书房')
    assert.ok(await q('export').isDisabled())
    await q('speed').selectOption('16')
    if (cpu && wav) {
      await click('mic')
      await has('mic', '结束')
      await p.waitForTimeout(4400)
      await click('mic')
      await has('heard', '授权把杯子送到书房')
    } else await command('小砾，授权把杯子送到书房')
    await has('frame', '复核帧')
    assert.ok(Number.parseFloat(await q('score').textContent()) >= 92)
    if (cpu) {
      await q('speed').selectOption('1')
      await has('state', '提起物品')
      if (process.argv.includes('--capture')) await p.screenshot({ path: 'docs/sim14-desk.png' })
      await p.keyboard.press('Escape')
      await has('state', '急停')
      assert.ok((await q('go').isDisabled()) && (await q('resume').isDisabled()))
      await click('reset')
      await has('state', '已暂停')
      await click('resume')
      await q('speed').selectOption('16')
    }
    await has('state', '配送完成')
    assert.equal(await q('hits').textContent(), '碰撞 0 次')
    assert.ok(Number.parseFloat(await q('error').textContent()) < 20)
    const [d] = await Promise.all([p.waitForEvent('download'), click('export')])
    const rows = (await readFile(await d.path(), 'utf8'))
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((v) => v.split(','))
    assert.ok(rows.some((v) => v[6] === '2' && v[7] === '1' && v[9] === '1'))
    assert.ok(+rows.at(-1)[12] < 20)
    if (cpu) {
      await q('layout').selectOption('换位')
      await click('restart')
      await has('state', '等待授权')
      await q('tool').selectOption('收货点')
      const rect = await q('map').boundingBox()
      await q('map').click({ position: { x: rect.width * 0.19, y: rect.height * 0.25 } })
      await has('note', '卧室收货点已移动')
      await click('go')
      await has('state', '转身搜索')
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await has('state', '已暂停')
      await click('restart')
      for (const width of [320, 390, 810, 980, 1360]) {
        await p.setViewportSize({ width, height: 1020 })
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      }
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      engine,
      cpu && wav ? 'virtual mic / Vosk' : 'text',
      rows.length,
      rows.at(-1)[12],
    )
  } catch (e) {
    console.log(errors, await p.locator('#state,#events,#heard').allTextContents())
    throw e
  } finally {
    await b.close()
  }
}
