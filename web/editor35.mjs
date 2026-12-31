import { cargo, rooms, validate } from './home35.mjs'
import { palette } from './sight33.mjs'
import { surface, normalized } from './mesh35.mjs'
import { dist } from './sim.mjs'
export const $ = (id) => document.getElementById(id)
export const say = (id, text) => ($(id).textContent = text)
export function exportFile(name, obj) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function readFile(accept, cb, err = 'tip') {
  const f = $('file')
  f.value = ''
  f.accept = accept
  f.onchange = async () => {
    try {
      const file = f.files?.[0]
      if (!file) return
      if (file.size > 120e6) throw Error('文件过大')
      await cb(file)
    } catch (e) {
      say(err, e.message)
    }
  }
  f.click()
}
const lists = {
  furniture: '家具',
  goals: '交付',
  temp: '临时',
  points: '观察',
  actors: '动态',
  items: '物品',
}
const elements = (c) =>
  Object.keys(lists).flatMap((k) => (k === 'temp' ? [c.temp] : c[k]).map((p, i) => ({ k, i, p })))
const dot = (g, p, r, color) => {
  g.beginPath()
  g.arc(p.x, p.y, r, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}
function line(g, a, b, color, width = 0.025) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  g.moveTo(a.x, a.y)
  g.lineTo(b.x, b.y)
  g.stroke()
}
export function map(canvas, c, f = null, selected = null, beams = []) {
  const g = canvas.getContext('2d'),
    k = canvas.width / 8
  g.setTransform(k, 0, 0, -k, 0, canvas.height)
  g.fillStyle = '#f3f2e8'
  g.fillRect(0, 0, 8, 5.4)
  for (let x = 0.2; x < 8; x += 0.2) line(g, { x, y: 0 }, { x, y: 5.4 }, '#ddded7', 0.004)
  for (let y = 0.2; y < 5.4; y += 0.2) line(g, { x: 0, y }, { x: 8, y }, '#ddded7', 0.004)
  for (const b of [...c.furniture, ...(f?.door ? [c.surprise] : [])]) {
    g.fillStyle = b.name === '墙' ? '#526b6c' : '#b3997c'
    g.fillRect(b.x, b.y, b.w, b.h)
  }
  c.goals.forEach((p, i) => {
    if (!f || c.orders.some((o) => o.to === i)) {
      dot(g, p, 0.142, '#138880')
      dot(g, p, 0.1, '#e5efde')
    }
  })
  dot(g, c.temp, 0.092, '#e99b45')
  for (const p of c.points) dot(g, p, 0.044, '#4477a6')
  for (const [i, p] of c.items.entries()) {
    const v = f ? { x: f.items[i][0], y: -f.items[i][2] } : p
    dot(g, v, 0.091, '#ffffff')
    dot(g, v, 0.075, '#' + palette[p.color].toString(16).padStart(6, '0'))
  }
  if (!f)
    for (const a of c.actors) {
      g.setLineDash([0.06, 0.06])
      line(g, a, { x: a.ex, y: a.ey }, '#bd5849')
      g.setLineDash([])
      dot(g, { x: a.ex, y: a.ey }, 0.047, '#bd5849')
    }
  for (const a of f ? f.actors : c.actors) dot(g, a, a.r || 0.13, '#c3674f')
  if (f) {
    f.leg.slice(1).forEach((p, i) => line(g, f.leg[i], p, '#119480', 0.041))
    beams.forEach((d, i) => {
      const a = f.pose.a + (i * Math.PI) / 18
      dot(g, { x: f.pose.x + Math.cos(a) * d, y: f.pose.y + Math.sin(a) * d }, 0.028, '#5bc5ad')
    })
    dot(g, f.odo, 0.092, '#df8b25')
    dot(g, f.pose, 0.116, '#11887d')
    dot(g, f.p, 0.057, '#092e30')
    line(g, f.p, { x: f.p.x + 0.27 * Math.cos(f.p.a), y: f.p.y + 0.27 * Math.sin(f.p.a) }, '#092e30', 0.044)
  } else {
    dot(g, { x: 1.43, y: 1.57 }, 0.22, '#21484b')
    if (selected) {
      const b = selected.p
      g.strokeStyle = '#0667be'
      g.lineWidth = 0.032
      if (selected.k === 'furniture') g.strokeRect(b.x - 0.02, b.y - 0.02, b.w + 0.04, b.h + 0.04)
      else g.strokeRect(b.x - 0.15, b.y - 0.15, 0.3, 0.3)
    }
  }
  g.resetTransform()
  g.font = 'bold ' + 0.15 * k + 'px sans-serif'
  g.fillStyle = '#506562'
  rooms.forEach((t, i) => g.fillText(t, ((i % 2) * 4 + 1.06) * k, (i < 2 ? 4.66 : 1) * k))
}
export function editor(get, apply, overlay) {
  const board = $('board'),
    modal = $('editor')
  let c,
    sel,
    drag,
    placing = false
  const render = () => {
    map(board, c, null, sel)
    overlay?.(board, c)
  }
  const tools = ['方盒', '圆罐', '软包', '墙', '柜子', '桌子', '边几', '行人', '宠物', '观察点']
  for (const t of tools) $('tool').add(new Option(t, t))
  function choose(index = 0) {
    const all = elements(c)
    sel = all[index] || all[0]
    $('selection').replaceChildren(
      ...all.map(
        ({ k, i, p }, j) =>
          new Option(lists[k] + ' ' + (i + 1) + ' · ' + (p.name || p.type || p.color || '搜索位'), j),
      ),
    )
    $('selection').value = all.indexOf(sel)
    const { k, p } = sel
    const fields = {
      x: 'X / m',
      y: 'Y / m',
      ...({
        furniture: { w: '宽 / m', h: '深 / m', z: '高 / m' },
        items: {
          color: '色彩',
          w: '宽 / m',
          h: '高 / m',
          g: '质量 / g',
          base: '台面 / m',
          mat: '材质',
          round: '轮廓',
        },
        actors: { ex: '终点 X', ey: '终点 Y', start: '开始 / s', duration: '时长 / s' },
      }[k] || {}),
    }
    $('modelRow').hidden = !['items', 'furniture'].includes(k)
    $('fields').replaceChildren()
    for (const [key, label] of Object.entries(fields)) {
      const opts =
        key === 'color'
          ? Object.keys(palette)
          : key === 'mat'
            ? ['paper', 'soft', 'fragile', 'slick']
            : key === 'round'
              ? ['false', 'true']
              : null
      const el = document.createElement(opts ? 'select' : 'input'),
        l = document.createElement('label')
      l.textContent = label
      l.append(el)
      $('fields').append(l)
      if (opts)
        for (const val of opts)
          el.add(
            new Option(
              { paper: '纸质', soft: '柔软', fragile: '易碎', slick: '光滑', true: '圆罐', false: '方盒' }[
                val
              ] || val,
              val,
            ),
          )
      else {
        el.type = 'number'
        el.step = key === 'g' ? 1 : 0.01
      }
      el.value = p[key]
      el.onchange = () => {
        p[key] = opts ? (key === 'round' ? el.value === 'true' : el.value) : el.valueAsNumber
        render()
      }
    }
    render()
  }
  const select = (p) => choose(elements(c).findIndex((e) => e.p === p))
  function open(cfg) {
    c = structuredClone(cfg)
    placing = false
    say('place', '点击放置')
    say('editError', '')
    $('terrain').value = c.terrain
    choose()
    if (!modal.open) modal.showModal()
  }
  $('edit').onclick = () => open(get())
  $('close').onclick = () => modal.close()
  $('selection').onchange = (e) => choose(+e.target.value)
  $('terrain').onchange = (e) => (c.terrain = e.target.value)
  $('place').onclick = () => {
    placing = !placing
    say('place', placing ? '点地图添加' : '点击放置')
  }
  $('duplicate').onclick = () => {
    if (!['items', 'actors', 'furniture', 'points'].includes(sel.k)) return
    const b = structuredClone(sel.p)
    b.y += 0.26
    c[sel.k].push(b)
    select(b)
  }
  $('remove').onclick = () => {
    if (!['goals', 'temp'].includes(sel.k)) {
      c[sel.k].splice(sel.i, 1)
      choose()
    }
  }
  function pos(e) {
    const b = board.getBoundingClientRect()
    return {
      x: +(((e.clientX - b.left) * 8) / b.width).toFixed(3),
      y: +(((b.bottom - e.clientY) * 5.4) / b.height).toFixed(3),
    }
  }
  board.onpointerdown = (e) => {
    const a = pos(e)
    if (placing) {
      const t = $('tool').value
      let p
      if (t === '观察点') c.points.push((p = a))
      else if (['方盒', '圆罐', '软包'].includes(t))
        c.items.push(
          (p = cargo(t === '方盒' ? '蓝' : t === '圆罐' ? '绿' : '橙', a, {
            mat: t === '软包' ? 'soft' : 'paper',
          })),
        )
      else if (['行人', '宠物'].includes(t))
        c.actors.push(
          (p = { ...a, type: t, ex: a.x, ey: a.y < 3 ? a.y + 1.5 : a.y - 1.5, start: 3, duration: 4 }),
        )
      else
        c.furniture.push(
          (p = { ...a, name: t, w: t === '墙' ? 0.12 : 0.52, h: 0.65, z: t === '墙' ? 1.1 : 0.54 }),
        )
      select(p)
      placing = false
      say('place', '点击放置')
      return
    }
    const hit = elements(c)
      .reverse()
      .find(({ k, p }) =>
        k === 'furniture'
          ? a.x >= p.x && a.x <= p.x + p.w && a.y >= p.y && a.y <= p.y + p.h
          : dist(p, a) < 0.16,
      )
    if (hit) {
      select(hit.p)
      drag = { dx: hit.p.x - a.x, dy: hit.p.y - a.y }
      board.setPointerCapture(e.pointerId)
    }
  }
  board.onpointermove = (e) => {
    if (drag) {
      const a = pos(e)
      sel.p.x = +(a.x + drag.dx).toFixed(3)
      sel.p.y = +(a.y + drag.dy).toFixed(3)
      render()
    }
  }
  board.onlostpointercapture = () => {
    if (drag) {
      drag = null
      select(sel.p)
    }
  }
  $('model').onclick = () =>
    readFile(
      '.glb,.stl',
      async (f) => {
        sel.p.model = surface(await f.arrayBuffer())
        say('editError', '已导入 ' + sel.p.model.length / 9 + ' 个三角面')
      },
      'editError',
    )
  $('save').onclick = () => {
    try {
      exportFile('home35.json', validate(c))
    } catch (e) {
      say('editError', e.message)
    }
  }
  $('load').onclick = () =>
    readFile(
      '.json',
      async (f) => {
        const obj = validate(JSON.parse(await f.text()))
        for (const o of [...obj.furniture, ...obj.items]) if (o.model) normalized(o.model)
        open(obj)
      },
      'editError',
    )
  $('accept').onclick = () => {
    try {
      validate(c)
      apply(c)
      modal.close()
    } catch (e) {
      say('editError', e.message)
    }
  }
}
