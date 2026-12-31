// A small triangle rasterizer for this workshop's Three.js meshes. The screen and
// the head sensor use the same geometry, visibility, camera matrices and depth test.
import * as T from './vendor/three.module.min.js'

const geometryCache = new WeakMap()
const textureCache = new WeakMap()
const sun = new T.Vector3(-0.42, 0.91, 0.31).normalize()
const channel = (x) => Math.min(255, Math.max(0, Math.round(x)))
const rgba = (r, g, b) => (0xff000000 | (channel(b) << 16) | (channel(g) << 8) | channel(r)) >>> 0

function texture(map) {
  if (!map) return null
  if (!textureCache.has(map)) {
    const { width, height } = map.image
    const ctx = map.image.getContext('2d')
    textureCache.set(map, {
      width,
      height,
      pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer),
    })
  }
  return textureCache.get(map)
}

// Weld the repeated vertices of the non-indexed rounded boxes once. All textured
// meshes in this scene are indexed UV planes.
function geometry(geo) {
  if (geometryCache.has(geo)) return geometryCache.get(geo)
  const { position, normal, uv } = geo.attributes
  const vertices = [],
    indices = [],
    unique = new Map()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    if (!geo.index) {
      const key = x + ',' + y + ',' + z
      if (unique.has(key)) {
        indices.push(unique.get(key))
        continue
      }
      unique.set(key, vertices.length)
      indices.push(vertices.length)
    }
    vertices.push({
      x,
      y,
      z,
      u: uv?.getX(i) || 0,
      v: uv?.getY(i) || 0,
      nx: normal.getX(i),
      ny: normal.getY(i),
      nz: normal.getZ(i),
    })
  }
  const result = { vertices, indices: geo.index?.array ?? indices }
  geometryCache.set(geo, result)
  return result
}

const vertex = () => ({ x: 0, y: 0, z: 0, u: 0, v: 0, light: 0, sx: 0, sy: 0, q: 0, uq: 0, vq: 0 })
export function buffer(width, height) {
  const image = typeof ImageData === 'undefined'
    ? { data: new Uint8ClampedArray(width * height * 4) }
    : new ImageData(width, height)
  return {
    width,
    height,
    image,
    pixels: new Uint32Array(image.data.buffer),
    depth: new Float32Array(width * height),
  }
}

