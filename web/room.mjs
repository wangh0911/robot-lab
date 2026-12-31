import { cargo, nameOf } from './loads.mjs'
import * as T from './vendor/three.module.min.js'
import { W, H, objects } from './sim.mjs'
import { group, box, cyl, add } from './model.mjs'
import { BENCH, HALF } from './physics.mjs'
const cream = 0xfff2d5,
  wood = 0xe6b379,
  teal = 0x327479,
  steel = 0x364e59,
  gold = 0xffaa32
const trim = 0x749494
function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function label(p, text, x, y, z, width, height, bg = '#20535d', fg = '#fff6db') {
  const tex = texture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = fg
    ctx.font = 'bold 72px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2, 460)
  })
  return add(
    p,
    new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map: tex })),
    x,
    y,
    z,
  )
}
export function plant(p, x, y, z, scale) {
  const pot = group(p, x, y, z)
  pot.scale.setScalar(scale)
  cyl(pot, 0xc17149, 0.095, 0.145, 0, 0.074, 0)
  cyl(pot, cream, 0.107, 0.026, 0, 0.146, 0)
  cyl(pot, 0x654638, 0.087, 0.01, 0, 0.161, 0)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39,
      t = group(pot, 0, 0.16, 0)
    t.rotation.y = a
    const leaf = add(t, new T.Mesh(leafGeo, leafMats[i % 3]), 0, 0.066 + i * 0.009, 0.09 - i * 0.006)
    leaf.rotation.x = 1.12 - i * 0.09
    leaf.scale.set(0.041, 0.139, 0.016)
  }
}
const leafGeo = new T.SphereGeometry(1, 9, 6),
  leafMats = [0x46805f, 0x80ae64, 0x316758].map((color) => new T.MeshStandardMaterial({ color }))
