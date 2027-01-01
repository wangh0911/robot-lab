import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('tmp', { recursive: true })
mkdirSync('docs/SIM39', { recursive: true })
const work = mkdtempSync('tmp/ui39-'),
  origin = 'http://127.0.0.1:16917'
const server = spawn(process.execPath, ['Start39.mjs'], {
  env: { ...process.env, STORE39: work + '/state.db', PORT39: '16917', LOOPBACK37: '1' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  await once(server.stdout, 'data')
  for (const cpu of [false, true]) {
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
          if (m.type() === 'error') {
            console.log(m.text().slice(0, 160))
            errors.push(m.text())
          }
        })
      }
      watch(p)
      await p.goto(origin + '/lab39.html')
      const until = (id, t, page = p) =>
        page.waitForFunction(([k, v]) => document.getElementById(k).innerText.includes(v), [id, t])
      const click = (id) => p.click('#' + id)
      await until('link', '在线')
      assert.match(await p.innerText('#backend'), cpu ? /CPU/ : /WebGL/)

      console.log(await p.innerText('#backend'))
      p.on('dialog', async (d) => {
        console.error(d.message())
        await d.dismiss()
      })
      if (!cpu) {
        await p.selectOption('#layout', '1')
        await p.click('#editor', { position: { x: 100, y: 100 } })
        await until('editStatus', '1 / 12')
        await click('undo')
        await click('apply')
        await until('queue', '探索可达前沿')
        await p.click('#cams button:nth-child(2)')
        await p.waitForTimeout(700)
        await p.screenshot({ path: 'docs/SIM39/home.png', fullPage: true })
        await click('start')
        await until('flag', '作业中')
        await click('pause')
        await until('flag', '已暂停')
        await p.keyboard.press('Escape')
        await until('flag', '急停锁定')
        await click('ack')
        await until('ack', '已确认收到')
      } else {
        await p.selectOption('#layout', '0')
        await p.click('[data-key="follow"]')
        await click('apply')
        await until('queue', '跟随')
        await click('start')
        await until('flag', '作业中')
        await until('sight', '640')
        await until('flag', '计划完成')
        await until('feedback', '锁定')
        await p.screenshot({ path: 'docs/SIM39/follow.png', fullPage: true })
        await p.click('[data-key="find"]')
        await click('apply')
        await until('queue', '茶叶罐')
        await click('start')
        await until('flag', '计划完成')
        await until('feedback', '厨房')
        await p.reload()
        await until('memory', '绿色圆罐')
      }
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
} finally {
  server.kill()
}