export class Rasterizer {
  constructor() {
    this.view = new T.Matrix4()
    this.clip = new T.Matrix4()
    this.frustum = new T.Frustum()
    this.local = new T.Matrix4()
    this.instance = new T.Matrix4()
    this.normal = new T.Matrix3()
    this.light = new T.Vector3()
    this.tmp = []
    this.cut = [vertex(), vertex()]
    this.polygon = []
    this.sprites = []
    this.point = new T.Vector3()
  }
  project(a) {
    const m = this.perspective ? 1 / a.z : 1
    a.sx = this.halfW + a.x * this.fx * m
    a.sy = this.halfH - a.y * this.fy * m
    a.q = this.perspective ? m : -a.z
    a.uq = a.u * m
    a.vq = a.v * m
  }
  // A camera near the floor cuts large triangles (notably the tiled floor and
  // walls). Clip their edges in camera space before the perspective division.
  clipped(a, b, c) {
    const polygon = this.polygon
    polygon.length = 0
    let cuts = 0,
      prev = c
    for (const next of [a, b, c]) {
      if (prev.z >= this.near !== next.z >= this.near) {
        const t = (this.near - prev.z) / (next.z - prev.z)
        const p = this.cut[cuts++]
        p.x = prev.x + t * (next.x - prev.x)
        p.y = prev.y + t * (next.y - prev.y)
        p.z = this.near
        p.u = prev.u + t * (next.u - prev.u)
        p.v = prev.v + t * (next.v - prev.v)
        p.light = prev.light + t * (next.light - prev.light)
        this.project(p)
        polygon.push(p)
      }
      if (next.z >= this.near) polygon.push(next)
      prev = next
    }
    for (let j = 2; j < polygon.length; j++) this.triangle(polygon[0], polygon[j - 1], polygon[j])
  }
  triangle(a, b, c) {
    const by = b.sy - a.sy,
      bx = b.sx - a.sx,
      cy = c.sy - a.sy,
      cx = c.sx - a.sx
    const area = bx * cy - by * cx
    if ((area > 0 && !this.doubleSided) || Math.abs(area) < 0.00001) return
    const { width, height, pixels, depth } = this.frame
    const left = Math.max(0, Math.ceil(Math.min(a.sx, b.sx, c.sx) - 0.5))
    const right = Math.min(width - 1, Math.floor(Math.max(a.sx, b.sx, c.sx) - 0.5))
    const top = Math.max(0, Math.ceil(Math.min(a.sy, b.sy, c.sy) - 0.5))
    const bottom = Math.min(height - 1, Math.floor(Math.max(a.sy, b.sy, c.sy) - 0.5))
    if (left > right || top > bottom) return
    const light = this.basic ? 1 : 0.68 + 0.38 * Math.max(0, (a.light + b.light + c.light) / 3)
    const flat = rgba(this.red * light, this.green * light, this.blue * light)
    const tex = this.tex
    const dudx = cy / area,
      dudy = -cx / area,
      dvdx = -by / area,
      dvdy = bx / area
    const u0 = (left + 0.5 - a.sx) * dudx + (top + 0.5 - a.sy) * dudy
    const v0 = (left + 0.5 - a.sx) * dvdx + (top + 0.5 - a.sy) * dvdy
    const q1 = b.q - a.q,
      q2 = c.q - a.q
    for (let y = top; y <= bottom; y++) {
      let u = u0 + (y - top) * dudy,
        v = v0 + (y - top) * dvdy
      let index = y * width + left
      for (let x = left; x <= right; x++, index++, u += dudx, v += dvdx) {
        if (u < -1e-8 || v < -1e-8 || u + v > 1.00000001) continue
        const q = a.q + u * q1 + v * q2
        if (q <= depth[index]) continue
        let color = flat
        if (tex) {
          const den = this.perspective ? 1 / q : 1
          const tx = (a.uq + u * (b.uq - a.uq) + v * (c.uq - a.uq)) * den
          const ty = (a.vq + u * (b.vq - a.vq) + v * (c.vq - a.vq)) * den
          const col = Math.min(tex.width - 1, Math.max(0, (tx * tex.width) | 0))
          const row = Math.min(tex.height - 1, Math.max(0, ((1 - ty) * tex.height) | 0))
          color = tex.pixels[row * tex.width + col]
          if (this.transparent) {
            const alpha = ((color >>> 24) * this.opacity) / 255
            const dst = pixels[index]
            color = rgba(
              (color & 255) * alpha + (dst & 255) * (1 - alpha),
              ((color >> 8) & 255) * alpha + ((dst >> 8) & 255) * (1 - alpha),
              ((color >> 16) & 255) * alpha + ((dst >> 16) & 255) * (1 - alpha),
            )
          }
        }
        if (this.writeDepth) depth[index] = q
        pixels[index] = color
      }
    }
  }
  mesh(obj, world) {
    const { vertices, indices } = geometry(obj.geometry)
    const mat = obj.material
    this.basic = !!mat.isMeshBasicMaterial
    this.doubleSided = mat.side === T.DoubleSide
    this.tex = texture(mat.map)
    this.transparent = mat.transparent
    this.opacity = mat.opacity
    this.writeDepth = mat.depthWrite
    const color = mat.color.getHex()
    this.red = color >> 16
    this.green = (color >> 8) & 255
    this.blue = color & 255
    const m = this.view.multiplyMatrices(this.camera.matrixWorldInverse, world).elements
    const light = this.light
      .copy(sun)
      .applyMatrix3(this.normal.getNormalMatrix(world).transpose())
      .normalize()
    const tmp = this.tmp
    while (tmp.length < vertices.length) tmp.push(vertex())
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i],
        p = tmp[i]
      p.x = m[0] * v.x + m[4] * v.y + m[8] * v.z + m[12]
      p.y = m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13]
      p.z = -(m[2] * v.x + m[6] * v.y + m[10] * v.z + m[14])
      p.light = light.x * v.nx + light.y * v.ny + light.z * v.nz
      p.u = v.u
      p.v = v.v
      if (p.z >= this.near) this.project(p)
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = tmp[indices[i]],
        b = tmp[indices[i + 1]],
        c = tmp[indices[i + 2]]
      if (a.z >= this.near && b.z >= this.near && c.z >= this.near) this.triangle(a, b, c)
      else if (a.z >= this.near || b.z >= this.near || c.z >= this.near) this.clipped(a, b, c)
    }
  }
  draw(scene, camera, frame, ctx) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.frame = frame
    this.camera = camera
    this.perspective = camera.isPerspectiveCamera === true
    this.near = camera.near
    this.halfW = frame.width / 2
    this.halfH = frame.height / 2
    this.fx = this.halfW * camera.projectionMatrix.elements[0]
    this.fy = this.halfH * camera.projectionMatrix.elements[5]
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    frame.depth.fill(this.perspective ? 1 / camera.far : -camera.far)
    frame.pixels.fill(rgba(213, 229, 233))
    this.sprites.length = 0
    scene.traverseVisible((obj) => {
      if (obj.isSprite) {
        this.sprites.push(obj)
        return
      }
      if (!obj.isMesh || !obj.material.visible) return
      if (obj.isInstancedMesh) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, this.local)
          this.mesh(obj, this.instance.multiplyMatrices(obj.matrixWorld, this.local))
        }
      } else if (!obj.frustumCulled || this.frustum.intersectsObject(obj))
        this.mesh(obj, obj.matrixWorld)
    })
    if (ctx) {
      ctx.putImageData(frame.image, 0, 0)
      for (const obj of this.sprites) {
        const p = this.point.setFromMatrixPosition(obj.matrixWorld).project(camera)
        const w = this.fx * obj.scale.x,
          h = this.fy * obj.scale.y
        ctx.drawImage(
          obj.material.map.image,
          (1 + p.x) * this.halfW - w / 2,
          (1 - p.y) * this.halfH - h / 2,
          w,
          h,
        )
      }
    }
  }
}

export function makeSoftware(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx) throw Error('浏览器无法创建 Canvas 2D 画布')
  const raster = new Rasterizer()
  let screen
  return {
    software: true,
    domElement: canvas,
    setSize(w, h) {
      canvas.width = w
      canvas.height = h
      screen = buffer(canvas.width, canvas.height)
    },
    render(scene, camera) {
      screen ??= buffer(canvas.width, canvas.height)
      raster.draw(scene, camera, screen, ctx)
    },
    pixels(x, y) {
      return ctx.getImageData(x, y, 3, 3).data
    },
    sensor(w, h) {
      const frame = buffer(w, h)
      return (scene, eye, rgba, depth) => {
        raster.draw(scene, eye, frame, null)
        rgba.set(frame.image.data)
        for (let i = 0; i < depth.length; i++) depth[i] = 1 / frame.depth[i]
      }
    },
  }
}
