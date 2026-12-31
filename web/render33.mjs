import * as T from './vendor/three.module.min.js'
import { make30 } from './bridge30.mjs'
import { makeSoftware } from './software.mjs'
import { box } from './model.mjs'
import { X, Y } from './flat33.mjs'
import { plant } from './room.mjs'
export function view33(canvas, backend, redraw) {
  const s = new T.Scene(),
    cam = new T.PerspectiveCamera(38, 920 / 548, 0.014, 16)
  s.background = new T.Color(0xe5efe9)
  let renderer
  if (!new URLSearchParams(location.search).has('cpu')) {
    const gl = canvas.getContext('webgl2', { antialias: true })
    if (gl) renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  }
  renderer ??= makeSoftware(canvas)
  backend.textContent = renderer.software ? '软件 3D' : 'WebGL 2'
  renderer.setSize(920, 548, false)
  s.add(new T.HemisphereLight(0xffffff, 0xe0dbce, 1.95))
  const sun = new T.DirectionalLight(0xfff5e7, 2.2)
  sun.position.set(-2, 4, 2)
  s.add(sun)
  const bot = make30(s),
    room = new T.Group()
  room.position.set(X, 0, -Y - 0.49)
  s.add(room)
  const oak = 0xb78355,
    sea = 0x367571,
    ivory = 0xf6eee1
  for (const x of [-0.92, -0.42, 0.08]) box(room, 0xbde0e5, 0.46, 0.59, 0.025, x, 0.83, -1.438)
  for (let i = 0; i <= 3; i++) box(room, ivory, 0.038, 0.68, 0.05, -1.17 + i * 0.5, 0.83, -1.41)
  for (const y of [0.49, 1.17]) box(room, ivory, 1.54, 0.05, 0.07, -0.42, y, -1.41)
  box(room, oak, 1.65, 0.05, 0.16, -0.42, 0.48, -1.37)
  box(room, sea, 1.55, 0.24, 0.34, -0.43, 0.16, -1.195, 0.055)
  box(room, 0x598c85, 1.55, 0.32, 0.14, -0.43, 0.35, -1.31, 0.044)
  for (let i = -1; i <= 1; i++) box(room, 0x8db4a4, 0.49, 0.084, 0.31, -0.43 + i * 0.496, 0.3, -1.135, 0.036)
  for (const i of [-1, 1])
    box(room, 0xe4ab61, 0.25, 0.24, 0.11, -0.43 + i * 0.56, 0.425, -1.17, 0.043).rotation.z = i * 0.18
  plant(room, 0.74, 0, -0.99, 0.93)
  for (const z of [-0.78, 0.03, 0.84]) {
    box(room, oak, 0.23, 0.48, 0.79, 1.32, 0.24, z + 0.49)
    box(room, ivory, 0.248, 0.034, 0.8, 1.32, 0.485, z + 0.49)
    for (const sign of [-1, 1]) box(room, 0xe8ceac, 0.017, 0.43, 0.376, 1.2, 0.24, z + 0.49 + sign * 0.194)
  }
  const matShadow = new T.Mesh(
    new T.CircleGeometry(1, 32),
    new T.MeshBasicMaterial({
      color: renderer.software ? 0xc2a98a : 0x524738,
      transparent: true,
      opacity: 0.17,
    }),
  )
  matShadow.rotation.x = -Math.PI / 2
  matShadow.scale.set(0.39, 0.32, 1)
  s.add(matShadow)
  let old,
    turn = 0.45,
    pitch = 0.58,
    zoom = 1,
    near = false,
    drag
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, turn, pitch]
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.onpointermove = (e) => {
    if (!drag) return
    turn = drag[2] - (e.clientX - drag[0]) * 0.008
    pitch = Math.max(0.14, Math.min(1.48, drag[3] + (e.clientY - drag[1]) * 0.008))
    redraw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom = Math.max(0.45, Math.min(1.65, zoom * Math.exp(e.deltaY * 0.00072)))
    redraw()
  }
  function render(r) {
    if (old !== r) {
      if (old) s.remove(old.scene)
      old = r
      s.add(r.scene)
    }
    r.sync()
    r.ui28 = {
      state:
        r.result === 'ok'
          ? 'happy'
          : r.result === 'stop'
            ? 'alert'
            : r.lifting
              ? 'carry'
              : r.task
                ? 'search'
                : 'idle',
    }
    if (r.hand) {
      r.grip30 = []
      r.grip30[r.arm] = r.hand.sample()
    }
    bot.pose(r)
    const p = r.p
    matShadow.position.set(p.x, 0.001, -p.y)
    matShadow.rotation.z = p.a
    const pos = r.physics.jaws[r.arm || 0].map((j) => j.body.translation())
    const focus = near
      ? new T.Vector3((pos[0].x + pos[1].x) / 2, pos[0].y, (pos[0].z + pos[1].z) / 2)
      : new T.Vector3((X + p.x) * 0.5, 0.215, -(Y + p.y) * 0.5)
    const d = zoom * (near ? 0.62 : 1.86)
    cam.position
      .set(d * Math.sin(turn) * Math.cos(pitch), d * Math.sin(pitch), d * Math.cos(turn) * Math.cos(pitch))
      .add(focus)
    cam.lookAt(focus)
    renderer.render(s, cam)
  }
  return {
    render,
    change(close) {
      near = close
      turn = near ? 0.68 : 0.45
      zoom = 1
      pitch = near ? 0.36 : 0.58
      redraw()
    },
  }
}
