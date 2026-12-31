import { COLS, ROWS, FREE, SOLID } from './grid-path.mjs'
import { W, H, N, M, C, CLEAR, objects } from './sim.mjs'
const tau = Math.PI * 2
export function makeMap(canvas) {
  const ctx = canvas.getContext('2d')
  let scale, ox, oy
  const X = (x) => ox + x * scale,
    Y = (y) => oy - y * scale
  function point(e) {
    const box = canvas.getBoundingClientRect(),
      x = (e.clientX - box.left - ox) / scale,
      y = (oy - e.clientY + box.top) / scale
    if (x >= 0 && x < W && y >= 0 && y < H) return { x, y }
  }
  function rect(x, y, w, h, c, border, r = 4) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = c
    ctx.fill()
    if (border) {
      ctx.lineWidth = 1
      ctx.strokeStyle = border
      ctx.stroke()
    }
  }
  function circle(x, y, r, color, border) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = color
    ctx.fill()
    if (border) {
      ctx.strokeStyle = border
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  }
  function line(pts, color, width = 1) {
    if (!pts.length) return
    ctx.beginPath()
    for (const p of pts) ctx.lineTo(X(p.x), Y(p.y))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  function label(str, x, y, color = '#afc7d6', size = 12) {
    ctx.fillStyle = color
    ctx.font = size + 'px Microsoft Yahei, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(str, x, y)
  }
  const layer = document.createElement('canvas')
  layer.width = COLS
  layer.height = ROWS
  const lc = layer.getContext('2d')
  const mask = lc.createImageData(COLS, ROWS)
  let cached, version, showingCost
  function liveMap(r, grid, px, py) {
    const m = r.slam
    if (cached !== m || version !== m.version || showingCost !== grid) {
      const blocked = grid ? m.field().blocked : null
      const colors = [
        [15, 34, 49],
        [27, 82, 89],
        [108, 228, 224],
        [122, 71, 77],
        [255, 162, 95],
      ]
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < COLS; i++) {
          const k = i + j * COLS
          const col =
            colors[
              m.low[k]
                ? 4
                : m.grid[k] === SOLID
                  ? 2
                  : m.grid[k] === FREE
                    ? blocked?.[k]
                      ? 3
                      : 1
                    : 0
            ]
          const dest = (i + (ROWS - 1 - j) * COLS) * 4
          mask.data[dest] = col[0]
          mask.data[dest + 1] = col[1]
          mask.data[dest + 2] = col[2]
          mask.data[dest + 3] = 255
        }
      lc.putImageData(mask, 0, 0)
      cached = m
      version = m.version
      showingCost = grid
    }
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(layer, ox, Y(H), W * scale, H * scale)
    for (let i = 0; i <= W; i += 0.5)
      line(
        [
          { x: i, y: 0 },
          { x: i, y: H },
        ],
        i % 1 ? '#87b5c210' : '#a7c7ce26',
        0.75,
      )
    for (let i = 0; i <= H; i += 0.5)
      line(
        [
          { x: 0, y: i },
          { x: W, y: i },
        ],
        i % 1 ? '#87b5c210' : '#a7c7ce26',
        0.75,
      )
    if (!r.sensor || m.lost) return
    for (let i = 1; i < 5; i++) circle(px, py, i * scale, 'transparent', '#87e7ea38')
    const sweep = Math.floor(r.time * 102) % 360
    ctx.beginPath()
    ctx.moveTo(px, py)
    for (let j = 0; j <= 50; j++) {
      const v = m.scan[(360 + sweep - j) % 360]
      ctx.lineTo(X(v.x), Y(v.y))
    }
    ctx.closePath()
    const fill = ctx.createRadialGradient(px, py, 2, px, py, scale * 4.2)
    fill.addColorStop(0, '#88fff62e')
    fill.addColorStop(1, '#77f7ff03')
    ctx.fillStyle = fill
    ctx.fill()
    line([r.p, m.scan[sweep]], '#80ffff9c', 1.2)
    m.scan.forEach((v, i) => {
      if (i % 12 === 0) line([r.p, v], '#79e5fa23')
      if (v.hit) circle(X(v.x), Y(v.y), 1.25, '#b7ffff')
    })
    for (const v of m.cargo) circle(X(v.x), Y(v.y), 2.1, '#ffac6e')
  }
  function draw(r, grid, editing = false) {
    const dpr = Math.min(devicePixelRatio, 2),
      w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w < 80 || h < 120) return
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    scale = Math.min((w - 38) / W, (h - 86) / H)
    ox = (w - W * scale) / 2
    oy = (h + H * scale) / 2
    const s = scale,
      p = r.p,
      px = X(p.x),
      py = Y(p.y)
    rect(ox, Y(H), W * s, H * s, '#172e40', '#7190a5', 3)
    ctx.save()
    ctx.beginPath()
    ctx.rect(ox, Y(H), W * s, H * s)
    ctx.clip()
    if (r.slam) liveMap(r, grid, px, py)
    else if (grid) {
      for (let i = 0; i < N * M; i++) {
        const col = r.blocked[i]
          ? '#92586475'
          : r.grid[i] === 1
            ? '#256668'
            : r.grid[i] === 2
              ? '#64fce2'
              : '#0f2031'
        ctx.fillStyle = col
        ctx.fillRect(X((i % N) * C), Y((Math.floor(i / N) + 1) * C), s * C - 0.35, s * C - 0.35)
      }
    } else {
      for (let i = 0; i < 80; i += 2)
        line(
          [
            { x: i * C, y: 0 },
            { x: i * C, y: H },
          ],
          i % 10 ? '#233d4e' : '#304c60',
        )
      for (let i = 0; i < 54; i += 2)
        line(
          [
            { x: 0, y: i * C },
            { x: W, y: i * C },
          ],
          i % 10 ? '#233d4e' : '#304c60',
        )
      if (r.sensor) {
        ctx.beginPath()
        for (const a of r.scan) ctx.lineTo(X(a.x), Y(a.y))
        ctx.closePath()
        ctx.fillStyle = '#289eae19'
        ctx.fill()
        r.scan.forEach((v, i) => {
          if (i % 6 === 0) line([p, v], '#50bfd41a')
        })
        for (let i = 1; i < 5; i++) circle(px, py, i * s, 'transparent', '#5596a322')
      }
      ctx.setLineDash([4, 4])
      for (const b of r.boxes)
        rect(
          X(b.x - CLEAR),
          Y(b.y + b.h + CLEAR),
          (b.w + 2 * CLEAR) * s,
          (b.h + 2 * CLEAR) * s,
          '#fdcb8106',
          '#ecb56f61',
          s * CLEAR,
        )
      ctx.setLineDash([])
    }
    if (!r.slam)
      for (const b of r.world) {
        const x = X(b.x),
          y = Y(b.y + b.h),
          bw = s * b.w,
          bh = s * b.h
        rect(x, y, bw, bh, b.dynamic ? '#9e5339' : '#40566a', b.dynamic ? '#ff9663' : '#7891a2')
        rect(x + 4, y + 4, bw - 8, bh - 8, '#18243533', b.dynamic ? '#ffa680' : '#536d81', 2)
        if (!b.dynamic && bw > 34)
          label(b.name, x + bw / 2, y + bh / 2, '#d2e1e9', s < 53 ? 10 : 12)
        else if (b.dynamic) label(r.known.includes(b) ? '!' : '?', x + bw / 2, y + bh / 2, '#fff')
      }
    if (!r.slam)
      for (const o of objects) circle(X(o.x), Y(o.y), 4, '#' + o.hex.toString(16), '#fff9')
    if (!r.slam && r.sensor) for (const a of r.scan) circle(X(a.x), Y(a.y), 1.45, '#6be1eb')
    if (r.showDrift && r.slam && !r.slam.lost) {
      const q = r.slam.odom
      ctx.setLineDash([4, 4])
      line([p, q], '#ff90c8', 2)
      ctx.setLineDash([])
      circle(X(q.x), Y(q.y), 6, '#632f59', '#ff90c8')
      if (Math.hypot(q.x - p.x, q.y - p.y) * s > 26)
        label('纯里程', X(q.x), Y(q.y) - 14, '#ffb3d7', 11)
    }
    line(r.trail, '#f4f6f6a0', 2)
    const path = r.jobs?.hideRoute ? [p] : [p, ...r.path.slice(1)]
    line(path, '#00f3bf28', 8)
    line(path, '#55f4c5', 3)
    for (const a of path.slice(1, -1)) circle(X(a.x), Y(a.y), 4, '#153c45', '#6bffce')
    const gx = X(r.goal.x),
      gy = Y(r.goal.y),
      c = r.path.length ? '#ffc169' : '#ff615d'
    if (
      r.slam &&
      path.length > 1 &&
      (r.partial || r.run?.survey || ['survey', 'explore'].includes(r.jobs?.step))
    ) {
      const end = path.at(-1),
        x = X(end.x),
        y = Y(end.y)
      circle(x, y, 11 + 1.2 * Math.sin(r.time * 4), '#ad91ff2b', '#c0a7ff')
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.PI / 4)
      rect(-4, -4, 8, 8, '#e2ccff', null, 1)
      ctx.restore()
      if (!r.jobs?.busy) label('观察点', x, y < Y(H) + 25 ? y + 19 : y - 18, '#e3d9ff', 11)
    }
    if (!r.jobs?.busy && !r.jobs?.hideRoute && !r.run?.survey) {
      circle(gx, gy, 14, c + '28', c)
      circle(gx, gy, 6, c)
      label('目标', gx, gy - 24, c)
    }
    if (r.jobs) {
      for (const z of r.jobs.zones) {
        circle(X(z.x), Y(z.y), 14, '#017d71', '#68ffdc')
        label(z.key, X(z.x), Y(z.y), '#ffffff', 13)
      }
      if (!r.slam || editing)
        for (const t of r.jobs.items) {
          const v = t.body.translation()
          const col = '#' + t.hex.toString(16).padStart(6, '0')
          circle(X(v.x), Y(-v.z), 9, col, '#ffffff')
          label(t.key, X(v.x), Y(-v.z), t.key === '黄' ? '#312200' : '#ffffff', 11)
        }
    }
    if (!r.slam?.lost) {
      ctx.setLineDash([3, 4])
      circle(px, py, s * CLEAR, '#5ee4f011', '#86d6e3a5')
      ctx.setLineDash([])
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(-p.a)
      const rad = Math.max(12, s * 0.29)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      const pan = (r.pan * Math.PI) / 180
      ctx.arc(0, 0, rad * 2.8, -pan - 0.55, -pan + 0.55)
      ctx.closePath()
      ctx.fillStyle = '#8bf6d237'
      ctx.fill()
      for (const k of [-1, 1])
        rect(
          -rad * 0.8,
          rad * k * 0.72 - rad * 0.21,
          rad * 1.6,
          0.42 * rad,
          '#091f2a',
          '#adc3c9',
          3,
        )
      rect(-rad * 0.72, -rad * 0.58, rad * 1.44, rad * 1.16, '#eff9ff', null, 4)
      ctx.beginPath()
      ctx.moveTo(-rad * 0.25, -rad * 0.38)
      ctx.lineTo(rad * 0.5, 0)
      ctx.lineTo(-rad * 0.25, rad * 0.38)
      ctx.fillStyle = '#087d72'
      ctx.fill()
      ctx.restore()
    } else {
      rect(ox + (W * s) / 2 - 70, Y(H / 2) - 17, 140, 34, '#552637ef', '#f98e90', 8)
      label('定位丢失 · 已停车', ox + (W * s) / 2, Y(H / 2), '#ffecec', 13)
    }
    ctx.restore()
    const items = r.slam
      ? grid
        ? [
            ['#2e7376', '可通行'],
            ['#bf767e', '禁行区'],
            ['#9feaea', '墙面'],
          ]
        : [
            ['#39a099', '已观测'],
            ['#a3f6ff', '回波'],
            ['#55f4c5', '路线'],
            ['#ceb6ff', '观察点'],
          ]
      : grid
        ? [
            ['#256668', '已观测'],
            ['#995c67', '禁行区'],
            ['#6be1eb', '雷达回波'],
          ]
        : [
            ['#6be1eb', '雷达回波'],
            ['#55f4c5', '规划路线'],
            ['#ffc169', '目标点'],
          ]
    items.forEach(([c, t], i) => {
      const x = r.slam
        ? 12 + i * Math.min((w - 18) / items.length, 74)
        : (w < 500 ? 18 : ox) + i * (w < 500 ? 75 : 93)
      circle(x, h - 21, 3.5, c)
      label(t, x + 33, h - 20, '#b9cedd', 11)
    })
    const x = W * s + ox - s
    if (x > w * 0.63 && (!r.slam || x > items.length * 74 + 12)) {
      rect(x, h - 18, s, 1, '#b6ceda', null, 0)
      label('1 m', x + s / 2, h - 26, '#b6ceda', 10)
    }
  }
  return { draw, point }
}
