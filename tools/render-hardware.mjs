// Reproducible, captioned portrait replay. No external assets or remote inference.
// Run from robot-lab: node tools/render-hardware.mjs "path/to/ffmpeg" [--preview]
import { chromium } from 'playwright-core'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'

const preview = process.argv.includes('--preview')
const output = 'docs/sim06-hardware.mp4'
const temp = resolve(tmpdir(), 'rover-sim06-frames')
if (preview) await mkdir(temp, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 780, height: 1200 },
    deviceScaleFactor: 1.25,
  })
  const dir = resolve('web') + sep
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname !== 'render.invalid') return route.abort()
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<canvas id="view" style="width:672px;height:460px"></canvas>',
      })
    const file = resolve(dir, url.pathname.slice(1))
    if (!file.startsWith(dir) || !file.endsWith('js')) return route.abort()
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(file) })
  })
  await page.goto('https://render.invalid/')
  await page.evaluate(async () => {
    const { Robot } = await import('/sim.mjs')
    const { Workshop } = await import('/physics.mjs')
    const { Delivery } = await import('/delivery.mjs')
    const { createTwin } = await import('/twin.mjs')
    const { profiles, torqueLimit } = await import('/hardware.mjs')
    const view = document.querySelector('#view')

    const paper = document.createElement('canvas')
    paper.width = 720
    paper.height = 1280
    const c = paper.getContext('2d')
    const light = '#f5fbfd',
      muted = '#b6cbd2',
      mint = '#70f4c9',
      orange = '#ffbd70',
      ink = '#102433'
    function rect(x, y, w, h, color, rad = 0) {
      c.fillStyle = color
      c.beginPath()
      c.roundRect(x, y, w, h, rad)
      c.fill()
    }
    function text(value, x, y, px, weight = 500, color = light, right = false, max = 665) {
      c.fillStyle = color
      c.font = weight + ' ' + px + 'px "Microsoft YaHei",sans-serif'
      c.textAlign = right ? 'right' : 'left'
      c.textBaseline = 'alphabetic'
      c.fillText(value, x, y, max)
    }
    function tag(value, x, y, w, bg, fg = light) {
      rect(x, y, w, 38, bg, 9)
      text(value, x + 13, y + 26, 20, 600, fg, false, w - 26)
    }
    function roundImage(source, x, y, w, h) {
      c.save()
      c.beginPath()
      c.roundRect(x, y, w, h, 18)
      c.clip()
      c.drawImage(source, x, y, w, h)
      c.restore()
    }
    const make = (profile) => {
      const r = new Robot({ mapping: true })
      r.physics = new Workshop(r)
      r.jobs = new Delivery(r)
      r.hw.configure(r, profiles[profile])
      r.overlay = false
      r.sense()
      for (let n = 0; n < 25; n++) r.step(0.02)
      return r
    }
    const base = make('base'),
      wet = make('slick'),
      arm = make('heavy')
    arm.focusArm = 1
    arm.arm(1, '摆放试块')
    for (let n = 0; n < 35; n++) arm.step(0.02)
    const twin = createTwin(view, base)
    const moments = [0, 50, 175, 300, 385, 480, 565, 630, 710, 805, 875]
    const titles = [
      '同样前进，能走一样远吗？',
      '先测一次基准距离',
      '换成湿滑地面',
      '履带空转，实际走得更短',
      '再给夹爪加点难度',
      '碰到了，为什么没抬起？',
      '卸下 250 克配重',
      '重新授权，抬起试块',
      '放回台面，再松开',
      '这两次测试告诉我们什么？',
    ]
    const captions = [
      ['同一起点，同一条前进指令。', '换成湿滑地面，猜猜会差多少？'],
      ['限速 0.28 米每秒，前进 1.2 秒。', '底盘加速需要时间。'],
      ['左履带滑移 18%，右履带 26%。', '右侧走得慢，机身向右偏。'],
      ['空转约 7.4 厘米，向右偏了 4.1°。', '只数轮子转了几圈，会高估行程。'],
      ['试块 80 克，再加 250 克配重。', '看右爪闭合时的肩部力矩。'],
      ['双指接触，预估力矩超过限值。', '小砾停止抬升，试块还在台面。'],
      ['重量减轻，肩部需要的力矩下降。', '保护解除，小砾仍在等新口令。'],
      ['现在发出「抬起右臂」。', '观察夹指，靠接触和摩擦托住试块。'],
      ['先把右臂放低，确认台面支撑。', '然后张开夹爪。'],
      ['试车时要量实际行程。', '选舵机时，还要看负载和力臂。'],
    ]
    let section = -1
    function bar(label, y, value, limit, unit, color, precision = 1) {
      text(label, 52, y, 23, 600, light)
      text(value.toFixed(precision) + ' ' + unit, 664, y, 26, 700, color, true)
      rect(52, y + 20, 612, 16, '#2b4857', 8)
      if (value > 0) rect(52, y + 20, 612 * Math.min(1, value / limit), 16, color, 8)
    }
    window.render = (frame, preview) => {
      const part = moments.findIndex((x) => x > frame) - 1
      const first = part !== section
      section = part
      const local = frame - moments[part]
      const r = part < 2 ? base : part < 4 ? wet : arm
      if (first) {
        if (part === 0 || part === 2) twin.change(0)
        if (part === 1 || part === 2) r.hw.trial(r)
        if (part === 3 && !(wet.hw.trials[0].travel < base.hw.trials[0].travel))
          throw Error('Travel test failed')
        if (part === 4) twin.change(2)
        if (part === 5 && (!arm.hw.trip || !arm.physics.stations[1].supported))
          throw Error('Missing protection')
        if (part === 6) arm.hw.unload(arm)
        if (part === 7) arm.arm(1, '抬起')
        if (part === 8) {
          if (!arm.physics.stations[1].held || arm.arms[1].angle < 64) throw Error('Missing lift')
          arm.arm(1, '放下')
        }
        if (part === 9 && (!arm.physics.stations[1].supported || arm.physics.stations[1].held))
          throw Error('Missing support')
      }
      if (part === 4 && local === 20) r.arm(1, '闭合')
      if (part === 8 && local === 56) {
        if (!arm.physics.stations[1].supported) throw Error('Too early to release')
        r.arm(1, '张开')
      }
      if (part === 1 || part === 2) {
        if (local % 2 === 0 && local <= 120) r.step(0.02)
      }
      if (part >= 4 && part !== 5 && part !== 9) r.step(0.02)
      const done = frame === 874
      if (preview && !first && !done && frame % 25 !== 0) return { done }
      twin.render(r, false)
      rect(0, 0, 720, 1280, '#0b1d29')
      rect(28, 30, 6, 23, mint, 3)
      text('小砾   /   机器人实验室', 47, 50, 22, 700, mint)
      text('SIM  06     ·     硬件仿真', 689, 50, 20, 550, muted, true)
      text(titles[part], 27, 113, 43, 700, light)
      roundImage(twin.surface, 24, 140, 672, 460)
      tag(part < 4 ? '履带测试' : '右臂测试', 40, 156, 110, '#0a212ce8')
      tag(
        [
          '实验准备',
          '四倍慢放',
          '四倍慢放',
          '定格对比',
          '两倍慢放',
          '超载保护',
          '等待授权',
          '两倍慢放',
          '两倍慢放',
          '实验完成',
        ][part],
        566,
        156,
        110,
        '#0a212ce8',
        part === 5 ? orange : mint,
      )
      rect(24, 620, 672, 343, '#153341', 20)
      if (part < 4) {
        text('两侧平均接地行程', 52, 672, 25, 700, light)
        text('指令时长  1.2 s', 664, 672, 23, 500, muted, true)
        bar('基准地面', 739, base.hw.ground * 100, 35, 'cm', mint)
        bar('湿滑地面', 832, wet.hw.ground * 100, 35, 'cm', orange)
        text(
          '两侧平均空转量   ' + ((r.hw.belt - r.hw.ground) * 100).toFixed(1) + ' cm',
          52,
          924,
          23,
          500,
          light,
        )
        text(
          '偏航   ' + ((r.truth.a * 180) / Math.PI).toFixed(1) + '°',
          664,
          924,
          23,
          500,
          light,
          true,
        )
      } else {
        const s = r.physics.stations[1]
        text('预计抬升力矩', 52, 672, 25, 700, light)
        text('仿真阈值  ' + torqueLimit.toFixed(2) + ' N·m', 664, 672, 23, 500, muted, true)
        bar('右肩', 739, r.hw.strain[1], 1.75, 'N·m', r.hw.trip ? orange : mint, 2)
        rect(52 + (612 * torqueLimit) / 1.75, 751, 3, 32, '#f8f8ff')
        bar('试块中心高度', 832, s.body.translation().y * 100, 70, 'cm', mint)
        text('夹指接触   ' + s.contacts + ' / 2', 52, 924, 23, 500, light)
        text(
          '试块总重   ' + Math.round(s.body.mass() * 1000) + ' g',
          664,
          924,
          23,
          500,
          light,
          true,
        )
      }
      text(captions[part][0], 34, 1032, 31, 650, light)
      text(captions[part][1], 34, 1088, 29, 500, light)
      text('仿真参数仅供对照，实际表现需上机测量。', 34, 1168, 22, 500, muted)
      rect(34, 1204, 650, 6, '#2b4857', 3)
      rect(34, 1204, Math.max(2, (650 * (frame + 1)) / 875), 6, mint, 3)
      return {
        done,
        part,
        first,
        elapsed: r.time,
        phase: titles[part],
        energy: r.hw.wh,
        data: paper.toDataURL('image/jpeg', 0.94).split(',')[1],
      }
    }
  })
  const encoder = preview
    ? null
    : spawn(
        process.argv[2] || 'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'image2pipe',
          '-framerate',
          '25',
          '-vcodec',
          'mjpeg',
          '-i',
          'pipe:0',
          '-an',
          '-c:v',
          'libx264',
          '-threads',
          '3',
          '-pix_fmt',
          'yuv420p',
          '-crf',
          '17',
          '-preset',
          'veryfast',
          '-movflags',
          '+faststart',
          output + '.partial.mp4',
        ],
        { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
      )
  const ended = encoder && once(encoder, 'exit')
  let result
  try {
    for (let frame = 0; frame < 2600; frame++) {
      result = await page.evaluate(([n, p]) => window.render(n, p), [frame, preview])
      if (result.data) {
        const bytes = Buffer.from(result.data, 'base64')
        if (preview) await writeFile(resolve(temp, result.part + '-' + frame + '.jpg'), bytes)
        else if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain')
      }
      if (result.first)
        console.log(
          frame,
          result.part,
          result.phase,
          result.elapsed.toFixed(2),
          result.energy.toFixed(2),
        )
      if (result.done) {
        console.log('Finished', frame + 1, 'frames')
        break
      }
    }
    if (!result.done) throw Error('Playback timeout')
  } finally {
    if (encoder) encoder.stdin.end()
  }
  if (encoder) {
    const [code] = await ended
    if (code !== 0) throw Error('Video encoding failed')
    await rename(output + '.partial.mp4', output)
  }
} finally {
  await browser.close()
}
