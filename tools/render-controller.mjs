// Reproducible, captioned portrait replay. No external assets or remote inference.
// Run from robot-lab: node tools/render-controller.mjs "path/to/ffmpeg" [--preview]
import { chromium } from 'playwright-core'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'

const preview = process.argv.includes('--preview')
const output = 'docs/sim07-controller.mp4'
const temp = resolve(tmpdir(), 'rover-sim07-frames')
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
    function make(loop, loss) {
      const r = new Robot({ mapping: true, mcu: true })
      r.physics = new Workshop(r)
      r.jobs = new Delivery(r)
      r.mcu.loop = loop
      r.mcu.loss = loss
      r.overlay = false
      r.jobs.layout = true
      r.sense()
      for (let i = 0; i < 25; i++) r.step(0.02)
      return r
    }
    const open = make(false, true),
      closed = make(true, true),
      bus = make(true, false)
    const twin = createTwin(view, open)
    const moments = [0, 75, 200, 270, 395, 475, 550, 675, 745, 810, 875]
    const titles = [
      '两边给一样的电，能走直吗？',
      '先不看编码器反馈',
      '向右偏了 12.6°',
      '打开速度闭环，再试一次',
      '有了反馈，偏航小了多少？',
      '如果一条指令传错了呢？',
      '如果接下来一直收不到呢？',
      '100 毫秒，驱动锁止',
      '重新连上，会自己开走吗？',
      '再发口令，才会出发',
    ]
    const captions = [
      ['把右侧驱动输出降低 25%。', '两边同时接到前进 1.2 秒的指令。'],
      ['两侧的 PWM 占空比相同。', '看绿色和橙色的条，右履带跑得慢。'],
      ['右边走得短，车头就往右偏。', '接下来从同一起点再跑一次。'],
      ['编码器把转速告诉单片机。', '右侧没跟上，控制器就加大输出。'],
      ['开环偏了 12.6°，闭环偏了 5.0°。', '速度更接近，偏航仍有残留。'],
      ['每 20 毫秒发一帧控制数据。', '改坏一个字节，校验失败，这帧丢弃。'],
      ['现在切断模拟串口。', '看计时条，每一格是 20 毫秒。'],
      ['连续五个周期没有有效指令。', '固件清零两路输出，仿真底盘制动。'],
      ['恢复通信，先接收停车帧。', '复位只解除锁止，小砾仍在原地。'],
      ['再次授权前进，小砾才会动。', '真实制动距离还需要实车测量。'],
    ]
    function bar(name, y, value, pwm, color) {
      text(name, 50, y, 23, 600, light)
      text('测速  ' + value.toFixed(3) + ' m/s', 176, y, 23, 600, color)
      text('PWM  ' + (pwm / 10).toFixed(1) + '%', 666, y, 23, 600, light, true)
      rect(50, y + 18, 616, 14, '#2e4c5a', 7)
      rect(50, y + 18, Math.max(0, Math.min(1, value / 0.4)) * 616, 14, color, 7)
    }
    let last = -1
    window.render = (frame, preview) => {
      const part = moments.findIndex((x) => x > frame) - 1,
        local = frame - moments[part],
        first = part !== last
      last = part
      const r = part < 3 ? open : part < 5 ? closed : bus
      const b = r.mcu
      if (first && [0, 3, 5].includes(part)) twin.change(0)
      if (part === 1 || part === 3) {
        if (first) r.hw.trial(r)
        if (local % 2 === 0 && local <= 120) r.step(0.02)
      }
      if (first && part === 4) {
        const [a, z] = [open, closed].map((r) => r.hw.trials[0].yaw.toFixed(1))
        if (a !== '-12.6' || z !== '-5.0') throw Error('Review trial measurements ' + a + '/' + z)
      }
      if (part === 5) {
        if (first) r.drive('前进')
        if (local === 25) b.corrupt = true
        if (local <= 25 || local >= 68) r.step(0.02)
      }
      if (part === 6) {
        b.link = false
        if (local > 0 && local % 25 === 0) r.step(0.02)
      }
      if (part === 7 && first) {
        r.step(0.02)
        if (b.age !== 100 || !b.fault || b.pwm.some(Boolean) || r.run || b.rejected !== 1)
          throw Error('Watchdog failed')
      }
      if (part === 8) {
        b.link = true
        r.step(0.02)
        if (local === 25) b.reset(r)
        if (b.active || r.run) throw Error('Unauthorized restart')
      }
      if (part === 9) {
        if (first) r.drive('前进')
        r.step(0.02)
      }
      const done = frame === 874
      if (done && (b.active || r.run || r.physics.collisions)) throw Error('Final stop missing')
      if (preview && !first && !done && frame % 25 !== 0) return { done }
      twin.render(r, false)
      rect(0, 0, 720, 1280, '#0b1d29')
      rect(28, 30, 6, 23, mint, 3)
      text('小砾   /   机器人实验室', 47, 50, 22, 700, mint)
      text('SIM  07     ·     电控仿真', 689, 50, 20, 550, muted, true)
      text(titles[part], 27, 113, 43, 700, light)
      roundImage(twin.surface, 24, 140, 672, 460)
      const phase = part < 3 ? '开环测试' : part < 5 ? '闭环测试' : '串口测试'
      tag(phase, 40, 156, 110, '#0a212ce8')
      const mode = [
        '等待授权',
        '四倍慢放',
        '停车对比',
        '四倍慢放',
        '停车对比',
        '坏帧演示',
        '时间放慢',
        '故障锁止',
        b.fault ? '已重连' : '已复位',
        r.run ? '再次授权' : '停车',
      ][part]
      tag(mode, 566, 156, 110, '#0a212ce8', b.fault ? orange : mint)
      rect(24, 620, 672, 343, '#153341', 20)
      if (part < 5) {
        const yaw = (Math.abs(r.truth.a) * 180) / Math.PI
        text('两侧目标   0.280 m/s', 50, 676, 25, 600, light)
        text('右偏   ' + yaw.toFixed(1) + '°', 666, 676, 25, 600, orange, true)
        if (part === 2 || part === 4) {
          for (const [i, bot] of [open, closed].entries()) {
            const y = 746 + i * 98,
              t = bot.hw.trials[0],
              color = i ? mint : orange
            text(i ? 'PI 速度闭环' : '开环', 50, y, 25, 600, light)
            text(t ? '偏航  ' + t.yaw.toFixed(1) + '°' : '等待试验', 666, y, 25, 650, color, true)
            rect(50, y + 20, 615, 15, '#2b4857', 7)
            if (t) rect(50, y + 20, (615 * Math.abs(t.yaw)) / 15, 15, color, 7)
          }
        } else {
          bar('左履带', 746, b.speed[0], b.pwm[0], mint)
          bar('右履带', 844, b.speed[1], b.pwm[1], orange)
        }
        text('固件控制周期   20 ms', 50, 928, 22, 500, muted)
        text('右侧衰减   25%', 666, 928, 22, 500, muted, true)
      } else {
        text('距离上次有效帧', 50, 683, 25, 600, light)
        text(b.age + ' ms', 665, 684, 35, 700, b.age ? orange : mint, true)
        for (let i = 0; i < 5; i++)
          rect(50 + 125 * i, 718, 115, 32, i * 20 < b.age ? orange : '#305260', 6)
        text('有效帧   ' + b.received, 50, 804, 24, 600, light)
        text('拒收   ' + b.rejected, 355, 804, 24, 600, orange, true)
        text('断线丢失   ' + b.missing, 664, 804, 24, 600, light, true)
        text('左 PWM   ' + (b.pwm[0] / 10).toFixed(1) + '%', 50, 872, 24, 600, light)
        text('右 PWM   ' + (b.pwm[1] / 10).toFixed(1) + '%', 664, 872, 24, 600, light, true)
        text(
          b.fault ? '驱动锁止' : b.active ? '输出使能' : '等待授权',
          50,
          926,
          22,
          600,
          b.fault ? orange : mint,
        )
        text('串口' + (b.link ? '已连接' : '已断开'), 665, 926, 22, 600, muted, true)
      }
      text(captions[part][0], 34, 1032, 31, 650, light)
      text(captions[part][1], 34, 1088, 29, 500, light)
      text('本地 C 固件仿真   /   慢放与定格演示', 34, 1168, 22, 500, muted)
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
