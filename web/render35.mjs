import * as T from './vendor/three.module.min.js'
import { make30 } from './bridge30.mjs'
import { makeSoftware } from './software.mjs'
import { mesh } from './sense34.mjs'
import { modelMesh } from './mesh35.mjs'
import { palette } from './sight33.mjs'
import { dist } from './sim.mjs'
const green = 0x008576,
  oak = 0xbd885c,
  sand = 0xffedcd,
  slate = 0x314958
function dispose(group) {
  group.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
  group.clear()
}
function ring(group, p, color, r = 0.138) {
  const m = new T.Mesh(
    new T.RingGeometry(r * 0.78, r, 36),
    new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.set(p.x, 0.011, -p.y)
  group.add(m)
  return m
}
function roomPiece(g, b) {
  const x = b.x + b.w / 2,
    z = -b.y - b.h / 2,
    w = b.w,
    d = b.h,
    h = b.z
  const put = (c, y, sx, sy, sz, dx = 0, dz = 0) => mesh(g, x + dx, y, z + dz, sx, sy, sz, c)
  if (b.model) {
    const m = modelMesh(b.model, oak)
    m.position.set(x, h / 2, z)
    m.scale.set(w, h, d)
    g.add(m)
    return
  }
  if (b.name === '墙') {
    const a = Math.min(0.43, h)
    put(0xe6ece2, a / 2, w, a, d)
    put(0x758d8b, a + 0.008, w, 0.016, d)
    return
  }
  if (b.name === '电视柜') {
    put(0xb98d61, h * 0.42, w, h * 0.84, d)
    put(0xffe4b6, h * 0.85, w, 0.034, d)
    put(0x33484c, h + 0.22, w * 0.82, 0.48, 0.047, 0, -0.055)
    put(0x1b313b, h + 0.226, w * 0.79, 0.412, 0.01, 0, -0.082)
  } else if (b.name === '冰箱') {
    put(0x93aaa8, 0.49, w, 0.98, d)
    put(0xe3ebe3, 0.28, 0.024, 0.51, d * 0.95, -w * 0.51)
    put(0xe3ebe3, 0.761, 0.024, 0.416, d * 0.95, -w * 0.51)
    put(0x415c61, 0.47, 0.026, 0.045, d * 0.47, -w * 0.55)
  } else if (b.name === '书架') {
    put(0x9e734d, 0.42, w, 0.84, d)
    for (let i = 0; i < 9; i++)
      put(
        [0x698d80, 0xf1ddbd, 0xb3654a, 0x536f7d][i % 4],
        0.91,
        0.25,
        0.15,
        0.082,
        -0.04,
        d * 0.13 + 0.09 * i - 0.1,
      )
  } else if (b.name === '沙发') {
    put(0x366f71, 0.155, w, 0.27, d)
    put(0x477779, 0.38, 0.14, 0.48, d, -w / 2 + 0.07)
    for (let i = -1; i <= 1; i++) put(0x80b1a9, 0.325, w * 0.69, 0.085, d * 0.297, 0.06, d * 0.302 * i)
    for (const sign of [-1, 1])
      put(0xe9a85b, 0.447, 0.186, 0.154, 0.24, -0.028, 0.47 * sign).rotation.z = 0.18
  } else if (b.name === '床') {
    put(oak, 0.12, w, 0.23, d)
    put(0xfff7df, 0.285, w, 0.13, d)
    put(0x99b2b7, 0.366, w, 0.069, d * 0.62, 0, d * 0.15)
    put(0xf2e3cc, 0.415, w * 0.74, 0.12, d * 0.19, 0, -d * 0.345)
  } else if (/桌|几/.test(b.name)) {
    put(oak, h - 0.036, w, 0.072, d)
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        put(slate, h / 2, 0.044, Math.max(0.02, h - 0.06), 0.044, w * 0.39 * i, d * 0.36 * j)
    if (b.name === '书桌') {
      put(slate, h + 0.013, 0.44, 0.022, 0.23)
      put(0x28414d, h + 0.146, 0.45, 0.262, 0.024, 0, -0.12)
      put(0x7cb9b3, h + 0.15, 0.414, 0.218, 0.025, 0, -0.117)
    }
  } else {
    put(b.name === '临时门' ? 0xc75a40 : oak, h / 2, w, h, d)
    put(sand, h - 0.012, w + 0.003, 0.025, d + 0.003)
    if (w > 0.55)
      for (const dx of [-0.23, 0.23]) put(0xd7ad83, h * 0.5, w * 0.438, h * 0.73, 0.014, dx * w, d / 2)
  }
}
function visitor(scene, pet) {
  const g = new T.Group()
  scene.add(g)
  if (pet) {
    mesh(g, 0, 0.15, 0, 0.27, 0.17, 0.15, 0xca8a47)
    mesh(g, 0.13, 0.25, 0, 0.13, 0.14, 0.14, 0x814925)
    for (const k of [-1, 1]) mesh(g, 0.115, 0.34, 0.047 * k, 0.05, 0.066, 0.04, 0x814925)
  } else {
    mesh(g, 0, 0.79, 0, 0.32, 0.53, 0.28, 0xd26949, true)
    mesh(g, 0, 1.18, 0, 0.23, 0.25, 0.23, 0xe9b68a, true)
    mesh(g, 0, 1.28, 0, 0.242, 0.09, 0.242, slate, true)
  }
  const legs = [-1, 1].map((i) =>
    mesh(
      g,
      0,
      pet ? 0.06 : 0.28,
      i * (pet ? 0.044 : 0.083),
      pet ? 0.06 : 0.103,
      pet ? 0.12 : 0.56,
      pet ? 0.045 : 0.102,
      slate,
    ),
  )
  return { g, legs }
}
export function viewer(canvas, backend, request, charging = null, dress = null) {
  const s = new T.Scene(),
    cam = new T.PerspectiveCamera(40, 1, 0.014, 48)
  s.background = new T.Color(0xdae5e3)
  const gl =
    !new URLSearchParams(location.search).has('cpu') && canvas.getContext('webgl2', { antialias: true })
  const engine = gl ? new T.WebGLRenderer({ canvas, context: gl, antialias: true }) : makeSoftware(canvas)
  const software = !!engine.software
  backend.textContent = software ? 'CPU · 软件三维' : 'WebGL 2'
  const w = software ? 848 : 1400,
    h = Math.round(w * 0.58)
  engine.setSize(w, h, false)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  s.add(new T.HemisphereLight(0xfffdfa, 0xdfddd0, 1.85))
  const sun = new T.DirectionalLight(0xfff1da, 2.08)
  sun.position.set(2, 6, 3)
  s.add(sun)
  const bot = make30(s),
    area = new T.Group(),
    dots = new T.Group()
  s.add(area, dots)
  const shadow = mesh(s, 0, 0.01, 0, 0.59, 0.009, 0.59, 0x9c9f89, true)
  let last,
    plug,
    probes,
    tray,
    items,
    people,
    door,
    angle = 0.36,
    elev = 1.02,
    zoom = 1,
    drag,
    view = charging ? '自动' : '全屋',
    seen
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, angle, elev]
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.onpointermove = (e) => {
    if (drag) {
      angle = drag[2] - (e.clientX - drag[0]) * 0.009
      elev = Math.max(0.12, Math.min(1.57, drag[3] + (e.clientY - drag[1]) * 0.008))
      request()
    }
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom = Math.max(0.32, Math.min(1.9, zoom * Math.exp(e.deltaY * 0.00074)))
    request()
  }
  function build(cfg) {
    dispose(area)
    door = null
    if (charging) {
      plug = charging(area, cfg.energy)
      probes = [-1, 1].map(() => mesh(area, 0, 0.127, 0, 0.19, 0.028, 0.032, 0xe9aa60))
    }
    mesh(area, 4, -0.11, -2.7, 8.1, 0.2, 5.5, slate)
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 4 + 2,
        z = i < 2 ? -1.35 : -4.05
      mesh(area, x, -0.011, z, 3.995, 0.02, 2.696, [0xeed4ae, 0xeee5ce, 0xe8d6c4, 0xc4d7cd][i])
      for (let j = 1; j < 9; j++) mesh(area, x, 0.0005, z - 1.35 + 0.3 * j, 3.99, 0.001, 0.004, 0xc0ac94)
    }
    for (const b of cfg.furniture) roomPiece(area, b)
    for (const t of cfg.items)
      if (t.base)
        roomPiece(area, { name: '台', x: t.x - 0.088, y: t.y - 0.088, w: 0.176, h: 0.176, z: t.base })
    if (cfg.surprise) {
      door = new T.Group()
      area.add(door)
      roomPiece(door, cfg.surprise)
    }
    for (const i of new Set(cfg.orders.map((o) => o.to))) {
      ring(area, cfg.goals[i], green, 0.19)
      if (cfg.orders.some((o) => o.to === i && o.arm === '双臂'))
        ring(area, { x: cfg.goals[i].x, y: cfg.goals[i].y - 0.436 }, green)
    }
    ring(area, cfg.temp, 0xe18e37)
    tray = cfg.tray ? mesh(area, 0, 0, 0, 0.136, 0.012, 0.34, 0xa87344) : null
    items = cfg.items.map((t) => {
      if (t.model) {
        const m = modelMesh(t.model, palette[t.color])
        m.scale.set(t.w, t.h, t.w)
        area.add(m)
        return m
      }
      return mesh(area, 0, 0, 0, t.w, t.h, t.w, palette[t.color], t.round)
    })
    people = cfg.actors.map(() => [visitor(area, false), visitor(area, true)])
    dress?.(area, cfg, people)
  }
  function draw(cfg, f) {
    if (last !== cfg) {
      last = cfg
      build(cfg)
    }
    if (door) door.visible = f.door
    if (tray && f.deck) {
      tray.position.fromArray(f.deck)
      tray.quaternion.fromArray(f.deck, 3)
    }
    items.forEach((m, i) => {
      const a = f.items[i]
      m.position.fromArray(a)
      m.quaternion.fromArray(a, 3)
    })
    people.forEach((set, i) =>
      set.forEach(({ g, legs }, k) => {
        const a = f.actors[i]
        g.visible = !!a && k === +(a.type === '宠物')
        if (!g.visible) return
        g.position.set(a.x, 0, -a.y)
        legs.forEach((l, j) => (l.rotation.z = 0.37 * Math.sin(f.time * 8 + j * Math.PI)))
      }),
    )
    const p = f.p
    if (plug) {
      plug.lamp.material.color.setHex(
        f.energy.on ? 0x32ed9a : f.energy.stage === '锁停' ? 0xff5643 : 0x169880,
      )
      probes.forEach((m, i) => {
        const side = (2 * i - 1) * 0.094
        m.visible = !!f.energy.mark || f.energy.atPlug
        m.position.set(
          p.x + 0.331 * Math.cos(p.a) - side * Math.sin(p.a),
          0.127,
          -p.y - 0.331 * Math.sin(p.a) - side * Math.cos(p.a),
        )
        m.rotation.y = p.a
      })
    }
    if (seen !== f.leg) {
      seen = f.leg
      dispose(dots)
      for (let i = 1; i < seen.length; i++) {
        const a = seen[i - 1],
          b = seen[i],
          n = Math.ceil(dist(a, b) / 0.15)
        for (let k = 0; k < n; k++)
          mesh(
            dots,
            a.x + ((b.x - a.x) * k) / n,
            0.009,
            -a.y - ((b.y - a.y) * k) / n,
            0.046,
            0.008,
            0.046,
            green,
            true,
          )
      }
    }
    shadow.position.set(p.x, 0.005, -p.y)
    bot.pose({
      ...f,
      truth: p,
      physics: { base: { translation: () => ({ y: 0.15 }) }, roll: f.roll },
      ui28: { state: f.load ? 'carry' : f.step === 6 ? 'happy' : f.step < 0 ? 'idle' : 'search' },
    })
    const close =
      view === '对接' ||
      (view === '自动' &&
        (f.energy.atPlug || ['识别', '精对准', '验触', '重试', '离桩', '断开'].includes(f.energy.stage)))
    const all = (view === '自动' && !close) || view === '全屋' || view === '俯视',
      near = view === '夹爪',
      side = f.arm ? -0.218 : 0.218
    const target = close
      ? new T.Vector3(plug.root.position.x + 0.44, 0.3, plug.root.position.z)
      : all
        ? new T.Vector3(4, 0.033, -2.7)
        : near
          ? new T.Vector3(
              p.x + 0.35 * Math.cos(p.a) - side * Math.sin(p.a),
              0.19,
              -p.y - 0.35 * Math.sin(p.a) - side * Math.cos(p.a),
            )
          : new T.Vector3(p.x, 0.26, -p.y)
    const az = close ? angle - 0.08 + (cfg.energy?.mount?.a ?? 0) : angle,
      el = close ? Math.max(0.09, elev - 0.68) : elev
    const d = (close ? 1.78 : all ? (dress ? 11.55 : 12.04) : near ? 1.07 : 2.37) * zoom
    cam.position
      .set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
      .multiplyScalar(d)
      .add(target)
    cam.lookAt(target)
    engine.render(s, cam)
  }
  return {
    draw,
    software,
    view(v) {
      view = v
      zoom = 1
      angle = v === '俯视' ? 0 : ['自动', '全屋', '对接'].includes(v) ? 0.36 : 0.95
      elev = v === '俯视' ? 1.57 : ['自动', '全屋', '对接'].includes(v) ? 1.02 : 0.53
      request()
    },
  }
}
