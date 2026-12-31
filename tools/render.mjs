// Offline render of the same world, with a deterministic simulation clock.
// Usage: node tools/render.mjs <path to ffmpeg>
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve, sep } from 'node:path'
import { readFile } from 'node:fs/promises'
const encoder = process.argv[2] || 'ffmpeg'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const dir = resolve('web') + sep
  // Serve modules from the working directory in an isolated render target with no network.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname !== 'render.invalid') return route.abort()
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<canvas width="1280" height="640"></canvas>',
      })
    const file = resolve(dir, url.pathname.slice(1))
    if (!file.startsWith(dir) || !file.endsWith('js')) return route.abort()
    await route.fulfill({ contentType: 'text/javascript', body: await readFile(file) })
  })
  await page.goto('https://render.invalid/')
  await page.evaluate(async () => {
    const { Robot } = await import('/sim.mjs'),
      { Workshop } = await import('/physics.mjs')
    const { startDemo, stages } = await import('/task.mjs'),
      { createTwin } = await import('/twin.mjs')
    const r = new Robot()
    r.physics = new Workshop(r)
    const gl = document.querySelector('canvas'),
      twin = createTwin(gl, r)
    const out = document.createElement('canvas')
    out.width = 1280
    out.height = 720
    const ctx = out.getContext('2d')
    r.speed = 0.4
    r.focusArm = 1
    let mode = -1
    window.drawFrame = (frame) => {
      if (frame === 35) startDemo(r)
      for (let i = 0; i < 2; i++) r.step(0.02)
      const st = r.physics.stations[1],
        stage = stages.indexOf(r.mission?.phase)
      const shot = frame < 35 ? 0 : r.p.x < 4.42 ? 1 : r.length > 0.76 ? 0 : 2
      if (shot !== mode) {
        mode = shot
        twin.change(mode)
      }
      twin.render(r, false)
      ctx.fillStyle = '#112835'
      ctx.fillRect(0, 0, 1280, 720)
      ctx.drawImage(gl, 0, 0)
      const text = (msg, x, y, size, color = '#ffffff', weight = 500) => {
        ctx.fillStyle = color
        ctx.font = weight + ' ' + size + 'px Microsoft YaHei, sans-serif'
        ctx.fillText(msg, x, y)
      }
      ctx.fillStyle = '#102738dc'
      ctx.beginPath()
      ctx.roundRect(20, 20, 206, 43, 8)
      ctx.fill()
      text('小砾    /    物理仿真', 39, 49, 21, '#f5ffff', 600)
      const name = frame < 35 ? '准备出发' : r.completed ? '取放完成' : r.mission?.phase || '已停止'
      text(name, 30, 690, 29, '#66f2cb', 700)
      const data =
        stage < 1 && !r.completed
          ? '左履带  ' +
            r.left.toFixed(2) +
            ' m/s     右履带  ' +
            r.right.toFixed(2) +
            ' m/s     剩余路线  ' +
            r.length.toFixed(2) +
            ' m'
          : '试块中心高度  ' +
            (st.body.translation().y * 100).toFixed(1) +
            ' cm     夹指接触  ' +
            st.contacts +
            ' / 2     ' +
            (st.held ? '夹持中' : st.supported ? '台面支撑' : '自由运动')
      text(data, 250, 688, 22)
      text(['跟随视角', '房间全景', '夹爪特写'][shot], 1150, 688, 21, '#bed3df')
      ctx.fillStyle = '#29d7af'
      ctx.fillRect(0, 638, (1280 * (frame + 1)) / 760, 4)
      if (frame === 759 && !r.completed) throw Error('Did not complete')
      return out.toDataURL('image/jpeg', 0.94).split(',')[1]
    }
  })
  const child = spawn(
    encoder,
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
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '17',
      '-preset',
      'veryfast',
      '-movflags',
      '+faststart',
      'docs/workshop.mp4',
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const exit = once(child, 'exit')
  try {
    for (let i = 0; i < 760; i++) {
      const frame = await page.evaluate((n) => window.drawFrame(n), i)
      if (!child.stdin.write(Buffer.from(frame, 'base64'))) await once(child.stdin, 'drain')
      if (i % 100 === 0) console.log(i, '/ 760')
    }
  } finally {
    child.stdin.end()
  }
  if ((await exit)[0] !== 0) throw Error('Encoding failed')
} finally {
  await browser.close()
}
