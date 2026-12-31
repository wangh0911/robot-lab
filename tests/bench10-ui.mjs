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
  await p.goto(new URL('bench10.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  await match('finding', '61.3')
  await p.screenshot({ path: 'docs/sim10-desk.png' })
  await q('trace').selectOption('ma')
  await match('legend', '采样')
  await q('trace').selectOption('duty')
  await match('legend', '方向')
  await q('trace').selectOption('rpm')
  await click('quickFit')
  await match('fitMsg', '12.9%')
  await q('ff').fill('10')
  await click('useFit')
  assert.equal(await q('ff').inputValue(), '12.9')
  await q('pi').selectOption('1')
  await wait('zero')
  await click('zero')
  await match('state', '已校零')
  await click('k1')
  await p.waitForTimeout(580)
  assert(await q('arm').isDisabled())
  await q('pi').selectOption('0')
  await q('loss').selectOption('25')
  for (const mode of ['0', '1']) {
    await q('pi').selectOption(mode)
    await click('arm')
    await match('state', '等待实体')
    await q('press').scrollIntoViewIfNeeded()
    const press = await q('press').boundingBox()
    await p.mouse.move(press.x + 25, press.y + 12)
    await p.mouse.down()
    await match('state', '正在点动')
    await match('state', '已校零')
    await p.mouse.up()
    assert(+(await q('ticks').innerText()) > 0)
    await p.waitForTimeout(650)
  }
  await match('dataNote', '另一模式')
  await match('finding', '减少')
  await q('pi').selectOption('0')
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
  await q('file').setInputFiles({
    name: 'test.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  })
  await match('dataNote', '已导入')
  await match('caption', '导入 · 仿真')
  for (const width of [320, 390, 768, 896, 1280]) {
    await p.setViewportSize({ width, height: 1030 })
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Overflow ' + width,
    )
  }
  // Virtual UART streams only. Never touch a machine serial port.
  await p.evaluate(async () => {
    const { Sandbox, lineOf } = await import('/serial10.mjs')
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
                if (window.mute && data.startsWith('XTH')) window.stray = true
                if (!window.cut) s.send(data)
              },
            }),
            open: async () => {
              timer = setInterval(() => {
                const a = s.step(20)
                window.report = a
                if (window.mute) return
                const line =
                  lineOf([
                    'XL10',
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
                    a.target,
                    a.pi,
                    a.kp,
                    a.ki,
                    a.cpr,
                    a.elapsed,
                    a.verified,
                    a.speed100,
                  ]) + '\n'
                ctrl.enqueue(enc.encode(line.slice(0, 7)))
                ctrl.enqueue(enc.encode(line.slice(7)))
              }, 20)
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
    assert.equal(await q('ff').inputValue(), '10')
    assert(await q('demo').isDisabled())
    await q('fitFrom').selectOption('DEMO')
    assert(await q('useFit').isDisabled())
    await click('zero')
    await match('state', '已校零')
    await p.evaluate(() => {
      window.remote.k1 = true
    })
    await p.waitForTimeout(550)
    assert(await q('arm').isDisabled())
    if (!cut) {
      const pulse = async () => {
        await click('approved')
        await click('arm')
        await match('state', '等待实体')
        await p.evaluate(() => {
          window.remote.hold = true
        })
        await match('state', '正在点动')
        assert(await q('target').isDisabled())
        await match('state', '已校零')
        await p.evaluate(() => {
          window.remote.hold = false
        })
        await p.waitForTimeout(640)
      }
      for (const ff of [10, 15, 20]) {
        await p.locator('[data-ff="' + ff + '"]').click()
        await pulse()
      }
      await match('fitMsg', '12.9%')
      await click('useFit')
      await pulse()
      await q('pi').selectOption('1')
      await pulse()
      await match('dataNote', '另一模式')
      await match('caption', 'B 实板串口')
      await click('baseline')
      await match('finding', '曲线间 RMSE')
    }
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
  console.log(
    'PASS 三点标定、开环与 PI 对比、离线点动、故障恢复、CSV、窄屏、模拟串口分包、INSPECT、MOTOR 与断线停机',
  )
} finally {
  await b.close()
}
