import * as T from './vendor/three.module.min.js'
import { group, add, box, cyl, makeRobot, poseRobot } from './model.mjs'
import { plant, shadow } from './room.mjs'
import { makeSoftware } from './software.mjs'
import { homePlan, rooms } from './house13.mjs'
const ink = 0x334957,
  white = 0xf9f6e9,
  oak = 0xbc8658,
  teal = 0x158a81
function apartment(scene) {
  const s = group(scene)
  box(s, ink, 8.23, 0.16, 5.63, 4, -0.1, -2.7, 0.045)
  const g = document.createElement('canvas')
  g.width = 1600
  g.height = 1080
  const ctx = g.getContext('2d')
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      ctx.save()
      ctx.translate(i * 800, j * 540)
      const tile = i === 1 && j === 1
      ctx.fillStyle = ['#e8d6bc', '#ebddcd', '#f2e4d2', '#dce9e5'][i + j * 2]
      ctx.fillRect(0, 0, 800, 540)
      ctx.strokeStyle = tile ? '#b9ceca' : '#b38f653e'
      for (let k = 0; k < 540; k += tile ? 90 : 36) {
        ctx.strokeRect(0, k, 800, tile ? 90 : 36)
        for (let a = tile ? 0 : (k * 3) % 225; a < 800; a += tile ? 90 : 225)
          ctx.strokeRect(a, k, 0, tile ? 90 : 36)
      }
      ctx.restore()
    }
  const texture = new T.CanvasTexture(g)
  texture.colorSpace = T.SRGBColorSpace
  const floor = add(
    s,
    new T.Mesh(new T.PlaneGeometry(8, 5.4), new T.MeshBasicMaterial({ map: texture })),
    4,
    0,
    -2.7,
  )
  floor.rotation.x = -Math.PI / 2
  for (const [x, y, w, d, h] of [
    [4, -5.44, 8.1, 0.1, 0.78],
    [4, 0.04, 8.1, 0.1, 0.14],
    [-0.04, -2.7, 0.1, 5.4, 0.35],
    [8.04, -2.7, 0.1, 5.4, 0.35],
  ]) {
    box(s, 0x91a5ab, w, h, d, x, h / 2, y)
    box(s, white, w + 0.01, 0.035, d + 0.01, x, h, y)
  }
  for (const x of [1.2, 3.4, 5.2, 7.1]) {
    box(s, 0xceeef5, 1.23, 0.41, 0.05, x, 0.49, -5.369)
    box(s, white, 0.034, 0.41, 0.06, x, 0.49, -5.36)
    box(s, white, 1.29, 0.05, 0.12, x, 0.27, -5.33)
  }
  for (const b of homePlan) {
    const { w, h: d, name } = b,
      p = group(s, b.x + w / 2, 0, -b.y - d / 2)
    if (name === '墙') {
      box(p, 0x778f9b, w, 0.38, d, 0, 0.19, 0)
      box(p, 0xf8fcf7, w + 0.015, 0.05, d + 0.015, 0, 0.405, 0)
      continue
    }
    shadow(p, w + 0.37, d + 0.39)
    if (name === '沙发') {
      box(p, 0x2a676d, w, 0.32, d, 0, 0.19, 0, 0.052)
      box(p, 0x38737c, 0.16, 0.53, d, -0.21, 0.35, 0, 0.05)
      for (const k of [-1, 0, 1]) box(p, 0x5e9b9a, 0.44, 0.15, 0.48, 0.06, 0.39, k * 0.51, 0.045)
      for (const k of [-1, 1]) {
        box(p, 0x418187, w, 0.31, 0.107, 0, 0.39, k * 0.76, 0.045)
        box(p, k < 0 ? 0xf6ac50 : white, 0.17, 0.27, 0.3, -0.065, 0.54, k * 0.53, 0.05).rotation.z =
          0.26
      }
    } else if (name === '床') {
      box(p, oak, w, 0.28, d, 0, 0.18, 0)
      box(p, white, w, 0.13, d, 0, 0.36, 0, 0.05)
      box(p, 0x749cc0, w + 0.01, 0.14, d * 0.65, 0, 0.415, 0.26, 0.038)
      box(p, white, 0.65, 0.115, 0.32, 0, 0.48, -0.64, 0.05)
      box(p, 0xeeb665, w + 0.025, 0.035, 0.24, 0, 0.496, 0.61, 0.01)
    } else if (name === '书架') {
      box(p, oak, 0.08, 0.94, d, 0.24, 0.47, 0)
      for (let i = 0; i < 4; i++) {
        box(p, oak, w, 0.04, d, 0, 0.02 + 0.3 * i, 0)
        if (i < 3)
          for (let j = 0; j < 11; j++)
            box(
              p,
              [0x21737e, 0xc46339, white, 0xdfb15a, ink][(i + j) % 5],
              0.37,
              0.16 + 0.043 * (j % 3),
              0.12,
              0,
              0.13 + 0.3 * i,
              -0.9 + 0.17 * j,
            )
      }
    } else {
      const height = ['冰箱', '衣柜'].includes(name) ? 0.88 : 0.5
      box(p, name === '冰箱' ? 0xb8c8cc : 0xe4bd90, w, height, d, 0, height / 2, 0, 0.026)
      box(p, name === '橱柜' ? white : oak, w + 0.015, 0.047, d + 0.02, 0, height, 0)
      for (let i = 1; i < w / 0.46; i++)
        box(p, oak, 0.014, height - 0.03, d + 0.008, -w / 2 + i * 0.46, height * 0.5, 0)
      if (name === '橱柜') {
        box(p, ink, 0.78, 0.025, 0.36, -0.63, height + 0.035, 0)
        for (const x of [-0.81, -0.45]) cyl(p, 0x8199a3, 0.129, 0.02, x, height + 0.06, 0)
        box(p, 0x93b1bc, 0.46, 0.02, 0.3, 0.66, height + 0.05, 0)
      }
      if (name === '书桌' || name === '电视柜') {
        box(p, ink, w * 0.66, 0.47, 0.06, 0, 0.8, 0)
        box(p, 0x43819a, w * 0.6, 0.4, 0.063, 0, 0.8, 0)
        if (name === '书桌') box(p, white, 0.47, 0.04, 0.15, 0, 0.56, 0.16)
      }
      if (name === '矮柜' || name === '书桌') plant(p, w * 0.31, height + 0.026, 0, 0.91)
    }
  }
  for (const [name, q] of Object.entries(rooms)) {
    const c = document.createElement('canvas')
    c.width = 384
    c.height = 112
    const t = c.getContext('2d')
    t.fillStyle = '#385361'
    t.font = 'bold 72px Microsoft YaHei'
    t.textAlign = 'center'
    t.fillText(name, 192, 84)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    const obj = add(
      s,
      new T.Mesh(
        new T.PlaneGeometry(1.28, 0.38),
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      ),
      q.x,
      0.009,
      -q.y + (q.y > 2.7 ? 0.56 : -0.58),
    )
    obj.rotation.x = -Math.PI / 2
  }
}
function pedestrian(scene) {
  const g = group(scene),
    legs = [],
    arms = []
  shadow(g, 0.7, 0.67)
  for (const side of [-1, 1]) {
    const leg = group(g, 0.095 * side, 0.84, 0)
    box(leg, ink, 0.154, 0.73, 0.159, 0, -0.37, 0, 0.045)
    box(leg, 0x1c2d37, 0.163, 0.095, 0.262, 0, -0.78, 0.04, 0.032)
    legs.push(leg)
    const arm = group(g, side * 0.227, 1.31, 0)
    box(arm, 0xe2733b, 0.118, 0.48, 0.154, 0, -0.2, 0, 0.045)
    cyl(arm, 0xd79972, 0.057, 0.125, 0, -0.48, 0)
    arms.push(arm)
  }
  box(g, 0xe67338, 0.39, 0.58, 0.29, 0, 1.105, 0, 0.09)
  cyl(g, 0xd79972, 0.115, 0.255, 0, 1.51, 0)
  cyl(g, 0x402f28, 0.139, 0.13, 0, 1.61, -0.012)
  box(g, 0x284659, 0.28, 0.36, 0.15, 0, 1.165, -0.16, 0.05)
  return (a) => {
    g.visible = !!a
    if (!a) return
    g.position.set(a.x, 0, -a.y)
    g.rotation.y = a.sign > 0 ? Math.PI : 0
    const v = a.walking ? 0.23 * Math.sin(a.age * 6) : 0
    legs[0].rotation.x = arms[1].rotation.x = v
    legs[1].rotation.x = arms[0].rotation.x = -v
  }
}
export function scene13(initial, mode, forceCPU, decorate, geometry = null) {
  const s = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 3, -3, 0.02, 50)
  s.background = new T.Color(0xd5e5e9)
  s.add(new T.HemisphereLight(0xffffff, 0xd5e6ec, 1.92))
  add(s, new T.DirectionalLight(0xfff8e9, 2.36), 3, 6, 4)
  apartment(s)
  const sync = decorate?.(s)
  const bot = geometry?.make23 ? geometry.make23(s) : geometry?.make22 ? geometry.make22(s) : geometry?.make21 ? geometry.make21(s) : geometry?.make20 ? geometry.make20(s) : makeRobot(s, geometry),
    person = pedestrian(s),
    shade = group(s)
  shadow(shade, 0.89, 0.78)
  const path = Array.from({ length: 32 }, () => box(s, teal, 1, 0.018, 0.064, 0, 0, 0, 0))
  const goal = cyl(s, 0xff8d20, 0.135, 0.027, 0, 0, 0)
  cyl(goal, white, 0.075, 0.028, 0, 0.014, 0)
  let canvas = initial,
    renderer,
    view = 'wide'
  function cpu() {
    const fresh = canvas.cloneNode(false)
    canvas.replaceWith(fresh)
    canvas = fresh
    renderer = makeSoftware(fresh)
    mode('软件 3D')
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
        throw Error('shader')
      }
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault()
        cpu()
      })
      mode('WebGL 2')
    }
  } catch {
    cpu()
  }
  function render(h) {
    const r = h.r,
      p = r.truth
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const factor = renderer.software
      ? Math.min(1.25, 910 / width)
      : Math.min(devicePixelRatio, 1.55)
    const w = Math.round(width * factor),
      d = Math.round(height * factor)
    if (canvas.width !== w || canvas.height !== d) renderer.setSize(w, d, false)
    sync?.(h)
    const detail = view === 'grip' || (view === 'auto' && h.job?.detail)
    const top = view === 'top',
      near = view === 'near'
    const span = detail
      ? Math.max(1.14, (1.46 * height) / width)
      : near
        ? Math.max(2.1, (3.25 * height) / width)
        : Math.max(top ? 6.12 : 6.63, ((top ? 8.75 : 9.45) * height) / width)
    cam.left = -(cam.right = (span * width) / height / 2)
    cam.top = -(cam.bottom = -span / 2)
    const x = near ? p.x : 4,
      z = near ? -p.y : -2.7
    cam.position.set(
      x + (top ? 0 : near ? 5 : 1.6),
      top ? 13 : near ? 6 : 10,
      z + (top ? 0.01 : near ? 6 : 7.4),
    )
    cam.lookAt(x, near ? 0.27 : 0.18, z)
    if (detail) {
      const side = h.job.arm ? -1 : 1,
        u = Math.cos(p.a),
        v = Math.sin(p.a)
      const x = p.x + 0.19 * u - 0.12 * side * v,
        z = -p.y - 0.19 * v - 0.12 * side * u
      cam.position.set(x + 2.8 * u - 4 * side * v, 5, z - 2.8 * v - 4 * side * u)
      cam.lookAt(x, 0.26, z)
    }
    cam.updateProjectionMatrix()
    if (bot.pose) bot.pose(r)
    else poseRobot(bot, r)
    shade.position.set(p.x, 0, -p.y)
    person(h.actor)
    goal.visible = !!h.destination && !r.slam.lost && (!h.job || !!r.run)
    goal.position.set(r.goal.x, 0.03, -r.goal.y)
    path.forEach((m, i) => {
      const a = i ? r.path[i] : r.p,
        b = r.path[i + 1]
      m.visible = !!(a && b && goal.visible)
      if (!m.visible) return
      m.position.set((a.x + b.x) / 2, 0.022, -(a.y + b.y) / 2)
      m.rotation.y = Math.atan2(b.y - a.y, b.x - a.x)
      m.scale.x = Math.hypot(b.x - a.x, b.y - a.y)
    })
    try {
      renderer.render(s, cam)
    } catch (e) {
      if (renderer.software) throw e
      cpu()
      render(h)
    }
  }
  return { render, view: (v) => (view = v) }
}
