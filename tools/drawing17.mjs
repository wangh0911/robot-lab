import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'
import { plates } from '../web/spec17.mjs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-webgl'] })
try {
  const p = await browser.newPage({ viewport: { width: 1260, height: 882 } })
  await p.goto(new URL('review17.html', process.env.LAB_URL || 'http://127.0.0.1:8765/').href)
  const views = await p.evaluate(async () => {
    const T = await import('./vendor/three.module.min.js'),
      { makeSoftware } = await import('./software.mjs'),
      { makeRobot, poseRobot } = await import('./model.mjs')
    const canvas = document.createElement('canvas'),
      renderer = makeSoftware(canvas)
    renderer.setSize(1200, 1200)
    const s = new T.Scene(),
      b = makeRobot(s, (await import('./model17.mjs')).revision)
    poseRobot(b, {
      truth: { x: 0, y: 0, a: -Math.PI / 2 },
      physics: { roll: [0, 0], base: { translation: () => ({ y: 0.15 }) } },
      arms: [0, 1].map(() => ({ gap: 1, slide: 0, angle: 0 })),
      pan: 0,
      tilt: 0,
      time: 0,
    })
    const box = new T.Box3().setFromObject(b.root, true),
      center = box.getCenter(new T.Vector3())
    return [
      [0, 0, 4],
      [4, 0, 0],
      [0, 4, 0],
    ].map(([x, y, z]) => {
      const cam = new T.OrthographicCamera(-0.39, 0.39, 0.39, -0.39, 0.02, 10)
      if (y) cam.up.set(0, 0, -1)
      cam.position.set(x, y, z).add(center)
      cam.lookAt(center)
      cam.updateProjectionMatrix()
      renderer.render(s, cam)
      return canvas.toDataURL()
    })
  })
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1260" viewBox="0 0 1800 1260"><rect width="1800" height="1260" fill="#f7faf9"/><g font-family="Microsoft YaHei, sans-serif" fill="#123544">'
  const text = (x, y, str, size = 21, color = '#173b48', anchor = 'start') =>
    (svg +=
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" font-weight="600" text-anchor="' +
      anchor +
      '" fill="' +
      color +
      '">' +
      str +
      '</text>')
  const line = (x, y, a, b) =>
    (svg +=
      '<path d="M' + x + ' ' + y + ' L' + a + ' ' + b + '" stroke="#12665f" stroke-width="1.6"/>')
  text(50, 66, '小砾   /   XL–650     整机外廓与板件布置', 38)
  text(1740, 61, 'SIM 17    ·    B 版    /    设计评审    /    尺寸单位 mm', 22, '#006e63', 'end')
  line(50, 91, 1750, 91)
  const dim = (x, y, len, tag, vertical = false) => {
    svg += '<g transform="translate(' + x + ' ' + y + ') rotate(' + (vertical ? -90 : 0) + ')">'
    line(0, 0, len, 0)
    for (const q of [0, len]) {
      line(q, -9, q, 9)
      line(q - 5, 5, q + 5, -5)
    }
    text(len / 2, -9, tag, 20, '#105951', 'middle')
    svg += '</g>'
  }
  views.forEach((src, i) => {
    const x = 52 + i * 580,
      off = x + 260
    text(
      x,
      137,
      ['01   正视  /  双爪张开', '02   左视  /  机械臂放平', '03   俯视  /  机头向下方'][i],
      24,
    )
    svg += '<image x="' + x + '" y="156" width="520" height="520" href="' + src + '"/>'
    const w = i === 1 ? 629.58 : 624,
      h = i === 2 ? 629.58 : 650
    dim(off - w / 3, 192, (2 * w) / 3, w.toFixed(1))
    dim(x + 27, 416 + h / 3, (2 * h) / 3, h.toFixed(1), true)
    if (i === 0) dim(off - 380 / 3, 663, 760 / 3, '履带中心距 380')
    if (i === 1) dim(off + (77.71 * 2) / 3 - 315 / 3, 663, 630 / 3, '支承跨度 315')
    text(
      x,
      715,
      [
        '整机标称高度 650　·　扫描面 636',
        '肩轴高度 382　·　夹心高度 247',
        '夹心前伸 350　·　单侧偏置 218',
      ][i],
      20,
    )
  })
  line(50, 747, 1750, 747)
  plates.forEach((p, i) => {
    const x = 166 + 294 * i
    text(x, 793, p.id + '　' + p.name, 20, '#173b48', 'middle')
    svg +=
      '<g transform="translate(' +
      x +
      ' 950) scale(.62 -.62)"><rect x="' +
      -p.w / 2 +
      '" y="' +
      -p.h / 2 +
      '" width="' +
      p.w +
      '" height="' +
      p.h +
      '" fill="#dcecef" stroke="#244f5b" stroke-width="2"/>'
    for (const [u, v, d, s = 0] of p.holes)
      svg +=
        '<rect x="' +
        (u - (d + s) / 2) +
        '" y="' +
        (v - d / 2) +
        '" width="' +
        (d + s) +
        '" height="' +
        d +
        '" rx="' +
        d / 2 +
        '" fill="white" stroke="#18444e" stroke-width="1.8"/>'
    svg += '</g>'
    text(
      x,
      1126,
      p.w + ' × ' + p.h + ' × ' + p.t + '　/　' + p.holes.length + ' 处孔槽',
      16,
      '#066961',
      'middle',
    )
  })
  line(50, 1155, 1750, 1155)
  text(
    53,
    1196,
    '运动包络　 /　双臂 65° 时高 683.3　·　22° 时长 660.4　·　最大下探 218　·　最低夹指离地约 2',
    23,
  )
  text(
    53,
    1234,
    '模型正投影，仅供软件方案比对。请按标注读数，孔位以同编号 STEP 与 DXF 为准。尚未完成强度、公差与实物验证。',
    19,
    '#546973',
  )
  svg += '</g></svg>'
  await writeFile('docs/SIM17/XL650-B.svg', svg)
  await p.setContent(
    '<body style="margin:0">' +
      svg.replace('width="1800" height="1260"', 'width="1260" height="882"') +
      '</body>',
  )
  await p.screenshot({ path: 'tmp/print17.png' })
} finally {
  await browser.close()
}
