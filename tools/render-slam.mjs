// Reproducible, captioned portrait replay. No external assets or remote inference.
// Run from robot-lab: node tools/render-slam.mjs "path/to/ffmpeg" [--preview]
import { chromium } from 'playwright-core'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'

const preview = process.argv.includes('--preview')
const output = 'docs/sim05-delivery.mp4'
const temp = resolve(tmpdir(), 'rover-sim05-frames')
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
        body: '<canvas id="view" style="width:672px;height:460px"></canvas><canvas id="map" style="width:660px;height:453px"></canvas><canvas id="head" width="640" height="400"></canvas>',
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
    const { makeMap } = await import('/map.mjs')
    const view = document.querySelector('#view'),
      map = document.querySelector('#map'),
      head = document.querySelector('#head')
    const r = new Robot({ mapping: true })
    r.physics = new Workshop(r)
    const j = (r.jobs = new Delivery(r))
    r.overlay = true
    const twin = createTwin(view, r)
    const atlas = makeMap(map)
    r.sense()
    j.sample(true)
    for (let i = 0; i < 25; i++) r.step(0.02)
    r.head(52, -21)
    let detection
    r.vision = () => {
      const hits = twin.observe(r, head)
      detection = hits.find((h) => h.key === '杯')
      return hits
    }
    r.vision()
    if (!detection) throw Error('No cup in initial frame')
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
    const box = { x: 3.8, y: 4.31 }
    let mode = -1,
      section = -1,
      freeze = 0,
      delayAdd = false,
      added = false,
      previous = null
    let order = false,
      end = -1,
      chapterStart = 0
    window.render = (frame, preview) => {
      if (frame === 55) {
        r.command('小砾，把杯子送到一号点')
        order = true
      }
      if (delayAdd && freeze === 0) {
        const n = r.slam.replans
        r.add(box)
        if (r.slam.replans === n || !j.target?.held || j.paused)
          throw Error('Expected a measured detour')
        added = true
        delayAdd = false
        freeze = 60
      }
      const step = j.step
      let pace = ['survey', 'pick', 'carry'].includes(step) ? 4 : 1
      if ((step === 'pick' || step === 'carry') && r.length < 0.72) pace = 1
      if (freeze) freeze--
      else if (order && r.mission) {
        for (let i = 0; i < 2 * pace && r.mission; i++) {
          r.step(0.02)
          if (j.step !== step) break
        }
      }
      if (order && !r.mission && end < 0) {
        if (!j.phase.includes('配送完成') || !added || r.physics.collisions !== 0)
          throw Error('Failed replay: ' + j.phase)
        end = frame
      }
      if (j.step !== previous) {
        previous = j.step
        if (j.step === 'survey') freeze = 39
        if (j.step === 'dock') freeze = 28
        if (j.step === 'carry') {
          freeze = 50
          delayAdd = true
        }
      }
      const s = j.step
      const done = end >= 0
      let part = !order
        ? 0
        : s === 'scan' || (s === 'survey' && freeze > 0)
          ? 1
          : s === 'survey'
            ? 2
            : s === 'pick'
              ? 3
              : ['check', 'dock'].includes(s)
                ? 4
                : ['aim', 'lower', 'close', 'lift'].includes(s)
                  ? 5
                  : s === 'carry'
                    ? !added
                      ? 6
                      : freeze
                        ? 7
                        : 8
                    : done
                      ? 10
                      : 9
      const first = part !== section
      if (first) {
        section = part
        chapterStart = frame
      }
      if (preview && !first && frame % 60 !== 0) return { part, done: done && frame - end >= 72 }
      const away =
        (part === 3 && r.length > 1.6) || (part === 8 && r.length > 2 && frame - chapterStart > 80)
      const camera =
        part === 0 ? 0 : part === 1 ? 1 : part === 4 || part === 5 || part === 9 ? 2 : away ? 0 : 1
      if (preview || mode !== camera) {
        mode = camera
        twin.change(mode)
      }
      twin.render(r, false)
      const photo = part === 0 || part === 1 || part === 4 || part === 5
      if (!photo) atlas.draw(r, false)
      const title = [
        '没来过这间房，怎么送杯子？',
        '转动机身，找到红杯',
        '先探路，再拿杯子',
        '从探路点返回取杯',
        '离杯子更近，再认一次',
        '两侧都夹住，才能抬起',
        '带着杯子去一号点',
        '突然多了一个箱子！',
        '换一条路，继续送杯子',
        '先放稳，再松开夹爪',
        '杯子到了，小砾停下了',
      ][part]
      const copy = [
        ['“小砾，把杯子送到一号点。”', '起点已知，家具和通道要自己探。'],
        ['只看头部相机的彩色图和深度图。', '识别框和位置来自这一帧的测量。'],
        ['浅蓝是雷达回波，深色还没看清。', '去下一个观察点，把通道探出来。'],
        ['取杯和交付的通道都能通过。', '现在空手返回，准备抓杯子。'],
        ['核对类别、位置和尺寸。', '确认目标后，小砾才会贴近。'],
        ['夹指靠摩擦托住杯子。', '接触点来自物理引擎的实时计算。'],
        ['绿线是当前规划的路线。', '到达收货点前，雷达继续扫描。'],
        ['新障碍挡住原路，先刹车。', '根据雷达回波，重新规划路线。'],
        ['一号点坐标没有变。', '机器人保持夹持，沿新路线绕行。'],
        ['夹爪下降，把杯子放到地上。', '松开、收回，然后退出交付区。'],
        ['红杯已落地，配送授权结束。', '再次出发，需要新的指令。'],
      ][part]
      rect(0, 0, 720, 1280, '#0b1d29')
      rect(28, 30, 6, 23, mint, 3)
      text('小砾   /   机器人实验室', 47, 50, 22, 700, mint)
      text('SIM  05     ·     三维仿真', 689, 50, 20, 550, muted, true)
      text(title, 27, 113, 43, 700, light)
      roundImage(twin.surface, 24, 140, 672, 460)
      tag(['跟随镜头', '房间全景', '夹爪特写'][mode], 40, 156, 110, '#0a212ce8')
      const action = part === 0 ? '等待口令' : done ? '配送完成' : part === 7 ? '重新规划' : j.phase
      tag(action, 676 - action.length * 21 - 28, 156, action.length * 21 + 28, '#0a212ce8', mint)
      if (part === 7) {
        // Orthographic overview, same centre and projection as the live camera.
        const scale = 460 / (3.53 * 2)
        const x = 360 + (box.x - 4) * scale,
          y = 370 - ((box.y - 2.7) * Math.sin(1.205) + (0.64 - 0.48) * Math.cos(1.205)) * scale
        c.beginPath()
        c.arc(x, y, 34 + 3 * Math.cos(frame * 0.22), 0, Math.PI * 2)
        c.strokeStyle = '#ff642b'
        c.lineWidth = 5
        c.stroke()
        tag('临时障碍', x - 54, y - 86, 110, '#b63712')
      }
      if (part === 5 || part === 9) {
        const t = j.target
        tag('夹指接触   ' + t.contacts + ' / 2', 40, 545, 169, '#0a212ce8', t.held ? mint : light)
        tag(
          '杯心高度   ' + (t.body.translation().y * 100).toFixed(1) + ' cm',
          457,
          545,
          222,
          '#0a212ce8',
        )
      }
      rect(24, 618, 672, 438, ink, 18)
      text(
        photo
          ? part === 5 || (part === 4 && s === 'dock')
            ? '头部相机   /   复核帧'
            : '头部相机   /   RGB-D'
          : '激光建图   /   360°',
        46,
        657,
        23,
        650,
        mint,
      )
      const label = photo
        ? detection
          ? '杯子   ·   模型分数 ' + (detection.score * 100).toFixed(1) + '%'
          : '等待识别'
        : '已观测   ' + r.slam.percent.toFixed(1) + '%'
      text(label, 674, 657, 22, 600, light, true)
      if (photo) roundImage(head, 60, 673, 600, 370)
      else c.drawImage(map, 30, 637, 660, 427)
      // Keep the first line of the lower caption stable between adjacent shots.
      text(copy[0], 35, 1113, 31, 700, light)
      text(copy[1], 35, 1161, 29, 500, muted)
      const phase = [0, 0, 1, 1, 2, 2, 3, 3, 3, 4, 4][part]
      for (let i = 0; i < 5; i++) {
        rect(35 + 131 * i, 1195, 122, 5, i <= phase ? mint : '#28434f', 2.5)
        text(
          ['识别', '建图', '抓取', '避障', '交付'][i],
          35 + 131 * i,
          1236,
          21,
          600,
          i === phase ? mint : muted,
        )
      }
      const rate = done ? '碰撞 0 次' : !order ? '单次任务' : freeze ? '定格讲解' : pace + '× 回放'
      if (part !== 5 && part !== 9) tag(rate, 555, 545, 121, '#0a212ce8', part === 7 ? orange : light)
      return {
        part,
        first,
        done: done && frame - end >= 72,
        elapsed: r.time,
        phase: j.phase,
        coverage: r.slam.percent,
        data: paper.toDataURL('image/jpeg', 0.95).split(',')[1],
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
          result.coverage.toFixed(1),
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
