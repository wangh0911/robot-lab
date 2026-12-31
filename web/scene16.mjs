import * as T from './vendor/three.module.min.js'
import { makeSoftware } from './software.mjs'
import { box, makeRobot, poseRobot, group, cyl } from './model.mjs'
import { mech as m, armPoint } from './spec15.mjs'
import { rad, clamp } from './power16.mjs'
export function stand(canvas, changed, revision = null) {
  const s = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 60)
  s.background = new T.Color(0xd5e5e9)
  s.add(new T.HemisphereLight(0xffffff, 0xd5ecff, 1.97))
  const light = new T.DirectionalLight(0xfff7e9, 2.2)
  light.position.set(-2, 4, 4)
  s.add(light)
  let render
  try {
    const gl =
      !new URLSearchParams(location.search).has('cpu') &&
      canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true })
    if (!gl) throw Error()
    render = new T.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      preserveDrawingBuffer: true,
    })
  } catch {
    render = makeSoftware(canvas)
  }
  const base = group(s),
    bot = makeRobot(base, revision),
    road = group(base)
  const cup = cyl(bot.root, 0xe45531, 0.038, 0.116, 0, 0, 0),
    parcel = box(bot.root, 0x295bd5, 0.068, 0.048, 0.104, 0, 0, 0, 0.005)
  const shadow = group(base)
  for (const sign of [-1, 1]) box(shadow, 0x526871, 0.104, 0.002, 0.318, sign * 0.19, 0, 0, 0)
  let angle = 1.13,
    el = 0.36,
    scale = 1,
    view = 'track',
    last,
    key
  const orient = () => {
    view = 'track'
    angle = 1.13
    el = 0.33
    scale = 1
    changed()
  }
  canvas.onpointerdown = (e) => {
    last = [e.clientX, e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!last) return
    angle -= (e.clientX - last[0]) * 0.009
    el = clamp(el + (e.clientY - last[1]) * 0.008, 0.1, 1.56)
    last = [e.clientX, e.clientY]
    changed()
  }
  canvas.onlostpointercapture = () => (last = null)
  canvas.onwheel = (e) => {
    e.preventDefault()
    scale = clamp(scale * Math.exp(-e.deltaY * 0.001), 0.5, 2.5)
    changed()
  }
  const soil = document.createElement('canvas')
  soil.width = 1024
  soil.height = 2048
  const c = soil.getContext('2d')
  const tex = new T.CanvasTexture(soil)
  tex.colorSpace = T.SRGBColorSpace
  const plane = new T.Mesh(new T.PlaneGeometry(2, 4), new T.MeshBasicMaterial({ map: tex }))
  plane.rotation.x = -Math.PI / 2
  plane.position.set(0, 0.0001, 0.85)
  road.add(plane)
  const terrain = box(road, 0x446478, 2, 0.105, 4, 0, -0.053, 0.85, 0.012)
  const supports = group(s)
  const posts = []
  for (const j of [-1, 1]) {
    const x = j * 0.93
    const beam = box(supports, 0x416270, 0.066, 0.048, 4, x, -0.4, 0.85, 0)
    const foot = box(supports, 0xe98039, 0.07, 0.012, 4, x, -0.4, 0.85, 0)
    for (let k = -1; k <= 2.7; k += 0.6)
      posts.push({ post: box(supports, 0x708c99, 0.055, 1, 0.055, x, 0, k, 0), beam, foot, k })
  }
  const curb = group(road)
  const ledge = box(curb, 0xe4bc78, 1.46, 1, 2.17, 0, -0.5, 1.765, 0)
  const border = box(curb, 0xff8835, 1.46, 0.001, 0.043, 0, 0.0005, 0.702, 0)
  function prepare(p) {
    const k = [p.ground, p.grade, p.step, p.id].join()
    if (k === key) return
    key = k
    base.rotation.x = -p.grade * rad
    const g = p.grade * rad,
      datum = -0.215 + Math.min(-1.15 * Math.sin(g), 2.85 * Math.sin(g))
    supports.visible = !!p.grade
    for (const { post, beam, foot, k } of posts) {
      const top = k * Math.sin(g) - 0.08 * Math.cos(g)
      post.position.z = k * Math.cos(g) + 0.08 * Math.sin(g)
      post.position.y = (top + datum) / 2
      post.scale.y = top - datum
      beam.position.y = datum
      foot.position.y = datum + 0.027
      beam.position.z = foot.position.z = 0.85 * Math.cos(g) + 0.08 * Math.sin(g)
      beam.scale.z = foot.scale.z = Math.cos(g)
    }
    curb.visible = p.step > 0
    ledge.scale.y = p.step / 1000
    ledge.position.y = p.step / 2000
    border.position.y = p.step / 1000 + 0.0005
    const rug = p.ground === 'rug'
    c.fillStyle = rug ? '#ad9d8d' : p.ground === 'wet' ? '#86b4c5' : '#b6cbd2'
    c.fillRect(0, 0, 1024, 2048)
    c.fillStyle = rug ? '#d2bfa9' : '#e2ebed'
    c.fillRect(140, 0, 744, 2048)
    for (let j = 0; j < 2048; j += rug ? 8 : 51.2) {
      c.fillStyle = rug ? '#795f4b35' : '#517e8f24'
      c.fillRect(0, j, 1024, rug ? 3 : 1)
      c.fillRect(j, 0, 1, 2048)
    }
    for (const x of [138, 880]) {
      c.fillStyle = '#f8fcf9'
      c.fillRect(x, 0, 6, 2048)
      c.fillStyle = '#218d86'
      c.fillRect(x - 3, 0, 3, 2048)
    }
    c.font = 'bold 37px Arial'
    c.fillStyle = '#36566a'
    for (let i = -2; i <= 5; i++) {
      const y = 589 + i * 256
      for (let j = 0; j < 10; j++) c.fillRect(96, y + j * 25.6, j ? 11 : 33, j ? 2 : 5)
      c.save()
      c.translate(77, y + 27)
      c.rotate(-Math.PI / 2)
      c.fillText((i * 0.5).toFixed(1), 0, 0)
      c.restore()
    }
    c.fillStyle = '#2f7781'
    c.fillRect(144, 586, 736, 7)
    if (!['grip', 'turn', 'cycle'].includes(p.id)) {
      for (let i = 0; i < 24; i++)
        for (let j = 0; j < 2; j++)
          if ((i + j) % 2) c.fillRect(146 + i * 30.5, 1229 + j * 30.5, 31, 31)
    }
    c.fillStyle = '#2e5367'
    c.font = 'bold 46px Arial'
    c.save()
    c.translate(961, 1100)
    c.rotate(-Math.PI / 2)
    c.fillText(revision ? 'XL–650    /    B' : 'XL–650    /    SIM 16', 0, 0)
    c.restore()
    tex.needsUpdate = true
  }
  function draw(p, r) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const res = render.software ? Math.min(1.25, 980 / w) : Math.min(1.6, devicePixelRatio)
    if (canvas.width !== Math.round(w * res) || canvas.height !== Math.round(h * res))
      render.setSize(Math.round(w * res), Math.round(h * res))
    prepare(p)
    const arms = [0, 1].map((_, i) => ({
      angle: i === p.side ? r.angle : 0,
      slide: i === p.side ? r.slide : 0,
      gap: i === p.side ? 1 - r.closed * (1 - (p.object === 'cup' ? 10 : 2) / 62) : 1,
    }))
    poseRobot(bot, {
      truth: { x: r.x, y: -r.z, a: -Math.PI / 2 },
      physics: { roll: [r.rollL, r.rollR], base: { translation: () => ({ y: m.hullY + r.y }) } },
      arms,
      time: r.t,
      pan: 0,
      tilt: 0,
    })
    bot.root.quaternion.set(r.qx, r.qy, r.qz, r.qw)
    const gr = armPoint(r.angle, r.slide)
    cup.visible = p.object === 'cup' && p.grams > 0
    parcel.visible = p.object === 'box' && p.grams > 0
    const item = cup.visible ? cup : parcel
    item.position.set(p.side ? -m.side : m.side, r.objectY ?? gr.y, gr.z)
    item.rotation.x = -r.angle * rad
    shadow.visible = !p.step
    shadow.position.set(r.x, 0.001, r.z)
    shadow.rotation.y = Math.atan2(2 * (r.qx * r.qz + r.qw * r.qy), 1 - 2 * (r.qx ** 2 + r.qy ** 2))
    const close = view === 'hand',
      wide = view === 'wide'
    const focus = close
      ? item.getWorldPosition(new T.Vector3())
      : base.localToWorld(
          new T.Vector3(wide ? 0 : r.x, wide ? 0.17 : r.y + 0.27, wide ? 0.59 : r.z + 0.07),
        )
    const span =
      (close
        ? Math.max(0.44, (0.68 * h) / w)
        : wide
          ? Math.max(1.72, (2.78 * h) / w)
          : Math.max(1.12, (1.48 * h) / w)) / scale
    camera.left = -(camera.right = (span * w) / h / 2)
    camera.top = -(camera.bottom = -span / 2)
    camera.position.setFromSphericalCoords(5, Math.PI / 2 - el, angle).add(focus)
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    render.render(s, camera)
  }
  return {
    draw,
    software: render.software,
    view(v) {
      orient()
      view = v
      if (v === 'side') {
        angle = 1.43
        el = 0.115
        scale = 0.91
      }
      if (v === 'hand') {
        angle = -0.08
        el = 0.26
      }
      if (v === 'wide') {
        el = 0.67
        angle = 1.14
      }
      changed()
    },
  }
}
