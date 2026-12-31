import {mech} from './spec15.mjs'
import { makeSoftware } from './software.mjs'
import { makeSensor, poseEye } from './sensor.mjs'
import * as T from './vendor/three.module.min.js'
import { add, group, makeRobot, poseRobot } from './model.mjs'
import { workshop } from './room.mjs'
import { clamp, dist } from './sim.mjs'

function navigation(scene) {
  const overlay = group(scene),
    marker = group(overlay)
  function flat(color) {
    return new T.MeshBasicMaterial({ color, side: T.DoubleSide })
  }
  function ring(radius, width, color) {
    const m = add(marker, new T.Mesh(new T.RingGeometry(radius - width, radius, 48), flat(color)))
    m.rotation.x = -Math.PI / 2
    return m
  }
  ring(0.25, 0.04, 0xff961b)
  ring(0.185, 0.022, 0xffffff)
  const pulse = ring(0.31, 0.012, 0xffae35)
  add(marker, new T.Mesh(new T.CylinderGeometry(0.023, 0.023, 0.48), flat(0xf99419)), 0, 0.24, 0)
  add(marker, new T.Mesh(new T.BoxGeometry(0.24, 0.15, 0.018), flat(0xff9827)), 0.12, 0.42, 0)
  const route = add(overlay, new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), flat(0x008c78), 256))
  const dots = add(
    overlay,
    new T.InstancedMesh(new T.CylinderGeometry(0.031, 0.031, 0.006, 10), flat(0xc9fff2), 256),
  )
  const trail = add(
    overlay,
    new T.InstancedMesh(new T.CylinderGeometry(0.018, 0.018, 0.004, 8), flat(0x527889), 1024),
  )
  // Live scan annotations belong only to the operator camera. The RGB-D
  // renderer hides this whole group before either colour or depth is read.
  const lidar = group(overlay)
  const points3D = add(
    lidar,
    new T.InstancedMesh(new T.BoxGeometry(0.018, 0.042, 0.018), flat(0x31ded6), 360),
  )
  const lines3D = add(lidar, new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), flat(0x22cdc9), 32))
  const focus = add(overlay, new T.Mesh(new T.RingGeometry(0.123, 0.162, 36), flat(0x9565f3)))
  focus.rotation.x = -Math.PI / 2
  points3D.frustumCulled = lines3D.frustumCulled = false
  const o = new T.Object3D()
  for (const item of [dots, route, trail]) item.frustumCulled = false
  function draw(mesh, i, x, y, z, w = 1, h = 1, d = 1, a = 0) {
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.y = a
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
  }
  return (r, visible) => {
    overlay.visible = visible
    if (!visible) return
    marker.visible = !r.jobs?.hideRoute && !r.jobs?.busy && !r.run?.survey
    focus.visible =
      !!r.slam &&
      r.path.length > 1 &&
      !r.jobs?.hideRoute &&
      !!(r.partial || r.run?.survey || ['explore', 'survey'].includes(r.jobs?.step))
    if (focus.visible) focus.position.set(r.path.at(-1).x, 0.018, -r.path.at(-1).y)
    lidar.visible = !!(r.slam && r.sensor && !r.slam.lost && r.overlay)
    if (lidar.visible) {
      const sweep = Math.floor(r.time * 102) % 360
      let dots = 0,
        lines = 0
      r.scan.forEach((sample, i) => {
        const beamY = sample.height || r.scanHeights?.[i] || mech.laserY
        if (sample.hit)
          draw(points3D, dots++, sample.x - sample.dx * 0.013, beamY, -sample.y + sample.dy * 0.013)
        const age = (360 + sweep - i) % 360
        if ((age === 0 || (age < 48 && age % 5 === 0) || i % 30 === 0) && sample.d > 0.4) {
          const size = age === 0 ? 0.012 : age < 48 ? 0.004 : 0.0025
          const length = sample.d - 0.39
          const t = 0.39 + length / 2
          draw(
            lines3D,
            lines++,
            r.p.x + t * sample.dx,
            beamY,
            -r.p.y - t * sample.dy,
            length,
            size,
            size,
            Math.atan2(sample.dy, sample.dx),
          )
        }
      })
      points3D.count = dots
      lines3D.count = lines
      points3D.instanceMatrix.needsUpdate = lines3D.instanceMatrix.needsUpdate = true
    }
    marker.position.set(r.goal.x, 0.014, -r.goal.y)
    pulse.scale.setScalar(1 + Math.sin(r.time * 3) * 0.09)
    let count = 0,
      n = 0
    const points = r.jobs?.hideRoute ? [r.p] : [r.p, ...r.path.slice(1)]
    for (let i = 1; i < points.length && n < 256; i++) {
      const a = points[i - 1],
        b = points[i],
        length = dist(a, b)
      if (length < 0.01) continue
      draw(
        route,
        n++,
        (a.x + b.x) / 2,
        0.008,
        -(a.y + b.y) / 2,
        length,
        0.005,
        0.075,
        Math.atan2(b.y - a.y, b.x - a.x),
      )
      for (let u = (r.time * 0.28) % 0.31; u < length && count < 256; u += 0.31)
        draw(
          dots,
          count++,
          a.x + ((b.x - a.x) * u) / length,
          0.014,
          -a.y - ((b.y - a.y) * u) / length,
        )
    }
    route.count = n
    dots.count = count
    const past = r.trail.slice(-1024)
    past.forEach((p, i) => draw(trail, i, p.x, 0.005, -p.y))
    trail.count = past.length
    for (const item of [dots, route, trail]) item.instanceMatrix.needsUpdate = true
  }
}
export function createTwin(canvas, r, { forceCPU = false, onMode = () => {} } = {}) {
  // Some drivers reject multisampling, others cannot supply a WebGL 2 context
  // at all. Keep the same scene and Rapier world if graphics support changes.
  let renderer,
    sensor,
    gl,
    loss = false
  function useSoftware(reason) {
    if (renderer?.software) return
    let surface = canvas
    if (gl) {
      // Canvas context types are immutable. Preserve the existing pointer handlers.
      surface = document.createElement('canvas')
      surface.className = 'cpuSurface'
      surface.setAttribute('aria-hidden', 'true')
      canvas.after(surface)
      try {
        renderer?.dispose()
      } catch (error) {
        console.warn('WebGL 资源已失效', error)
      }
    }
    renderer = makeSoftware(surface)
    sensor = null
    onMode('软件 3D', reason)
  }
  if (!forceCPU) {
    for (const antialias of [true, false]) {
      try {
        gl = canvas.getContext('webgl2', { antialias, preserveDrawingBuffer: true, alpha: false })
        if (gl) break
      } catch {
        /* Try the lighter context or the CPU renderer. */
      }
    }
  }
  if (!gl) useSoftware(forceCPU ? '已选择 CPU 渲染' : '浏览器未提供 WebGL 2，已自动切换')
  else {
    try {
      renderer = new T.WebGLRenderer({
        canvas,
        context: gl,
        antialias: gl.getContextAttributes()?.antialias,
        preserveDrawingBuffer: true,
      })
      // A driver can accept WebGL 2 yet reject a required shader. Three.js
      // otherwise reports this only on the console and leaves a blank view.
      renderer.debug.onShaderError = () => {
        throw Error('图形着色器编译失败')
      }
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFSoftShadowMap
      onMode('WebGL 2', 'WebGL 2 渲染已就绪')
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault()
        loss = true
      })
    } catch (error) {
      useSoftware('WebGL 初始化失败 · ' + error.message)
    }
  }
  const scene = new T.Scene(),
    room = workshop(scene, r),
    bot = makeRobot(scene),
    route = navigation(scene)
  bot.root.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
  const cam = new T.PerspectiveCamera(38, 1, 0.02, 35)
  const top = new T.OrthographicCamera(-5, 5, 3, -3, 0.02, 45)
  const eye = new T.PerspectiveCamera(42, 1, 0.025, 35)
  const target = new T.Vector3(),
    desired = new T.Vector3(),
    aim = new T.Vector3()
  let mode = 0,
    drag = null,
    yaw = 0.44,
    pitch = 0.4,
    zoom = 1,
    first = true,
    instant = true
  function change(i) {
    mode = i
    zoom = 1
    pitch = i === 2 ? 0.21 : 0.4
    yaw = i === 2 ? 1.22 : 0.44
    instant = true
  }
  canvas.onpointerdown = (e) => {
    if (mode === 3) return
    drag = [e.clientX, e.clientY, yaw, pitch]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    yaw = drag[2] - (e.clientX - drag[0]) * 0.009
    pitch = clamp(drag[3] + (e.clientY - drag[1]) * 0.008, 0.08, 1.42)
  }
  canvas.onpointerup = canvas.onpointercancel = () => (drag = null)
  canvas.onwheel = (e) => {
    if (mode === 3) return
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.48, 2.15)
  }
  function withRecovery(draw) {
    if (!renderer.software) {
      if (loss || gl.isContextLost()) useSoftware('WebGL 上下文已中断')
      else {
        try {
          return draw()
        } catch (error) {
          useSoftware('WebGL 渲染异常 · ' + error.message)
        }
      }
    }
    return draw()
  }
  function render(r, pov = false) {
    return withRecovery(() => drawView(r, pov))
  }
  function drawView(r, pov = false) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      scale = renderer.software
        ? Math.min(1, Math.sqrt(420000 / Math.max(1, w * h)))
        : Math.min(devicePixelRatio, 1.45)
    if (!w || !h) return
    const width = Math.max(1, Math.floor(w * scale)),
      height = Math.max(1, Math.floor(h * scale))
    if (renderer.domElement.width !== width || renderer.domElement.height !== height)
      renderer.setSize(width, height, false)
    const aspect = w / h
    const close = mode === 2
    const p = r.truth
    poseRobot(bot, r)
    let camera = cam
    if (pov) {
      eye.aspect = aspect
      eye.updateProjectionMatrix()
      poseEye(eye, r)
      camera = eye
    } else if (mode === 1) {
      const span = Math.max(3.53, 4.47 / aspect) * zoom
      top.left = -span * aspect
      top.right = span * aspect
      top.top = span
      top.bottom = -span
      top.updateProjectionMatrix()
      const a = yaw - 0.44,
        e = clamp(1.205 + pitch - 0.4, 0.2, 1.54)
      top.position.set(
        4 + Math.sin(a) * 11 * Math.cos(e),
        0.48 + 11 * Math.sin(e),
        -2.7 + Math.cos(a) * 11 * Math.cos(e),
      )
      top.lookAt(4, 0.48, -2.7)
      camera = top
    } else {
      cam.aspect = aspect
      cam.updateProjectionMatrix()
      const side = r.focusArm === 0 ? -1 : 1
      const az = close ? (side === 1 ? yaw : Math.PI - yaw) + p.a : yaw
      const reach = close ? (r.jobs?.busy ? 0.32 : 0.235) : 0.33,
        lateral = close ? -0.16 * side : 0
      aim.set(
        p.x + reach * Math.cos(p.a) - lateral * Math.sin(p.a),
        close ? (r.jobs?.busy ? 0.18 : 0.405) : 0.315,
        -p.y - reach * Math.sin(p.a) - lateral * Math.cos(p.a),
      )
      let radius = (close ? 1.14 : 2.42) * zoom * Math.max(1, 1.32 / aspect)
      let elev = pitch
      // Lift the follow camera when a cabinet blocks the sightline.
      if (!drag)
        for (const b of r.world) {
          for (let k = 1; k < 17; k++) {
            const t = k / 17,
              x = aim.x + radius * t * Math.sin(az) * Math.cos(elev),
              z = aim.z + radius * t * Math.cos(az) * Math.cos(elev)
            if (
              x > b.x - 0.12 &&
              x < b.x + b.w + 0.12 &&
              -z > b.y - 0.12 &&
              -z < b.y + b.h + 0.12 &&
              aim.y + radius * t * Math.sin(elev) < b.z + 0.18
            )
              elev = Math.min(1.34, elev + 0.14)
          }
        }
      desired.set(
        aim.x + Math.sin(az) * radius * Math.cos(elev),
        aim.y + radius * Math.sin(elev),
        aim.z + Math.cos(az) * radius * Math.cos(elev),
      )
      const mix = first || instant || drag ? 1 : 0.22
      cam.position.lerp(desired, mix)
      target.lerp(aim, mix)
      cam.lookAt(target)
      first = instant = false
    }
    bot.root.visible = !pov
    room.sync(r, camera, pov, close)
    route(r, !pov && !close)
    renderer.render(scene, camera)
  }

  // Project simulated object centres and classify a 3 x 3 sample in the actual frame.
  function inspect(r, pov) {
    render(r, true)
    const surface = renderer.domElement,
      found = []
    for (const obj of r.visible()) {
      const pt = new T.Vector3(obj.x, obj.z, -obj.y).project(eye)
      if (Math.abs(pt.x) >= 0.99 || Math.abs(pt.y) >= 0.99) continue
      const x = Math.floor(((1 + pt.x) * surface.width) / 2) - 1,
        y = Math.floor(((1 - pt.y) * surface.height) / 2) - 1
      const rgb = renderer.software ? renderer.pixels(x, y) : new Uint8Array(36)
      if (!renderer.software)
        gl.readPixels(x, surface.height - y - 3, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, rgb)
      const votes = {}
      for (let j = 0; j < 36; j += 4) {
        const [red, g, b] = rgb.slice(j, j + 3)
        const c =
          red > g * 1.65 && red > b * 1.7
            ? '红色'
            : b > red * 1.65 && b > g * 1.28
              ? '蓝色'
              : g > red * 1.45 && g > b * 1.2
                ? '绿色'
                : red > b * 1.8 && g > b * 1.5 && g > red * 0.55
                  ? '黄色'
                  : ''
        if (c) votes[c] = (votes[c] || 0) + 1
      }
      const color = Object.keys(votes).find((c) => votes[c] >= 5)
      if (color) found.push(color + obj.name)
    }
    render(r, pov)
    return found
  }
  function point(e) {
    if (mode !== 1) return
    const rect = canvas.getBoundingClientRect(),
      rc = new T.Raycaster()
    rc.setFromCamera(
      {
        x: (2 * (e.clientX - rect.left)) / rect.width - 1,
        y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
      },
      top,
    )
    const hit = rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
    if (hit) return { x: hit.x, y: -hit.z }
  }
  function observe(r, canvas) {
    return withRecovery(() => {
      sensor ??= makeSensor(renderer, scene)
      return sensor(
        r,
        (camera) => {
          bot.root.visible = false
          route(r, false)
          room.sync(r, camera, true, false)
        },
        canvas,
      )
    })
  }
  return {
    render,
    inspect,
    change,
    point,
    observe,
    get surface() {
      return renderer.domElement
    },
    get software() {
      return !!renderer.software
    },
  }
}
