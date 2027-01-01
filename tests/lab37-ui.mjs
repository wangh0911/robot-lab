import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('tmp', { recursive: true })
mkdirSync('docs/SIM37', { recursive: true })
const work = mkdtempSync('tmp/ui37-'),
  origin = 'http://127.0.0.1:16877'
const server = spawn(process.execPath, ['Start37.mjs'], {
  env: { ...process.env, STORE37: work + '/state.db', PORT37: '16877', LOOPBACK37: '1' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  await once(server.stdout, 'data')
  for (const cpu of [true, false]) {
    const browser = await chromium.launch({
      channel: 'chrome',
      args: cpu ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    })
    try {
      const p = await browser.newPage({ viewport: { width: 1440, height: 1030 } })
      p.setDefaultTimeout(60000)
      const errors = []
      const watch = (page) => {
        page.on('pageerror', (e) => {
          console.log(e.message)
          errors.push(e.message)
        })
        page.on('console', (m) => {
          if (m.type() === 'error') console.log(m.text().slice(0, 160))
        })
      }
      watch(p)
      await p.goto(origin + '/lab37.html')
      const until = (id, t, page = p) =>
        page.waitForFunction(([k, v]) => document.getElementById(k).innerText.includes(v), [id, t])
      const click = (id) => p.click('#' + id)
      await until('link', '在线')
      assert.match(await p.innerText('#backend'), cpu ? /CPU/ : /WebGL/)
      if (cpu) {
        await p.selectOption('#fault', 'motor')
        await click('apply')
        await until('flag', '待授权')
        await until('message', '核对排程')
        await p.selectOption('#speed', '100')
        await click('phone')
        await click('pair')
        console.log('pair requested')
        await p.locator('#copy').waitFor({ state: 'visible' })
        const url = await p.inputValue('#copy')
        assert.ok(await p.locator('#qr').isVisible())
        const phone = await browser.newPage({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        })
        watch(phone)
        await phone.goto(url)
        await until('link', '在线', phone)
        console.log('phone connected')
        const remote = new URL(url).origin
        const token = new URL(url).hash.slice(1)
        assert.equal((await fetch(remote + '/api37/status')).status, 403)
        const headers = {
          Authorization: 'Bearer ' + token,
          Origin: remote,
          'content-type': 'application/json',
        }
        const state = await (await fetch(remote + '/api37/status', { headers })).json()
        assert.ok(state.id && !state.config && !state.logs)
        assert.equal(
          (
            await fetch(remote + '/api37/start', {
              method: 'POST',
              headers,
              body: JSON.stringify({ id: state.id }),
            })
          ).status,
          403,
        )
        await click('close')
        await click('start')
        await until('flag', '作业中')
        await click('pause')
        await until('flag', '已暂停')
        await click('cut')
        await until('flag', '重启保护')
        await p.reload()
        await until('flag', '重启保护')
        await click('start')
        await until('status', '锁停求助', phone)
        await phone.screenshot({ path: 'docs/SIM37/phone.png' })
        await phone.click('#ack')
        await until('ack', '已确认收到')
        await click('phone')
        await click('off')
        await p.locator('#copy').waitFor({ state: 'hidden' })
        await until('link', '离线', phone)
        console.log('CPU · 断电、配对、权限、求助与撤销通过')
      } else {
        await p.selectOption('#fault', 'mix')
        await p.fill('#days', '7')
        await p.selectOption('#frequency', '3')
        await click('apply')
        await until('flag', '待授权')
        await p.selectOption('#speed', '12')
        await click('start')
        await until('flag', '作业中')
        await until('flag', '检查 卧室西位')
        await click('pause')
        await until('flag', '已暂停')
        await p.evaluate(() => scrollTo(0, 0))
        await p.screenshot({ path: 'docs/SIM37/home.png' })
        await click('start')
        await until('flag', '恒流')
        await p.keyboard.press('Escape')
        await until('flag', '急停锁定')
        assert.ok(await p.isDisabled('#start'))
        console.log('WebGL · 移桩搜索与充电中急停通过')
      }
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
} finally {
  server.kill()
}