function windowFrame(p, x, width) {
  box(p, steel, width + 0.13, 1.39, 0.06, x, 1.63, 0.062)
  const image = texture(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#9cd7ef')
    grad.addColorStop(1, '#fff5d9')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = ['#b1d0c4', '#8db9b1'][j]
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let i = 0; i <= w; i++)
        ctx.lineTo(i, 193 + Math.sin(i * 0.012 + j * 3) * 27 + j * 30 + Math.cos(0.023 * i) * 11)
      ctx.lineTo(w, h)
      ctx.fill()
    }
  })
  add(
    p,
    new T.Mesh(new T.PlaneGeometry(width, 1.27), new T.MeshBasicMaterial({ map: image })),
    x,
    1.63,
    0.1,
  )
  for (let k = -1; k <= 1; k++) box(p, cream, 0.038, 1.31, 0.08, x + (k * width) / 4, 1.63, 0.119)
  box(p, cream, width, 0.038, 0.09, x, 1.93, 0.12)
  box(p, wood, width + 0.24, 0.085, 0.22, x, 0.934, 0.145)
}
function wall(s, x, z, length, angle, kind) {
  const g = group(s, x, 0, z)
  g.rotation.y = angle
  box(g, 0xebe6d7, length, 2.62, 0.09, 0, 1.31, -0.046)
  box(g, 0x87a9a4, length, 0.84, 0.02, 0, 0.42, 0.012)
  box(g, teal, length, 0.13, 0.06, 0, 0.065, 0.028)
  box(g, cream, length, 0.047, 0.06, 0, 0.85, 0.028)
  box(g, steel, length, 0.071, 0.125, 0, 2.62, 0)
  for (let k = -length / 2 + 0.22; k < length / 2; k += 0.45)
    box(g, trim, 0.017, 0.68, 0.015, k, 0.47, 0.026)
  if (kind === 0) {
    windowFrame(g, -1.55, 3.3)
    label(g, 'ROVER LAB    /    01', 2.06, 1.71, 0.015, 2.21, 0.54)
    for (let i = 0; i < 3; i++)
      box(g, [gold, teal, 0xda7851][i], 0.57, 0.06, 0.04, 1.32 + i * 0.74, 1.31, 0.028)
  } else if (kind === 1 || kind === 3) windowFrame(g, 0.25, 2.55)
  else label(g, 'WORKSHOP', 0, 1.7, 0.012, 2.03, 0.5)
  return g
}
function furnish(scene, b) {
  const g = group(scene, b.x + b.w / 2, 0, -b.y - b.h / 2)
  const w = b.w,
    h = b.z,
    d = b.h
  if (b.name === '纸箱') return crate(g, w, h, d, false)
  if (b.name === '储物柜') g.rotation.y = Math.PI / 2
  const width = b.name === '储物柜' ? d : w,
    depth = b.name === '储物柜' ? w : d
  box(g, steel, width - 0.08, h - 0.09, depth - 0.08, 0, (h - 0.09) / 2, 0, 0.02)
  box(
    g,
    b.name === '工作台' ? teal : 0xb98151,
    width - 0.02,
    h - 0.13,
    depth - 0.02,
    0,
    h / 2,
    0,
    0.018,
  )
  box(g, wood, width, 0.065, depth, 0, h - 0.033, 0, 0.014)
  const count = width > 1.6 ? 4 : 3
  for (let k = 0; k < count; k++) {
    const u = -width / 2 + ((k + 0.5) * width) / count
    box(
      g,
      b.name === '储物柜' ? 0xc1d5c7 : 0xf1ddbb,
      width / count - 0.023,
      h - 0.19,
      0.035,
      u,
      h / 2,
      depth / 2,
      0.009,
    )
    box(g, steel, 0.128, 0.024, 0.03, u, h - 0.16, depth / 2 + 0.028)
  }
  if (b.name === '花架') {
    for (let k = -1; k < 2; k++) plant(g, k * 0.4, h, 0, 1.1 + ((k + 1) % 2) * 0.48)
  }
  if (b.name === '工作台') {
    box(g, steel, 0.44, 0.18, 0.31, -0.25, h + 0.09, -0.29, 0.022)
    box(g, orange, 0.46, 0.046, 0.32, -0.25, h + 0.172, -0.29)
    for (let i = 0; i < 3; i++)
      box(g, [teal, cream, 0xcc6a40][i], 0.26, 0.052, 0.29, 0.36, h + 0.03 + i * 0.054, -0.32)
  }
  return g
}
const orange = 0xf5832d
function crate(g, w, h, d, warning) {
  box(g, warning ? orange : 0xca915f, w, h, d, 0, h / 2, 0, 0.018)
  box(g, warning ? steel : 0xf1c999, w * 0.18, h + 0.006, d + 0.006, 0, h / 2, 0)
  if (warning) {
    for (const y of [0.06, h - 0.06]) box(g, steel, w + 0.006, 0.054, d + 0.006, 0, y, 0)
    for (let j = 0; j < 4; j++) {
      const side = group(g)
      side.rotation.y = (j * Math.PI) / 2
      label(side, '!   !   !', 0, h * 0.5, w / 2 + 0.006, 0.38, 0.115, '#fff2c8', '#974315')
    }
  } else box(g, cream, w * 0.21, 0.095, 0.008, -w * 0.26, h * 0.7, d / 2)
  return g
}
export function shadow(root, w, d) {
  const plane = add(
    root,
    new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: shadeMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      }),
    ),
    0,
    0.004,
    0,
  )
  plane.rotation.x = -Math.PI / 2
  return plane
}
const shadeMap = texture(128, 128, (c) => {
  const grad = c.createRadialGradient(64, 64, 13, 64, 64, 64)
  grad.addColorStop(0, '#31281bcc')
  grad.addColorStop(1, '#31281b00')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
})
export function workshop(s, r) {
  s.background = new T.Color(0xd5e5e9)
  add(s, new T.HemisphereLight(0xfffcf5, 0xd2dadf, 1.68))
  const sun = add(s, new T.DirectionalLight(0xffedcb, 2.18), 0.5, 8, -0.5)
  sun.target = group(s, 4, 0, -2.7)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, {
    left: -5.5,
    right: 5.5,
    top: 5.5,
    bottom: -5.5,
    near: 0.1,
    far: 21,
  })
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -0.00025
  sun.shadow.normalBias = 0.009
  add(s, new T.DirectionalLight(0xa5dfff, 0.7), 5, 3, 1)
  box(s, steel, W + 0.1, 0.14, H + 0.1, W / 2, -0.081, -H / 2, 0.04)
  const tiles = texture(2048, 1382, (c, w, h) => {
    c.fillStyle = '#a7b3ae'
    c.fillRect(0, 0, w, h)
    for (let j = 0; j < 11; j++)
      for (let i = 0; i < 16; i++) {
        c.fillStyle = ['#d4d8ce', '#d1d5cb', '#d6d9d1', '#d4d7ce'][(j * 17 + i * 7) % 4]
        c.fillRect(i * 128 + 1, j * 128 + 1, 126, 126)
      }
    c.strokeStyle = '#f6e4a6'
    c.lineWidth = 7
    c.strokeRect(54, 54, w - 108, h - 108)
    c.strokeStyle = '#abb9af'
    c.lineWidth = 2
    for (let i = 1; i < 16; i++)
      for (let j = 1; j < 11; j++) {
        c.beginPath()
        c.moveTo(128 * i - 8, 128 * j)
        c.lineTo(128 * i + 8, 128 * j)
        c.moveTo(128 * i, 128 * j - 8)
        c.lineTo(128 * i, 128 * j + 8)
        c.stroke()
      }
  })
  const floor = add(
    s,
    new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tiles })),
    W / 2,
    0,
    -H / 2,
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  const walls = [
    wall(s, W / 2, -H, W, 0, 0),
    wall(s, 0, -H / 2, H, Math.PI / 2, 1),
    wall(s, W / 2, 0, W, Math.PI, 2),
    wall(s, W, -H / 2, H, -Math.PI / 2, 3),
  ]
  const furniture = r.base.map((b) => furnish(s, b))
  for (const o of objects) {
    if (o.name === '盒子') box(s, o.hex, 0.22, 0.24, 0.22, o.x, o.z, -o.y, 0.012)
    else {
      cyl(s, o.hex, 0.072, 0.16, o.x, o.z, -o.y)
      if (o.name === '杯子') {
        const handle = add(
          s,
          new T.Mesh(
            new T.TorusGeometry(0.043, 0.011, 8, 24),
            new T.MeshStandardMaterial({ color: o.hex }),
          ),
          o.x,
          o.z,
          -o.y + 0.072,
        )
        handle.rotation.y = Math.PI / 2
        cyl(s, 0x662f23, 0.06, 0.002, o.x, o.z + 0.08, -o.y)
      } else plant(s, o.x, o.z + 0.06, -o.y, 0.8)
    }
  }
  const stations = [0, 1].map(() => {
    const stand = group(s)
    box(stand, steel, 0.13, 0.022, 0.108, 0, 0.011, 0)
    cyl(stand, trim, 0.041, BENCH - 0.035, 0, BENCH / 2, 0)
    box(stand, steel, 0.135, 0.027, 0.11, 0, BENCH - 0.0135, 0)
    box(stand, gold, 0.137, 0.009, 0.112, 0, BENCH - 0.017, 0)
    const load = group(s)
    box(load, 0x04ad7d, 2 * HALF, 2 * HALF, 2 * HALF, 0, 0, 0, 0.004)
    box(load, 0xb9ffe1, 0.012, 2 * HALF + 0.0005, 2 * HALF + 0.0005, 0, 0, 0)
    return { stand, load }
  })
  const barriers = new Map()
  const contact = shadow(s, 0.93, 0.92)
  const cast = (mesh) => {
    if (mesh.isMesh && !mesh.material.transparent) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  }
  furniture.forEach((g) => g.traverse(cast))
  stations.forEach(({ stand, load }) => {
    stand.traverse(cast)
    load.traverse(cast)
  })
  const stripe = label(s, '01   /   START', 1.35, 0.003, -0.71, 1.05, 0.21, '#55767a', '#e6f1e7')
  stripe.rotation.x = -Math.PI / 2
  // Reuse the four blocks and three destination markers across scene resets.
  const props = new Map()
  function loadMesh(g, t) {
    const { w, h, d, round } = cargo[t.key],
      m = group(g)
    if (round) {
      // Open rim, recessed interior, base and a pair of raised bands.
      const profile = [
        [0, -h / 2],
        [w / 2 - 0.004, -h / 2],
        [w / 2, -h / 2 + 0.004],
        [w / 2, h / 2 - 0.002],
        [w / 2 - 0.001, h / 2],
        [w / 2 - 0.004, h / 2],
        [w / 2 - 0.004, -h / 2 + 0.008],
        [0, -h / 2 + 0.008],
      ]
      add(
        m,
        new T.Mesh(
          new T.LatheGeometry(
            profile.map(([x, y]) => new T.Vector2(x, y)),
            48,
          ),
          new T.MeshStandardMaterial({ color: t.hex, side: T.DoubleSide }),
        ),
      )
      cyl(m, 0x5d191e, w / 2 - 0.004, 0.002, 0, -0.039, 0)
      for (const y of [0.05, -0.043]) cyl(m, t.hex, w / 2 + 0.0007, 0.003, 0, y, 0)
      const rim = add(
        m,
        new T.Mesh(
          new T.TorusGeometry(w / 2 - 0.002, 0.002, 8, 48),
          new T.MeshStandardMaterial({ color: 0xffdfc5 }),
        ),
        0,
        h / 2 - 0.002,
        0,
      )
      rim.rotation.x = Math.PI / 2
    } else {
      box(m, t.hex, w, h, d, 0, 0, 0, 0.002)
      if (t.key === '盒') {
        box(m, 0x113d97, w + 0.0005, 0.002, d + 0.0005, 0, 0.013, 0, 0.0005)
        box(m, 0x5da9ff, w + 0.001, 0.009, d + 0.001, 0, 0.019, 0, 0.001)
        box(m, 0xe7f6ff, 0.038, 0.0006, 0.021, 0, h / 2, 0)
        for (const x of [-0.012, -0.009, -0.006, -0.001, 0.002, 0.008, 0.011])
          box(m, 0x284e7b, 0.001, 0.0004, 0.014, x, h / 2 + 0.0004, 0)
      }
    }
    return m
  }
  function prop(t) {
    if (props.has(t.key)) return props.get(t.key)
    const g = group(s),
      cube = t.body ? loadMesh(g, t) : null
    if (cube) cube.traverse(cast)
    const hint = group(g)
    const col = t.hex || 0x04776c
    const ring = add(
      hint,
      new T.Mesh(
        new T.RingGeometry(cube ? 0.11 : 0.2, cube ? 0.154 : 0.25, 48),
        new T.MeshBasicMaterial({ color: col }),
      ),
      0,
      0.006,
      0,
    )
    ring.rotation.x = -Math.PI / 2
    if (!cube) {
      const number = '0' + ('一二三'.indexOf(t.key) + 1)
      label(hint, number, 0, 0.007, 0, 0.32, 0.19, '#04776c').rotation.x = -Math.PI / 2
    }
    const tex = texture(256, 96, (ctx, w, h) => {
      ctx.fillStyle = cube ? '#' + col.toString(16).padStart(6, '0') : '#075e5d'
      ctx.beginPath()
      ctx.roundRect(0, 0, w, h, 26)
      ctx.fill()
      ctx.fillStyle = t.key === '黄' ? '#382701' : 'white'
      ctx.font = 'bold 56px Microsoft YaHei'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(nameOf(t.key), w / 2, h / 2, 225)
    })
    const tag = add(
      g,
      new T.Sprite(
        new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
      ),
      0,
      cube ? 0.42 : 0.31,
      0,
    )
    tag.scale.set(0.72, 0.27, 1)
    tag.renderOrder = 12
    const obj = { g, cube, tag, hint }
    props.set(t.key, obj)
    return obj
  }
  function sync(r, cam, eye, close) {
    for (const obj of props.values()) obj.g.visible = false
    if (r.jobs)
      for (const t of [...r.jobs.zones, ...r.jobs.items]) {
        const { g, cube, tag, hint } = prop(t)
        g.visible = true
        tag.visible = !eye && !close && !!cam.isOrthographicCamera
        if (cube) {
          const pos = t.body.translation()
          g.position.set(pos.x, 0, pos.z)
          cube.position.y = pos.y
          cube.quaternion.copy(t.body.rotation())
          hint.visible = !eye && !close && pos.y < 0.1
          if (pos.y > 0.1) tag.position.y = 0.94
          else tag.position.y = 0.42
          if (r.jobs.zones.some((z) => Math.hypot(pos.x - z.x, pos.z + z.y) < 0.2))
            tag.position.y = 0.66
        } else {
          hint.visible = !eye
          g.position.set(t.x, 0, -t.y)
        }
      }
    const p = cam.position
    walls[0].visible = eye || p.z > -H
    walls[1].visible = eye || p.x > 0
    walls[2].visible = eye || p.z < 0
    walls[3].visible = eye || p.x < W
    for (const [b, g] of barriers)
      if (!r.extra.includes(b)) {
        s.remove(g)
        barriers.delete(b)
      }
    for (const b of r.extra)
      if (!barriers.has(b)) {
        const g = crate(group(s, b.x + b.w / 2, 0, -b.y - b.h / 2), b.w, b.z, b.h, true)
        g.traverse(cast)
        barriers.set(b, g)
      }
    contact.position.set(r.truth.x, 0.003, -r.truth.y)
    stations.forEach(({ stand, load }, i) => {
      const st = r.physics.stations[i]
      stand.visible = load.visible = !!st
      if (st) {
        stand.position.copy(st.stand.translation())
        stand.position.y = 0
        stand.quaternion.copy(st.stand.rotation())
        load.position.copy(st.body.translation())
        load.quaternion.copy(st.body.rotation())
      }
    })
  }
  return { sync, furniture, barriers }
}
