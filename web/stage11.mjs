import * as T from './vendor/three.module.min.js'
import { makeRobot, poseRobot, add, box, group, cyl } from './model.mjs'
import { makeSoftware } from './software.mjs'
import { colours, zone } from './drive11.mjs'
function plane(scene, w, h, canvas, transparent = false) {
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const m = new T.MeshBasicMaterial({ map: tex, transparent, depthWrite: !transparent })
  const p = add(scene, new T.Mesh(new T.PlaneGeometry(w, h), m))
  p.rotation.x = -Math.PI / 2
  return p
}
function surface(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}
function plate(runs) {
  const g = surface(2400, 2000)
  g.translate(800, 1000)
  g.scale(400, 400)
  const { distance: d, slip } = runs[0].o
  function rect(color, x, y, w, h) {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  function text(s, x, y, size = 0.045, col = '#5e7986') {
    g.font = 'bold ' + Math.round(size * 400) + 'px Consolas, sans-serif'
    g.save()
    g.scale(0.0025, 0.0025)
    g.textAlign = 'center'
    g.fillStyle = col
    g.fillText(s, x * 400, y * 400)
    g.restore()
  }
  rect('#bcced5', -2, -2.5, 6, 5)
  rect('#e5edef', -0.38, -0.52, d + 0.76, 1.04)
  for (let i = -25; i <= 40; i++) {
    rect(i % 5 ? '#91afbd45' : '#65839065', i * 0.1, -2.5, 0.002, 5)
    rect(i % 5 ? '#91afbd45' : '#65839065', -2, i * 0.1, 6, 0.002)
  }
  for (const side of [-1, 1]) {
    rect('#fefefe', -0.38, side * 0.52, d + 0.76, 0.019)
    rect('#7797a7', -0.38, side * 0.55, d + 0.76, 0.005)
    for (let x = 0; x <= d + 0.001; x += 0.05) {
      const major = Math.round(x * 20) % 5 === 0
      rect('#466574', x, side * 0.52, 0.004, -side * (major ? 0.052 : 0.025))
      if (major) text(x.toFixed(2), x, side * 0.61 + 0.016)
    }
  }
  if (slip) {
    const x = d * zone[0],
      w = d * (zone[1] - zone[0])
    rect('#ffbd4d32', x, -0.46, w, 0.92)
    for (const side of [-1, 1])
      for (let i = 0; i < w - 0.035; i += 0.065) {
        g.save()
        g.translate(x + i + 0.015, side * 0.42)
        g.rotate(0.4)
        rect('#efa12f', -0.012, -0.032, 0.024, 0.064)
        g.restore()
      }
    text('SLIP   /   ' + slip + '%', x + w / 2, -0.315, 0.048, '#a96313')
  }
  rect('#194355', 0, -0.425, 0.018, 0.85)
  text('START', -0.17, -0.29, 0.058)
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 16; j++)
      rect((i + j) % 2 ? '#f9ffff' : '#2c4556', d + i * 0.05, -0.4 + j * 0.05, 0.05, 0.05)
  text('FINISH', d + 0.23, -0.29, 0.05)
  for (let i = 0; i < d; i += 0.1) rect('#445f70', i, -0.005, 0.062, 0.01)
  for (const { frames, mode, last } of runs) {
    g.beginPath()
    for (const f of frames) g.lineTo(f.x, -f.y)
    g.lineWidth = 0.03
    g.strokeStyle = '#fff'
    g.stroke()
    g.lineWidth = 0.018
    g.strokeStyle = colours[mode]
    g.stroke()
    g.beginPath()
    g.arc(last.x, -last.y, 0.036, 0, Math.PI * 2)
    g.fillStyle = colours[mode]
    g.fill()
    text('ABC'[mode], last.x, -last.y + 0.014, 0.04, 'white')
  }
  text('XL   /   11', -0.45, -0.91, 0.11)
  return g.canvas
}
export function stage(initial, onMode, forceCPU) {
  let canvas = initial,
    renderer,
    ground
  const scene = new T.Scene(),
    bot = makeRobot(scene)
  scene.background = new T.Color(0xbcced5)
  const camera = new T.PerspectiveCamera(37, 1, 0.025, 30)
  scene.add(new T.HemisphereLight(0xffffff, 0xd5e6ec, 1.92))
  add(scene, new T.DirectionalLight(0xfff8e9, 2.36), 3, 6, 4)
  const lab = group(scene)
  box(lab, 0x9bb2bc, 14, 0.08, 14, 1, -0.045, 0, 0)
  const wallStart = lab.children.length
  for (const sign of [-1, 1]) {
    box(lab, 0x506a7b, 6, 0.22, 0.06, 1, 0.11, sign * 2.22, 0)
    box(lab, 0x91b2c3, 6, 1.4, 0.04, 1, 0.91, sign * 2.22, 0)
    for (let i = 0; i < 12; i++) {
      box(lab, 0x6b8999, 0.025, 1.35, 0.063, -1.8 + i * 0.5, 0.9, sign * 2.22, 0)
      box(lab, 0xe5f7ff, 0.38, 0.052, 0.075, -1.55 + i * 0.5, 0.29, sign * 2.22)
    }
  }
  const shadow = surface(128, 128)
  const grad = shadow.createRadialGradient(64, 64, 10, 64, 64, 64)
  grad.addColorStop(0, '#132940b8')
  grad.addColorStop(0.58, '#18384655')
  grad.addColorStop(1, '#17344300')
  shadow.fillStyle = grad
  shadow.fillRect(0, 0, 128, 128)
  const contact = plane(scene, 0.94, 0.78, shadow.canvas, true)
  const posts = []
  for (let j = 0; j < 4; j++) {
    const post = group(scene)
    cyl(post, 0x263f50, 0.065, 0.025, 0, 0.015, 0)
    cyl(post, 0xff8930, 0.036, 0.15, 0, 0.1, 0)
    cyl(post, 0xfff4da, 0.037, 0.04, 0, 0.13, 0)
    cyl(post, 0x263f50, 0.039, 0.015, 0, 0.18, 0)
    posts.push(post)
  }
  let prev,
    refresh,
    view = 'orbit',
    angle = 0.84,
    lift = 0.52,
    dist = 2.08
  const cpu = () => {
    if (renderer?.software) return
    const fresh = canvas.cloneNode(false)
    canvas.replaceWith(fresh)
    canvas = fresh
    renderer = makeSoftware(canvas)
    onMode('软件 3D')
    refresh?.()
  }
  try {
    const gl =
      !forceCPU && canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true })
    if (!gl) cpu()
    else {
      renderer = new T.WebGLRenderer({
        canvas,
        context: gl,
        antialias: true,
        preserveDrawingBuffer: true,
      })
      renderer.debug.onShaderError = () => {
        throw Error('WebGL shader')
      }
      onMode('WebGL 2')
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault()
        cpu()
      })
    }
  } catch {
    cpu()
  }
  function render(runs, f) {
    if (prev !== runs) {
      prev = runs
      if (ground) {
        scene.remove(ground)
        ground.material.map.dispose()
        ground.material.dispose()
        ground.geometry.dispose()
      }
      if (runs.floor) {
        lab.children.slice(wallStart).forEach((o) => {
          o.visible = o.position.z < 0
        })
        ground = plane(scene, 6, 5, runs.floor())
        ground.position.set(1, 0, 0)
        posts.forEach((p, i) =>
          p.position.set(1 + (i < 2 ? -1 : 1) * runs.sx, 0, (i % 2 ? 1 : -1) * runs.sy),
        )
      } else {
        ground = plane(scene, 6, 5, plate(runs))
        ground.position.set(1, 0, 0)
        posts.forEach((m, i) =>
          m.position.set(i < 2 ? 0 : runs[0].o.distance, 0, i % 2 ? 0.81 : -0.81),
        )
      }
    }
    const dir = runs.floor ? 1 : runs[0].o.dir
    poseRobot(bot, {
      truth: { x: f.x, y: f.y, a: f.a + (dir < 0 ? Math.PI : 0) },
      physics: { roll: f.roll, base: { translation: () => ({ y: 0.15 }) } },
      pan: 0,
      tilt: 0,
      time: f.t,
      arms: [0, 1].map(() => ({ angle: 8, slide: 0, gap: 0.5 })),
    })
    contact.position.set(f.x, 0.002, -f.y)
    contact.rotation.y = f.a
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const ratio = renderer.software ? Math.min(1, 820 / w) : Math.min(window.devicePixelRatio, 1.55)
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (view === 'orbit') {
      const r = dist * Math.max(1, 1 / camera.aspect)
      camera.position.set(
        f.x + dir * r * Math.sin(angle) * Math.cos(lift),
        0.26 + r * Math.sin(lift),
        -f.y + dir * r * Math.cos(angle) * Math.cos(lift),
      )
      camera.lookAt(f.x, 0.25, -f.y)
    } else if (runs.floor) {
      const r = Math.max(2.8, runs.sy * 3.06, ((runs.sx + 0.08) * 3.4) / camera.aspect)
      if (view === 'top') camera.position.set(1, r, 0.001)
      else camera.position.set(1 + r * 0.17, r * 0.72, r * 0.71)
      camera.lookAt(1, 0, 0.03)
    } else {
      const d = runs[0].o.distance,
        x = d / 2
      const lateral = runs.flatMap((r) => r.frames.map((s) => -s.y))
      const lo = Math.min(-0.85, ...lateral),
        hi = Math.max(0.85, ...lateral)
      const center = (lo + hi) / 2 + 0.1
      const r = Math.max(4.1, (hi - lo + 1.04) * 1.62, ((d + 1.6) * 1.62) / camera.aspect)
      if (view === 'top') camera.position.set(x, r, center + 0.001)
      else camera.position.set(x + 0.22 * r, 0.69 * r, center + 0.78 * r)
      camera.lookAt(x, 0, center)
    }
    refresh = () => render(runs, f)
    try {
      renderer.render(scene, camera)
    } catch (e) {
      if (renderer.software) throw e
      cpu()
    }
  }
  const host = initial.parentElement || canvas.parentElement
  let drag
  host.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas || view !== 'orbit') return
    drag = [e.clientX, e.clientY, angle, lift]
    host.setPointerCapture(e.pointerId)
  })
  host.addEventListener('pointermove', (e) => {
    if (!drag) return
    angle = drag[2] - (e.clientX - drag[0]) * 0.008
    lift = Math.min(1.43, Math.max(0.12, drag[3] + (e.clientY - drag[1]) * 0.007))
    refresh?.()
  })
  host.addEventListener('lostpointercapture', () => {
    drag = null
  })
  host.addEventListener(
    'wheel',
    (e) => {
      if (view !== 'orbit' || e.target !== canvas) return
      e.preventDefault()
      dist = Math.max(1.25, Math.min(4, dist + e.deltaY * 0.001))
      refresh?.()
    },
    { passive: false },
  )
  new ResizeObserver(() => refresh?.()).observe(host)
  return {
    render,
    change(k) {
      view = k
      angle = 0.84
      lift = 0.52
      dist = 2.08
      refresh?.()
    },
  }
}
