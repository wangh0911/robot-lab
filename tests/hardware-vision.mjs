import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const cpu = process.argv.includes('--cpu')
const browser = await chromium.launch({
  channel: 'chrome',
  args: [cpu ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('console', (m) => {
    if (m.type() === 'log') console.log(m.text())
  })
  await page.route('**/hw-vision', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<canvas width="800" height="500"></canvas><canvas width="640" height="400"></canvas>',
    }),
  )
  await page.goto(new URL('hw-vision', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  const results = await page.evaluate(
    async ({ timings, mcu }) => {
      const { Robot, dist } = await import('/sim.mjs')
      const { Workshop } = await import('/physics.mjs')
      const { Delivery, point } = await import('/delivery.mjs')
      const { createTwin } = await import('/twin.mjs')
      const { profiles } = await import('/hardware.mjs')
      const [canvas, view] = document.querySelectorAll('canvas')
      const twin = createTwin(canvas, new Robot())
      const out = []
      // Recreate two short delays and one longer pause after opening the sample.
      // The simulation clock changes both the scan phase and the range error.
      for (const delay of timings ? [150, 423, 57] : [0])
        for (const profile of ['heavy', 'floor', 'slick']) {
          const r = new Robot({ mapping: true, mcu })
          r.physics = new Workshop(r)
          const j = (r.jobs = new Delivery(r))
          r.hw.configure(r, profiles[profile])
          r.vision = () => twin.observe(r, view)
          r.sense()
          j.sample(true)
          for (let i = 0; i < (timings ? 15 : 25); i++) r.step(0.02)
          if (timings) {
            r.head(52, -21)
            r.vision()
            for (let i = 0; i < delay; i++) r.step(0.02)
          }
          r.command('小砾，把杯子送到一号点')
          let tripped = false,
            swap = false
          for (let i = 0; i < 11000 && r.mission; i++) {
            r.step(0.02)
            if (r.hw.trip && !tripped) {
              if (
                !j.paused ||
                r.mission ||
                !j.target?.held ||
                j.target.body.translation().y > 0.07 ||
                Math.max(...r.hw.mass) < 320
              )
                throw Error('超载未在抬升前停止')
              if (timings) for (let i = 0; i < 250; i++) r.step(0.02)
              tripped = true
              r.hw.unload(r)
              if (!r.ready || r.mission || !j.paused) throw Error('卸配重后状态错误')
              j.resume()
            }
            if (j.step === 'carry' && profile === 'heavy' && !swap) {
              r.hw.battery(r, false)
              for (let k = 0; k < (timings ? 250 : 60); k++) r.step(0.02)
              if (!j.paused || r.ready || r.mission || !j.target.held)
                throw Error('低电暂停后持物异常')
              r.hw.battery(r, true)
              if (r.mission || !j.paused) throw Error('换电自行重启')
              j.resume()
              swap = true
            }
          }
          const result = {
            delay,
            profile,
            tripped,
            swap,
            phase: j.phase,
            err: j.target ? dist(point(j.target), j.zone) : null,
            hit: r.physics.collisions,
            log: r.logs.slice(0, 3).map((e) => e.msg),
            time: r.time.toFixed(2),
            max: r.hw.maxError,
            wh: r.hw.wh,
          }
          out.push(result)
          console.log(JSON.stringify(result))
          r.physics.dispose()
        }
      return out
    },
    { timings: process.argv.includes('--timings'), mcu: process.argv.includes('--mcu') },
  )
  for (const x of results) {
    assert.equal(x.tripped, x.profile === 'heavy')
    assert.equal(x.swap, x.profile === 'heavy')
    assert.equal(x.hit, 0)
    assert.match(x.phase, /配送完成/)
    assert(x.err < 0.02)
  }
} finally {
  await browser.close()
}
