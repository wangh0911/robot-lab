import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.argv.includes('--cpu') ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message))
  page.on('console', (m) => {
    if (m.type() !== 'warning') console.log(m.text().slice(0, 650))
  })
  await page.route('**/vision-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<canvas width="800" height="500"></canvas><canvas width="640" height="400"></canvas>',
    }),
  )
  await page.goto((process.env.LAB_URL || 'http://127.0.0.1:8765') + '/vision-test')
  const runs = await page.evaluate(
    async ({ cpu, mapping, mcu, sample }) => {
      const { Robot, dist } = await import('/sim.mjs')
      const { Workshop } = await import('/physics.mjs')
      const { Delivery, point } = await import('/delivery.mjs')
      const { createTwin } = await import('/twin.mjs')
      const [canvas, view] = document.querySelectorAll('canvas')
      const twin = createTwin(canvas, new Robot())
      if (twin.software !== cpu) throw Error('未使用预期的渲染器')
      const runs = []
      // Same colour, distinct silhouettes. Moving a real obstacle into the line of sight
      // must erase both detections, even though their bodies remain present.
      const bench = new Robot({ mapping, mcu })
      bench.physics = new Workshop(bench)
      bench.jobs = new Delivery(bench)
      bench.jobs.place('杯', { x: 3.82, y: 1.12 })
      bench.jobs.place('红', { x: 3.82, y: 1.58 })
      bench.tilt = -18
      for (let i = 0; i < 20; i++) bench.step(0.02)
      const before = twin.observe(bench, view).map((h) => h.key)
      if (mapping) {
        bench.overlay = true
        twin.change(1)
        twin.render(bench)
        const annotated = twin.observe(bench, view).map((h) => h.key)
        if (JSON.stringify(before) !== JSON.stringify(annotated))
          throw Error('雷达标记干扰视觉识别')
      }
      bench.add({ x: 2.55, y: 1.35 })
      const after = twin.observe(bench, view).map((h) => h.key)
      console.log('遮挡前后', JSON.stringify([before, after]))
      if (!before.includes('杯') || !before.includes('红') || after.length)
        throw Error('occlusion or colour shortcut')
      bench.physics.dispose()
      const scenarios = [
        ['杯', '小砾，把杯子送到一号点'],
        ['盒', '小砾，把盒子送到二号点'],
        ['红', '把红色方块送到一号点'],
        ['蓝', '把蓝色方块送到二号点'],
      ]
      // Keep the same room and pose across exploration and both deliveries.
      if (mapping && cpu) scenarios.push(['杯', '小砾，请把杯子送到一号点', true])
      for (const [key, command, surveyFirst = false] of scenarios) {
        const r = new Robot({ mapping, mcu, bench: sample })
        r.physics = new Workshop(r)
        const j = (r.jobs = new Delivery(r))
        r.sense()
        j.sample('杯盒'.includes(key))
        for (let i = 0; i < 25; i++) r.step(0.02)
        if (sample) {
          r.power(true)
          assertReady(r)
        }
        function assertReady(r) {
          if (!r.ready || r.mcu.cpr !== 6533) throw Error('K1 / 编码器异常')
        }
        let count = 0,
          checked = false
        r.vision = () => {
          count++
          const hits = twin.observe(r, view)
          if (j.step === 'check') console.log(j.step, JSON.stringify(hits))
          if (j.step === 'check') checked = hits.some((h) => h.key === key)
          return hits
        }
        if (surveyFirst) {
          console.log(r.command('小砾，开始探索'))
          for (let i = 0; i < 10000 && r.run; i++) r.step(0.02)
          if (!r.slam.finished || r.slam.percent < 75 || r.left || r.right || r.mission)
            throw Error('探索未完成或未停车')
          console.log('原地接收配送口令', r.logs[0].msg, JSON.stringify(r.p))
        }
        console.log(r.command(command))
        let detour = false
        for (let i = 0; i < 10000 && r.mission; i++) {
          r.step(0.02)
          if (mapping && !surveyFirst && key === '杯' && j.step === 'carry' && !detour) {
            const previous = r.slam.replans
            r.add({ x: 3.8, y: 4.31 })
            if (!j.target.held || j.paused || r.slam.replans <= previous)
              throw Error('持杯任务未在新障碍处改道')
            detour = true
          }
        }
        if (mapping && !surveyFirst && key === '杯' && !detour) throw Error('未验证持杯途中改道')
        if (
          mcu &&
          (!r.mcu.received || r.mcu.rejected || r.mcu.faultBits || !r.mcu.counts.some(Boolean))
        )
          throw Error('电控链路未通过')
        const result = {
          surveyFirst,
          detour,
          key,
          phase: j.phase,
          status: r.logs[0].msg,
          elapsed: r.time.toFixed(2),
          coverage: r.slam?.percent.toFixed(1),
          confirmed: checked,
          frames: count,
          actual: j.target?.key,
          collisions: r.physics.collisions,
          err: j.target ? dist(point(j.target), j.zone) : null,
        }
        console.log(JSON.stringify(result))
        runs.push(result)
        if (key === '杯') {
          console.log(r.command('小砾，找到盒子并送到二号点'))
          for (let i = 0; i < 9000 && r.mission; i++) r.step(0.02)
          const follow = {
            key: '盒',
            phase: j.phase,
            confirmed: r.logs.some((e) => e.msg.includes('复核通过 · 盒子')),
            actual: j.target?.key,
            collisions: r.physics.collisions,
            err: j.target ? dist(point(j.target), j.zone) : null,
          }
          console.log('连续取送', JSON.stringify(follow))
          runs.push(follow)
        }
        r.physics.dispose()
      }
      return runs
    },
    {
      cpu: process.argv.includes('--cpu'),
      mapping: process.argv.includes('--slam'),
      mcu: process.argv.includes('--mcu') || process.argv.includes('--bench'),
      sample: process.argv.includes('--bench'),
    },
  )
  for (const x of runs) {
    assert.equal(x.actual, x.key)
    assert.equal(x.confirmed, true)
    assert.match(x.phase, /配送完成/)
    assert.ok(x.err < 0.012)
    assert.equal(x.collisions, 0)
  }
} finally {
  await browser.close()
}
