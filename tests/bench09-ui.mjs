import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1380, height: 1030 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7000)
  const q = (id) => p.locator('#' + id)
  const click = (id) => q(id).click()
  const wait = (id) => p.waitForFunction((id) => !document.getElementById(id).disabled, id)
  const match = (id, t) =>
    p.waitForFunction(([id, t]) => document.getElementById(id).innerText.includes(t), [id, t])
  await p.goto(new URL('bench09.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  await wait('zero')
  await click('zero')
  await match('state', '已校零')
  await click('k1')
  await click('arm')
  await match('state', '等待实体')
  const press = await q('press').boundingBox()
  await p.mouse.move(press.x + 25, press.y + 12)
  await p.mouse.down()
  await match('state', '正在点动')
  await match('state', '已校零')
  await p.mouse.up()
  assert(+(await q('ticks').innerText()) > 0)
  await p.waitForTimeout(650)
  await p.screenshot({ path: 'docs/sim09-desk.png' })
  await q('issue').selectOption('link')
  await click('arm')
  await match('state', '通信超时')
  await click('k1')
  await q('issue').selectOption('')
  await p.waitForTimeout(550)
  await click('clear')
  await match('state', '待校零')
  const [d] = await Promise.all([p.waitForEvent('download'), click('save')])
  const csv = await readFile(await d.path(), 'utf-8')
  assert(csv.includes('SIM,') && !csv.includes('MOTOR,'))
  for (const width of [320, 390, 768, 896, 1280]) {
    await p.setViewportSize({ width, height: 1030 })
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Overflow ' + width,
    )
  }
  // Virtual UART streams only. Never touch a machine serial port.
  await p.evaluate(async () => {
    const { Sandbox, lineOf } = await import('/serial09.mjs')
    Object.defineProperty(navigator, 'serial', {
      configurable: true,
      value: {
        requestPort: async () => {
          const s = (window.remote = new Sandbox(window.profile ?? 0))
          let ctrl, timer
          const enc = new TextEncoder()
          return {
            readable: new ReadableStream({
              start(c) {
                ctrl = c
              },
              cancel() {
                clearInterval(timer)
              },
            }),
            writable: new WritableStream({
              write(raw) {
                const data = new TextDecoder().decode(raw)
                if (window.mute && data.startsWith('X9H')) window.stray = true
                if (!window.cut) s.send(data)
              },
            }),
            open: async () => {
              timer = setInterval(() => {
                const a = s.step(50)
                window.report = a
                if (window.mute) return
                const line =
                  lineOf([
                    'XL9',
                    a.motor,
                    a.id,
                    a.ms,
                    a.mode,
                    a.reason,
                    a.flags,
                    a.bus,
                    a.adc,
                    a.zero,
                    a.ma,
                    a.ticks,
                    a.delta,
                    a.duty,
                    a.canZero,
                    a.canArm,
                    a.peak,
                    a.request,
                    a.bad,
                  ]) + '\n'
                ctrl.enqueue(enc.encode(line.slice(0, 7)))
                ctrl.enqueue(enc.encode(line.slice(7)))
              }, 50)
            },
            close: async () => clearInterval(timer),
          }
        },
      },
    })
  })
  await click('port')
  await match('source', 'INSPECT')
  await click('zero')
  await match('state', '已校零')
  assert((await q('arm').isDisabled()) && (await q('press').isHidden()))
  await click('port')
  await match('source', '软件演练')
  await p.evaluate(() => {
    window.profile = 1
  })
  await click('port')
  for (const cut of [false, true]) {
    await match('source', 'MOTOR')
    await click('zero')
    await match('state', '已校零')
    await p.evaluate(() => {
      window.remote.k1 = true
    })
    await p.waitForTimeout(550)
    assert(await q('arm').isDisabled())
    await click('approved')
    await click('arm')
    await match('state', '等待实体')
    assert(await q('press').isHidden())
    await p.evaluate(() => {
      window.remote.hold = true
    })
    await match('state', '正在点动')
    await p.evaluate((cut) => {
      window.cut = cut
      window.mute = true
    }, cut)
    await match('source', '未同步')
    await p.waitForFunction(() => window.report.reason === 7 && window.report.duty === 0)
    assert(!(await p.evaluate(() => window.stray)))
    await click('port')
    if (!cut) {
      await p.evaluate(() => {
        window.mute = false
      })
      await click('port')
    }
  }
  assert.deepEqual(errors, [])
  console.log('PASS 离线点动、故障恢复、CSV、窄屏、模拟串口分包、INSPECT、MOTOR 与断线停机')
} finally {
  await b.close()
}
